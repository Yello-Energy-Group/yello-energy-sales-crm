export type RepNote = {
  id: string;
  title: string;
  detail: string;
  kind: "Note" | "Reminder" | "Task";
  dueAt: string;
  done: boolean;
  createdAt: string;
  important?: boolean;
  importanceHistory?: { at: string; important: boolean }[];
  changes?: { at: string; done: boolean }[];
};

export const noteSections = [
  { id: "reminders", label: "My Reminders" },
  { id: "important", label: "Important Notes" },
  { id: "planner", label: "My Planner" },
  { id: "random", label: "Random Notes" },
  { id: "deals", label: "Deal Notes" },
] as const;
export type NoteSection = typeof noteSections[number]["id"];

export function parseNoteSection(value: string | null) {
  return noteSections.find(section => section.id === value)?.id;
}

export const repPersonalWorkChanged = "rep-personal-work-changed";
const storageKey = (rep: string) => "yeg-rep-notes:" + encodeURIComponent(rep);

export function loadRepNotes(rep: string): RepNote[] {
  try {
    const entries: unknown = JSON.parse(localStorage.getItem(storageKey(rep)) ?? "[]");
    return Array.isArray(entries) ? entries : [];
  } catch { return []; }
}

function saveRepNotes(rep: string, entries: RepNote[]) {
  localStorage.setItem(storageKey(rep), JSON.stringify(entries));
  window.dispatchEvent(new Event(repPersonalWorkChanged));
}

export function addRepNote(rep: string, note: RepNote) {
  saveRepNotes(rep, [note, ...loadRepNotes(rep)]);
}

export function setRepNoteDone(rep: string, id: string, done: boolean) {
  const entries = loadRepNotes(rep);
  const entry = entries.find(note => note.id === id && note.kind !== "Note");
  if (!entry || entry.done === done) return;
  const updated = { ...entry, done, changes: [...(entry.changes ?? []), { at: new Date().toISOString(), done }] };
  saveRepNotes(rep, entries.map(note => note.id === id ? updated : note));
}

export function setRepNoteImportant(rep: string, id: string, important: boolean) {
  const entries = loadRepNotes(rep);
  const entry = entries.find(note => note.id === id && note.kind === "Note");
  if (!entry || Boolean(entry.important) === important) return;
  const updated = { ...entry, important, importanceHistory: [...(entry.importanceHistory ?? []), { at: new Date().toISOString(), important }] };
  saveRepNotes(rep, entries.map(note => note.id === id ? updated : note));
}

export function repNoteLink(rep: string, id?: string, kind?: RepNote["kind"], noteSection?: NoteSection) {
  const params = new URLSearchParams({ rep, ...(kind ? { kind } : {}), ...(noteSection ? { noteSection } : {}) });
  return "/rep-notes?" + params + (id ? "#entry-" + encodeURIComponent(id) : "");
}
