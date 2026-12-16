"use client";

import { useEffect, useRef, useState } from "react";

function save(key: string, ids: string[]) {
  try {
    sessionStorage.setItem(key, JSON.stringify(ids));
  } catch {
    // Storage unavailable; selection just won't persist.
  }
}

/** Remembers checkbox selections across full page reloads (search forms submit with GET). */
export function useStoredSelection(key: string, initial: string[] = []) {
  const [selected, setSelected] = useState(initial);
  const hydrated = useRef(false);
  const initialRef = useRef(initial);

  useEffect(() => {
    if (!hydrated.current) {
      hydrated.current = true;
      if (initialRef.current.length > 0) {
        save(key, initialRef.current);
        return;
      }
      try {
        const stored: unknown = JSON.parse(sessionStorage.getItem(key) ?? "[]");
        if (Array.isArray(stored)) {
          setSelected(stored.filter((id): id is string => typeof id === "string"));
        }
      } catch {
        // Ignore unreadable storage and start with no selection.
      }
      return;
    }
    save(key, selected);
  }, [key, selected]);

  return [selected, setSelected] as const;
}
