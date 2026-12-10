import io
import unittest
import zipfile

from PIL import Image
from docx import Document

from app.services.scanner import (
    ScanInputError,
    find_personal_information,
    scan_document,
    validate_upload,
)


class ValidateUploadTests(unittest.TestCase):
    def test_accepts_pdf_with_matching_signature(self):
        self.assertEqual(
            validate_upload("document.pdf", "application/pdf", b"%PDF-1.7"),
            "pdf",
        )

    def test_rejects_disallowed_extension(self):
        with self.assertRaises(ScanInputError):
            validate_upload("document.txt", "text/plain", b"private data")

    def test_rejects_mismatched_extension_and_content(self):
        with self.assertRaises(ScanInputError):
            validate_upload("document.pdf", "application/pdf", b"not a pdf")

    def test_accepts_supported_image_content(self):
        image_bytes = io.BytesIO()
        Image.new("RGB", (1, 1)).save(image_bytes, format="PNG")
        self.assertEqual(
            validate_upload("image.png", "image/png", image_bytes.getvalue()),
            "image",
        )

    def test_rejects_image_content_with_a_different_extension(self):
        image_bytes = io.BytesIO()
        Image.new("RGB", (1, 1)).save(image_bytes, format="PNG")
        with self.assertRaises(ScanInputError):
            validate_upload("image.jpg", "image/jpeg", image_bytes.getvalue())

    def test_accepts_valid_docx_content(self):
        document_bytes = io.BytesIO()
        document = Document()
        document.add_paragraph("PAN: ABCDE1234F")
        document.save(document_bytes)

        self.assertEqual(
            validate_upload(
                "document.docx",
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                document_bytes.getvalue(),
            ),
            "docx",
        )

    def test_rejects_docx_without_word_document(self):
        document_bytes = io.BytesIO()
        with zipfile.ZipFile(document_bytes, "w") as archive:
            archive.writestr("not-a-document.xml", "<root />")

        with self.assertRaises(ScanInputError):
            validate_upload(
                "document.docx",
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                document_bytes.getvalue(),
            )


class FindPersonalInformationTests(unittest.TestCase):
    def test_scans_docx_text(self):
        document_bytes = io.BytesIO()
        document = Document()
        document.add_paragraph("PAN: ABCDE1234F")
        document.save(document_bytes)

        self.assertEqual(
            scan_document("docx", document_bytes.getvalue()),
            [{"type": "pan", "label": "PAN numbers", "count": 1}],
        )

    def test_reports_categories_and_counts_without_returning_values(self):
        findings = find_personal_information(
            "Contact me at person@example.com. PAN: ABCDE1234F."
        )

        self.assertEqual(
            findings,
            [
                {"type": "email", "label": "Email addresses", "count": 1},
                {"type": "pan", "label": "PAN numbers", "count": 1},
            ],
        )

    def test_ignores_invalid_payment_card_checksum(self):
        self.assertNotIn(
            "payment_card",
            [
                finding["type"]
                for finding in find_personal_information("Card number: 4111 1111 1111 1112")
            ],
        )

    def test_invalid_pdf_returns_a_scan_input_error(self):
        with self.assertRaises(ScanInputError):
            scan_document("pdf", b"%PDF-1.7")


if __name__ == "__main__":
    unittest.main()
