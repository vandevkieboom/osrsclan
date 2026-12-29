import { useEffect, useState } from "react";
import { loadDropWorth, type DropWorth } from "../components/bingo/drop-worth";
import { fetchItemPrices } from "../services/wom";

/** What every drop is worth, with the prices of today. */
export function useDropWorth() {
  const [state, setState] = useState<{
    worthOf: DropWorth | null;
    failed: boolean;
  }>({ worthOf: null, failed: false });
  useEffect(() => {
    let cancelled = false;
    fetchItemPrices()
      .then(loadDropWorth)
      .then((worthOf) => {
        if (!cancelled) setState({ worthOf, failed: false });
      })
      .catch(() => {
        if (!cancelled) setState({ worthOf: null, failed: true });
      });
    return () => {
      cancelled = true;
    };
  }, []);
  return state;
}
