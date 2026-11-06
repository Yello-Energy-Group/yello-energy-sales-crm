"use client";

import { useEffect } from "react";

const dropdownSelector = 'details[data-close-on-outside="true"][open]';

export function DropdownOutsideClose() {
  useEffect(() => {
    function closeOutsideDropdowns(event: PointerEvent) {
      const target = event.target;
      if (!(target instanceof Node)) return;

      document.querySelectorAll<HTMLDetailsElement>(dropdownSelector).forEach((dropdown) => {
        if (!dropdown.contains(target)) dropdown.open = false;
      });
    }

    function closeDropdownsWithEscape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      document.querySelectorAll<HTMLDetailsElement>(dropdownSelector).forEach((dropdown) => {
        dropdown.open = false;
      });
    }

    document.addEventListener("pointerdown", closeOutsideDropdowns);
    document.addEventListener("keydown", closeDropdownsWithEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutsideDropdowns);
      document.removeEventListener("keydown", closeDropdownsWithEscape);
    };
  }, []);

  return null;
}
