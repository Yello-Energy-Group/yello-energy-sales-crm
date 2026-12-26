"use client";

import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { crmThemes, type CrmTheme } from "../lib/crm-themes";

const preferenceKey = "yeg-sales-crm-colour-theme";
const ThemeContext = createContext<{
  theme: CrmTheme | undefined;
  savedTheme: CrmTheme | undefined;
  selectTheme: (id: string) => void;
  saveDefault: (id: string) => boolean;
}>({
  theme: undefined,
  savedTheme: undefined,
  selectTheme: () => {},
  saveDefault: () => false,
});

function storedTheme() {
  try {
    const saved = localStorage.getItem(preferenceKey);
    const rep = new URLSearchParams(window.location.search).get("rep") || "Jack";
    const legacy = saved === null ? localStorage.getItem(`yeg-rep-dashboard-theme:${rep}`) : null;
    return crmThemes.find(theme => theme.id === (saved ?? legacy));
  } catch {
    return undefined;
  }
}

export function CrmThemeProvider({ children, toolbar = true }: { children: ReactNode; toolbar?: boolean }) {
  const pathname = usePathname();
  const [selection, setSelection] = useState<CrmTheme>();
  const [savedTheme, setSavedTheme] = useState<CrmTheme>();
  const theme = selection ?? savedTheme;

  useEffect(() => {
    const refresh = () => setSavedTheme(storedTheme());
    refresh();
    function onStorage(event: StorageEvent) {
      if (event.key === preferenceKey || !event.key) refresh();
    }
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    const body = document.body;
    const rootStyle = document.documentElement.style;
    if (!theme) return;
    body.dataset.crmTheme = theme.id;
    rootStyle.setProperty("--team-primary", theme.primary);
    rootStyle.setProperty("--team-deep", theme.deep);
    rootStyle.setProperty("--team-bright", theme.bright);
    rootStyle.setProperty("--team-canvas", theme.canvas);
    return () => {
      delete body.dataset.crmTheme;
      for (const property of ["--team-primary", "--team-deep", "--team-bright", "--team-canvas"]) rootStyle.removeProperty(property);
    };
  }, [theme]);

  function selectTheme(id: string) {
    const choice = crmThemes.find(option => option.id === id);
    if (choice) setSelection(choice);
  }

  function saveDefault(id: string) {
    const choice = crmThemes.find(option => option.id === id);
    if (!choice) return false;
    try { localStorage.setItem(preferenceKey, choice.id); } catch { return false; }
    setSavedTheme(choice);
    return true;
  }

  return <ThemeContext.Provider value={{ theme, savedTheme, selectTheme, saveDefault }}>
    {toolbar && pathname !== "/rep-dashboard" && <div className="crm-theme-toolbar"><CrmThemePicker /></div>}
    {children}
  </ThemeContext.Provider>;
}

export function useCrmTheme() {
  return useContext(ThemeContext).theme;
}

export function CrmThemePicker({ defaultTheme, className }: { defaultTheme?: CrmTheme["id"]; className?: string }) {
  const { theme, savedTheme, selectTheme, saveDefault } = useContext(ThemeContext);
  const [message, setMessage] = useState("");
  const current = theme?.id ?? defaultTheme ?? "";
  const isSaved = savedTheme?.id === current;
  return <div className={className ? `crm-theme-picker ${className}` : "crm-theme-picker"}>
    <label>
      <span>Colour Theme</span>
      <select value={current} onChange={event => { selectTheme(event.target.value); setMessage(""); }}>
        {!defaultTheme && <option value="" disabled>Page default</option>}
        {crmThemes.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
      </select>
    </label>
    <button type="button" disabled={!current || isSaved} onClick={() => setMessage(saveDefault(current) ? "" : "Could not save the default in this browser.")}>
      {isSaved ? "Default saved" : "Set as default"}
    </button>
    {message && <span role="status">{message}</span>}
  </div>;
}
