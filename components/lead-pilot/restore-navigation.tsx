"use client";

import { useEffect } from "react";

export function RestoreNavigation() {
  useEffect(() => {
    const refresh = (event: PageTransitionEvent) => { if (event.persisted) location.reload(); };
    window.addEventListener("pageshow", refresh);
    return () => window.removeEventListener("pageshow", refresh);
  }, []);
  return null;
}
