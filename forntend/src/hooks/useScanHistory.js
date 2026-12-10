import { useCallback, useEffect, useState } from "react";
import client from "../api/client";

async function fetchScans() {
  const { data } = await client.get("/scans");
  return data;
}

export default function useScanHistory() {
  const [scans, setScans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setScans(await fetchScans());
    } catch (requestError) {
      setError(
        requestError.response?.data?.detail ||
          "Could not load your scan history. Please try again.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchScans()
      .then((data) => {
        if (active) setScans(data);
      })
      .catch((requestError) => {
        if (active) {
          setError(
            requestError.response?.data?.detail ||
              "Could not load your scan history. Please try again.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  return { scans, loading, error, refresh };
}
