import { useEffect, useId, useState } from "react";
import styles from "./lead-creation.module.css";

type AddressSuggestion = { label: string; street: string; suburb: string; postcode: string };
export function LocationField({ value, onChange, onSelect }: {
  value: string;
  onChange: (value: string) => void;
  onSelect: (address: AddressSuggestion) => void;
}) {
  const listId = useId();
  const [focused, setFocused] = useState(false);
  const [selectedStreet, setSelectedStreet] = useState("");
  const [active, setActive] = useState(-1);
  const [results, setResults] = useState<{ query: string; addresses: AddressSuggestion[]; unavailable?: boolean }>();
  const query = value.trim().toUpperCase().replace(/[.,]/g, " ").replace(/\s+/g, " ");
  const searching = focused && value !== selectedStreet && /^\d[\dA-Z/ -]*[A-Z][A-Z0-9 '/-]*$/.test(query)
    && query.length >= 5 && query.length <= 100;

  useEffect(() => {
    if (!searching || results?.query === query) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch("/api/address-suggestions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ query }),
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(7500)]),
        });
        if (!response.ok) throw new Error("Address lookup failed");
        const addresses: AddressSuggestion[] = await response.json();
        if (!controller.signal.aborted) setResults({ query, addresses });
      } catch {
        if (!controller.signal.aborted) setResults({ query, addresses: [], unavailable: true });
      }
    }, 325);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [query, results?.query, searching]);

  const matches = searching && results?.query === query ? results.addresses : [];
  const open = matches.length > 0;
  const status = searching ? results?.query !== query ? "Searching addresses…"
    : results.unavailable ? "Address lookup is unavailable. Enter the address manually."
    : !open ? "No address matches. Enter the address manually." : "" : "";

  const choose = (address: AddressSuggestion) => {
    setSelectedStreet(address.street);
    setActive(-1);
    setFocused(false);
    onSelect(address);
  };

  return <div className={styles.locationField}>
    <label className={styles.field}>
      <span>Location <em>Optional</em></span>
      <input role="combobox" aria-autocomplete="list" aria-expanded={open} aria-controls={listId}
        aria-activedescendant={open && active >= 0 ? listId + "-" + active : undefined}
        value={value} autoComplete="off" placeholder="Start typing a street address"
        onFocus={() => setFocused(true)}
        onBlur={() => { setFocused(false); setActive(-1); }}
        onChange={event => { setFocused(true); setActive(-1); setSelectedStreet(""); onChange(event.currentTarget.value); }}
        onKeyDown={event => {
          if (event.key === "Escape") { setFocused(false); setActive(-1); return; }
          if (!open) return;
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            setActive(index => event.key === "ArrowDown" ? (index + 1) % matches.length
              : index <= 0 ? matches.length - 1 : index - 1);
          } else if (event.key === "Enter") {
            event.preventDefault();
            if (active >= 0) choose(matches[active]);
          }
        }} />
    </label>
    <ul id={listId} role="listbox" aria-label="Address suggestions" className={styles.addressOptions} hidden={!open}>
      {matches.map((address, index) => <li key={address.label} id={listId + "-" + index} role="option"
        aria-selected={active === index} onPointerDown={event => event.preventDefault()} onClick={() => choose(address)}>
        {address.label}
      </li>)}
    </ul>
    <small className={styles.addressStatus} aria-live="polite">{status || "Choose an Australian address or enter it manually."}</small>
    <small className={styles.addressStatus}><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a></small>
  </div>;
}
