// Workspace de entregáveis — armazenamento local por usuário.
// Não altera schema/DB. Vinculado à conversationId atual.

export type DeliverableType =
  | "plano"
  | "diagnostico"
  | "playbook"
  | "sop"
  | "checklist"
  | "script"
  | "cadencia"
  | "relatorio"
  | "plano-30-60-90"
  | "organograma"
  | "fluxograma"
  | "roadmap"
  | "matriz-rpp"
  | "resumo-executivo"
  | "diagrama"
  | "livre";

export const DELIVERABLE_LABELS: Record<DeliverableType, string> = {
  "plano": "Plano de ação",
  "diagnostico": "Diagnóstico",
  "playbook": "Playbook",
  "sop": "SOP",
  "checklist": "Checklist",
  "script": "Script",
  "cadencia": "Cadência",
  "relatorio": "Relatório executivo",
  "plano-30-60-90": "Plano 30/60/90",
  "organograma": "Organograma",
  "fluxograma": "Fluxograma",
  "roadmap": "Roadmap",
  "matriz-rpp": "Matriz RPP",
  "resumo-executivo": "Resumo executivo",
  "diagrama": "Diagrama",
  "livre": "Documento",
};

export type Deliverable = {
  id: string;
  userId: string;
  conversationId: string | null;
  type: DeliverableType;
  title: string;
  content: string; // markdown
  version: number;
  createdAt: number;
  updatedAt: number;
};

const KEY = (uid: string) => `maria:${uid}:workspace`;

const read = (uid: string): Deliverable[] => {
  try {
    const raw = localStorage.getItem(KEY(uid));
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch { return []; }
};

const write = (uid: string, items: Deliverable[]) => {
  try { localStorage.setItem(KEY(uid), JSON.stringify(items)); } catch { /* quota */ }
};

export const workspace = {
  list: (uid: string, conversationId?: string | null): Deliverable[] => {
    const all = read(uid);
    const filtered = conversationId
      ? all.filter((d) => d.conversationId === conversationId)
      : all;
    return filtered.sort((a, b) => b.updatedAt - a.updatedAt);
  },

  create: (uid: string, input: Omit<Deliverable, "id" | "userId" | "version" | "createdAt" | "updatedAt">): Deliverable => {
    const now = Date.now();
    const d: Deliverable = {
      id: crypto.randomUUID(),
      userId: uid,
      version: 1,
      createdAt: now,
      updatedAt: now,
      ...input,
    };
    const all = read(uid);
    all.push(d);
    write(uid, all);
    return d;
  },

  update: (uid: string, id: string, patch: Partial<Pick<Deliverable, "title" | "content" | "type">>): Deliverable | null => {
    const all = read(uid);
    const idx = all.findIndex((d) => d.id === id);
    if (idx < 0) return null;
    all[idx] = { ...all[idx], ...patch, version: all[idx].version + 1, updatedAt: Date.now() };
    write(uid, all);
    return all[idx];
  },

  remove: (uid: string, id: string) => {
    write(uid, read(uid).filter((d) => d.id !== id));
  },

  duplicate: (uid: string, id: string): Deliverable | null => {
    const all = read(uid);
    const src = all.find((d) => d.id === id);
    if (!src) return null;
    const now = Date.now();
    const copy: Deliverable = {
      ...src,
      id: crypto.randomUUID(),
      title: `${src.title} (cópia)`,
      version: 1,
      createdAt: now,
      updatedAt: now,
    };
    all.push(copy);
    write(uid, all);
    return copy;
  },

  count: (uid: string, conversationId?: string | null): number => {
    return workspace.list(uid, conversationId).length;
  },
};
