"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { crmThemes, type CrmTheme } from "../lib/crm-themes";

const preferenceKey = "yeg-sales-crm-colour-theme";
const defaultTheme = crmThemes[0];

const ThemeContext = createContext<{
  theme: CrmTheme;
  selectTheme: (id: string) => boolean;
}>({ theme: defaultTheme, selectTheme: () => false });

function storedTheme() {
  try {
    const saved = localStorage.getItem(preferenceKey);
    const chosen = crmThemes.find(theme => theme.id === saved);
    if (chosen) return chosen;
    const legacyDashboard = localStorage.getItem("yeg-rep-dashboard-theme:Jack");
    let previousCentral: unknown;
    try {
      const sections = JSON.parse(localStorage.getItem("yeg-sales-crm-section-themes") ?? "null");
      previousCentral = sections?.central;
    } catch { /* A malformed legacy setting does not affect the global palette. */ }
    return crmThemes.find(theme => theme.id === previousCentral) ??
      crmThemes.find(theme => theme.id === legacyDashboard) ?? defaultTheme;
  } catch {
    return defaultTheme;
  }
}

export function CrmThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<CrmTheme>(defaultTheme);

  useEffect(() => {
    const refresh = () => setTheme(storedTheme());
    refresh();
    function onStorage(event: StorageEvent) {
      if (event.key === preferenceKey || event.key === null) refresh();
    }
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    const body = document.body;
    const rootStyle = document.documentElement.style;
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
    if (!choice) return false;
    try { localStorage.setItem(preferenceKey, choice.id); } catch { return false; }
    setTheme(choice);
    return true;
  }

  return <ThemeContext.Provider value={{ theme, selectTheme }}>{children}</ThemeContext.Provider>;
}

export function useCrmTheme() {
  return useContext(ThemeContext).theme;
}

export function CrmThemePicker() {
  const { theme, selectTheme } = useContext(ThemeContext);
  const [error, setError] = useState("");
  return <div className="crm-theme-picker">
    <label>
      <span>Colour Theme</span>
      <select value={theme.id} onChange={event => setError(selectTheme(event.target.value) ? "" : "Could not save the theme in this browser.")}>
        {crmThemes.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
      </select>
    </label>
    {error && <small role="alert">{error}</small>}
  </div>;
}
