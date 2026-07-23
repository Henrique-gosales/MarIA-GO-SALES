// Local-only user preferences (no DB changes, keyed per userId).
// Handles pinned/archived conversations, saved messages, and attachment markers.

const key = (uid: string, k: string) => `maria:${uid}:${k}`;

const readSet = (uid: string, k: string): Set<string> => {
  try {
    const raw = localStorage.getItem(key(uid, k));
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return new Set(Array.isArray(arr) ? arr : []);
  } catch { return new Set(); }
};

const writeSet = (uid: string, k: string, s: Set<string>) => {
  try { localStorage.setItem(key(uid, k), JSON.stringify([...s])); } catch { /* quota */ }
};

export const prefs = {
  pinned:    (uid: string) => readSet(uid, "pinned"),
  archived:  (uid: string) => readSet(uid, "archived"),
  hasAttach: (uid: string) => readSet(uid, "attach"),
  saved:     (uid: string) => readSet(uid, "saved"),

  togglePin: (uid: string, id: string) => {
    const s = readSet(uid, "pinned");
    s.has(id) ? s.delete(id) : s.add(id);
    writeSet(uid, "pinned", s);
    return s;
  },
  toggleArchive: (uid: string, id: string) => {
    const s = readSet(uid, "archived");
    s.has(id) ? s.delete(id) : s.add(id);
    writeSet(uid, "archived", s);
    return s;
  },
  markAttach: (uid: string, id: string) => {
    const s = readSet(uid, "attach");
    if (!s.has(id)) { s.add(id); writeSet(uid, "attach", s); }
  },
  toggleSaved: (uid: string, msgKey: string) => {
    const s = readSet(uid, "saved");
    s.has(msgKey) ? s.delete(msgKey) : s.add(msgKey);
    writeSet(uid, "saved", s);
    return s;
  },
  isSaved: (uid: string, msgKey: string) => readSet(uid, "saved").has(msgKey),
};
