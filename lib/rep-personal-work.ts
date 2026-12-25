export type RepNote = {
  id: string;
  title: string;
  detail: string;
  kind: "Note" | "Reminder" | "Task";
  dueAt: string;
  done: boolean;
  createdAt: string;
  changes?: { at: string; done: boolean }[];
};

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

export function repNoteLink(rep: string, id?: string, kind?: RepNote["kind"]) {
  return "/rep-notes?" + new URLSearchParams({ rep, ...(kind ? { kind } : {}) }) + (id ? "#entry-" + encodeURIComponent(id) : "");
}
