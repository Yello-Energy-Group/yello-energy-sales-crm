"use client";

import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { crmSectionLabels, crmThemes, type CrmSection, type CrmTheme } from "../lib/crm-themes";

const preferenceKey = "yeg-sales-crm-colour-theme";
const sectionPreferenceKey = "yeg-sales-crm-section-themes";
const sections = Object.keys(crmSectionLabels) as CrmSection[];
type SectionDefaults = Partial<Record<CrmSection, CrmTheme["id"]>>;
type SectionPalette = CrmTheme["id"] | "default";

const ThemeContext = createContext<{
  theme: CrmTheme | undefined;
  savedTheme: CrmTheme | undefined;
  globalTheme: CrmTheme | undefined;
  sectionDefaults: SectionDefaults;
  setSection: (section: CrmSection | undefined) => void;
  selectTheme: (id: string) => void;
  saveDefault: (id: string) => boolean;
  saveSections: (selected: CrmSection[], palette: SectionPalette) => boolean;
}>({
  theme: undefined,
  savedTheme: undefined,
  globalTheme: undefined,
  sectionDefaults: {},
  setSection: () => {},
  selectTheme: () => {},
  saveDefault: () => false,
  saveSections: () => false,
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

function storedSectionDefaults(): SectionDefaults {
  const saved: unknown = JSON.parse(localStorage.getItem(sectionPreferenceKey) ?? "{}");
  const defaults: SectionDefaults = {};
  if (saved && typeof saved === "object") {
    for (const section of sections) {
      const id = (saved as Record<string, unknown>)[section];
      const theme = crmThemes.find(option => option.id === id);
      if (theme) defaults[section] = theme.id;
    }
  }
  return defaults;
}

export function CrmThemeProvider({ children, toolbar = true }: { children: ReactNode; toolbar?: boolean }) {
  const pathname = usePathname();
  const [section, setSection] = useState<CrmSection>();
  const [selection, setSelection] = useState<{ theme: CrmTheme; section: CrmSection | undefined }>();
  const [globalTheme, setGlobalTheme] = useState<CrmTheme>();
  const [sectionDefaults, setSectionDefaults] = useState<SectionDefaults>({});
  const sectionTheme = section && crmThemes.find(theme => theme.id === sectionDefaults[section]);
  const savedTheme = sectionTheme || globalTheme;
  const preview = selection?.section === section ? selection?.theme : undefined;
  const theme = preview ?? savedTheme;

  useEffect(() => {
    const refresh = () => {
      setGlobalTheme(storedTheme());
      try { setSectionDefaults(storedSectionDefaults()); } catch { setSectionDefaults({}); }
    };
    refresh();
    function onStorage(event: StorageEvent) {
      if (event.key === preferenceKey || event.key === sectionPreferenceKey || !event.key) refresh();
    }
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => { setSelection(undefined); }, [section]);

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
    if (choice) setSelection({ theme: choice, section });
  }

  function saveSections(selected: CrmSection[], palette: SectionPalette) {
    let next: SectionDefaults;
    try { next = storedSectionDefaults(); } catch { next = {}; }
    for (const item of selected) {
      if (palette === "default") delete next[item];
      else next[item] = palette;
    }
    try { localStorage.setItem(sectionPreferenceKey, JSON.stringify(next)); } catch { return false; }
    setSectionDefaults(next);
    if (section && selected.includes(section)) setSelection(undefined);
    return true;
  }

  function saveDefault(id: string) {
    const choice = crmThemes.find(option => option.id === id);
    if (!choice) return false;
    if (section) return saveSections([section], choice.id);
    try { localStorage.setItem(preferenceKey, choice.id); } catch { return false; }
    setGlobalTheme(choice);
    return true;
  }

  return <ThemeContext.Provider value={{ theme, savedTheme, globalTheme, sectionDefaults, setSection, selectTheme, saveDefault, saveSections }}>
    {toolbar && pathname !== "/rep-dashboard" && <div className="crm-theme-toolbar"><CrmThemePicker /></div>}
    {children}
  </ThemeContext.Provider>;
}

export function CrmThemeSection({ section }: { section: CrmSection }) {
  const { setSection } = useContext(ThemeContext);
  useEffect(() => {
    setSection(section);
    return () => setSection(undefined);
  }, [section, setSection]);
  return null;
}

export function CrmSectionThemeSettings({ className }: { className: string }) {
  const { globalTheme, sectionDefaults, saveSections } = useContext(ThemeContext);
  const [selected, setSelected] = useState<CrmSection[]>([]);
  const [palette, setPalette] = useState<SectionPalette | "">("");
  const [message, setMessage] = useState("");

  return <form className={className} aria-label="Section colour defaults" onSubmit={event => {
    event.preventDefault();
    if (!palette || !selected.length) return;
    setMessage(saveSections(selected, palette) ? "Section defaults saved." : "Could not save the defaults in this browser.");
  }}>
    <fieldset aria-label="Sidebar sections">
      {sections.map(section => {
        const saved = crmThemes.find(theme => theme.id === sectionDefaults[section]);
        const theme = saved ?? globalTheme;
        return <label key={section}>
          <span>{crmSectionLabels[section]}</span>
          <input type="checkbox" aria-label={crmSectionLabels[section]} checked={selected.includes(section)} onChange={event => {
            const checked = event.target.checked;
            setSelected(current => checked ? [...current, section] : current.filter(item => item !== section));
            setMessage("");
          }} />
          <small>{theme?.label ?? "Page default"}{!saved && theme ? " (CRM default)" : ""}</small>
        </label>;
      })}
    </fieldset>
    <div>
      <label>
        <span>Section palette</span>
        <select value={palette} onChange={event => { setPalette(event.target.value as SectionPalette | ""); setMessage(""); }}>
          <option value="" disabled>Choose a palette</option>
          <option value="default">Use CRM default</option>
          {crmThemes.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
        </select>
      </label>
      <button type="submit" disabled={!selected.length || !palette}>Save defaults</button>
    </div>
    {message && <span role="status">{message}</span>}
  </form>;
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
