"use client";

import { useEffect, useState } from "react";
import { loadStore, type Store } from "@/lib/store";

export function useStore(): Store {
  const [store, setStore] = useState<Store>({
    payouts: [],
    scansDone: 0,
    cardsIssued: 0,
    cardId: null,
  });
  useEffect(() => {
    const refresh = () => setStore(loadStore());
    refresh();
    window.addEventListener("loopspend-store", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.removeEventListener("loopspend-store", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, []);
  return store;
}
