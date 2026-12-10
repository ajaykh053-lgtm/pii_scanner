import io
import re
import zipfile
from pathlib import Path

from PIL import Image, UnidentifiedImageError
from docx import Document
from docx.opc.exceptions import PackageNotFoundError
from pypdf import PdfReader
from pypdf.errors import PyPdfError
import pytesseract

MAX_FILE_SIZE = 10 * 1024 * 1024
MAX_IMAGE_PIXELS = 25_000_000
IMAGE_FORMATS = {
    "PNG": "image/png",
    "JPEG": "image/jpeg",
    "WEBP": "image/webp",
    "BMP": "image/bmp",
    "TIFF": "image/tiff",
    "GIF": "image/gif",
}
IMAGE_EXTENSIONS = {
    "PNG": {".png"},
    "JPEG": {".jpg", ".jpeg"},
    "WEBP": {".webp"},
    "BMP": {".bmp"},
    "TIFF": {".tif", ".tiff"},
    "GIF": {".gif"},
}
EXTENSION_TYPES = {
    ".pdf": "pdf",
    ".docx": "docx",
    ".png": "image",
    ".jpg": "image",
    ".jpeg": "image",
    ".webp": "image",
    ".bmp": "image",
    ".tif": "image",
    ".tiff": "image",
    ".gif": "image",
}
DOCX_MIME_TYPE = (
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
)

PATTERNS = {
    "email": re.compile(
        r"\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b", re.IGNORECASE
    ),
    "aadhaar": re.compile(r"(?<!\d)(?:\d[ -]?){11}\d(?!\d)"),
    "pan": re.compile(r"\b[A-Z]{5}\d{4}[A-Z]\b", re.IGNORECASE),
    "phone": re.compile(r"(?<!\d)(?:\+?91[\s-]?)?[6-9]\d{9}(?!\d)"),
    "payment_card": re.compile(r"(?<!\d)(?:\d[ -]?){12,18}\d(?!\d)"),
}
FINDING_LABELS = {
    "email": "Email addresses",
    "aadhaar": "Aadhaar numbers",
    "pan": "PAN numbers",
    "phone": "Phone numbers",
    "payment_card": "Possible payment cards",
}


class ScanInputError(ValueError):
    pass


class ScanUnavailableError(RuntimeError):
    pass


def validate_upload(filename: str, content_type: str | None, contents: bytes) -> str:
    extension = Path(filename).suffix.lower()
    file_type = EXTENSION_TYPES.get(extension)
    if not file_type:
        raise ScanInputError("Only PDF, DOCX, and supported image files are allowed.")
    if not contents:
        raise ScanInputError("The uploaded file is empty.")
    if len(contents) > MAX_FILE_SIZE:
        raise ScanInputError("The file must be 10 MB or smaller.")

    declared_type = (content_type or "").lower()
    if declared_type not in ("", "application/octet-stream"):
        if file_type == "pdf" and declared_type != "application/pdf":
            raise ScanInputError("The file type does not match its PDF extension.")
        if file_type == "docx" and declared_type != DOCX_MIME_TYPE:
            raise ScanInputError("The file type does not match its DOCX extension.")
        if file_type == "image" and not declared_type.startswith("image/"):
            raise ScanInputError("The file type does not match its image extension.")

    if file_type == "pdf" and not contents.startswith(b"%PDF-"):
        raise ScanInputError("The uploaded file is not a valid PDF.")

    if file_type == "docx":
        try:
            with zipfile.ZipFile(io.BytesIO(contents)) as archive:
                if "word/document.xml" not in archive.namelist():
                    raise ScanInputError("The uploaded file is not a valid DOCX.")
        except zipfile.BadZipFile as error:
            raise ScanInputError("The uploaded file is not a valid DOCX.") from error

    if file_type == "image":
        try:
            with Image.open(io.BytesIO(contents)) as image:
                if image.format not in IMAGE_FORMATS:
                    raise ScanInputError("This image format is not supported.")
                if extension not in IMAGE_EXTENSIONS[image.format]:
                    raise ScanInputError(
                        "The image content does not match its file extension."
                    )
                if declared_type.startswith("image/") and declared_type != IMAGE_FORMATS[
                    image.format
                ]:
                    raise ScanInputError(
                        "The image content does not match its declared file type."
                    )
                if image.width * image.height > MAX_IMAGE_PIXELS:
                    raise ScanInputError("The image dimensions are too large to scan.")
                image.verify()
        except UnidentifiedImageError as error:
            raise ScanInputError("The uploaded file is not a supported image.") from error
        except Image.DecompressionBombError as error:
            raise ScanInputError("The image dimensions are too large to scan.") from error
        except OSError as error:
            raise ScanInputError("The uploaded image is invalid.") from error

    return file_type


def extract_text(file_type: str, contents: bytes) -> str:
    try:
        if file_type == "pdf":
            reader = PdfReader(io.BytesIO(contents))
            return "\n".join(page.extract_text() or "" for page in reader.pages)

        if file_type == "docx":
            document = Document(io.BytesIO(contents))
            paragraphs = [paragraph.text for paragraph in document.paragraphs]
            paragraphs.extend(
                cell.text
                for table in document.tables
                for row in table.rows
                for cell in row.cells
            )
            return "\n".join(paragraphs)

        with Image.open(io.BytesIO(contents)) as image:
            return pytesseract.image_to_string(image)
    except pytesseract.TesseractNotFoundError as error:
        raise ScanUnavailableError(
            "Image scanning requires the Tesseract OCR engine to be installed."
        ) from error
    except (
        OSError,
        ValueError,
        zipfile.BadZipFile,
        PackageNotFoundError,
        PyPdfError,
    ) as error:
        raise ScanInputError("The document could not be read.") from error


def _passes_luhn(value: str) -> bool:
    digits = [int(character) for character in value if character.isdigit()]
    if not 13 <= len(digits) <= 19:
        return False
    checksum = 0
    for index, digit in enumerate(reversed(digits)):
        if index % 2:
            digit *= 2
            if digit > 9:
                digit -= 9
        checksum += digit
    return checksum % 10 == 0


def find_personal_information(text: str) -> list[dict[str, str | int]]:
    findings = []
    for finding_type, pattern in PATTERNS.items():
        matches = pattern.findall(text)
        if finding_type == "payment_card":
            matches = [match for match in matches if _passes_luhn(match)]
        if matches:
            findings.append(
                {
                    "type": finding_type,
                    "label": FINDING_LABELS[finding_type],
                    "count": len(matches),
                }
            )
    return findings


def scan_document(file_type: str, contents: bytes) -> list[dict[str, str | int]]:
    return find_personal_information(extract_text(file_type, contents))
