import { useEffect, useMemo, useState } from "react";
import { MessageSquare, Pencil, Trash2, Check, X, Plus, Loader2, Search, Star, Archive, ArchiveRestore, Paperclip, Pin } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { prefs } from "@/lib/prefs";
import { CATEGORY_META, type ConvCategory } from "@/lib/classify";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

type Conversation = {
  id: string;
  title: string;
  updated_at: string;
  category: string | null;
};

type Period = "all" | "today" | "7d" | "30d";
type CatFilter = "all" | ConvCategory;

interface Props {
  userId: string;
  currentId: string | null;
  refreshKey: number;
  onSelect: (id: string) => void;
  onNew: () => void;
  onDeleteCurrent: () => void;
  trigger: React.ReactNode;
}

export const ConversationHistory = ({
  userId,
  currentId,
  refreshKey,
  onSelect,
  onNew,
  onDeleteCurrent,
  trigger,
}: Props) => {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [period, setPeriod] = useState<Period>("all");
  const [showArchived, setShowArchived] = useState(false);
  const [pinned, setPinned] = useState<Set<string>>(new Set());
  const [archived, setArchived] = useState<Set<string>>(new Set());
  const [hasAttach, setHasAttach] = useState<Set<string>>(new Set());
  const [catFilter, setCatFilter] = useState<CatFilter>("all");

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("conversations")
      .select("id,title,updated_at,category")
      .eq("user_id", userId)
      .order("updated_at", { ascending: false })
      .limit(200);
    if (error) toast.error("Falha ao carregar histórico.");
    else setItems((data || []) as Conversation[]);
    setLoading(false);
  };

  useEffect(() => {
    if (open) {
      load();
      setPinned(prefs.pinned(userId));
      setArchived(prefs.archived(userId));
      setHasAttach(prefs.hasAttach(userId));
    }
  }, [open, refreshKey, userId]);

  const startRename = (c: Conversation) => {
    setEditingId(c.id);
    setEditValue(c.title);
  };

  const saveRename = async (id: string) => {
    const title = editValue.trim() || "Sem título";
    const { error } = await supabase
      .from("conversations")
      .update({ title })
      .eq("id", id);
    if (error) { toast.error("Não consegui renomear."); return; }
    setItems((prev) => prev.map((c) => (c.id === id ? { ...c, title } : c)));
    setEditingId(null);
  };

  const confirmDelete = async () => {
    if (!deleteId) return;
    const id = deleteId;
    setDeleteId(null);
    await supabase.from("messages").delete().eq("conversation_id", id);
    const { error } = await supabase.from("conversations").delete().eq("id", id);
    if (error) { toast.error("Falha ao apagar a conversa."); return; }
    setItems((prev) => prev.filter((c) => c.id !== id));
    if (currentId === id) onDeleteCurrent();
    toast.success("Conversa apagada.");
  };

  const togglePin = (id: string) => setPinned(new Set(prefs.togglePin(userId, id)));
  const toggleArchive = (id: string) => setArchived(new Set(prefs.toggleArchive(userId, id)));

  const inPeriod = (iso: string) => {
    if (period === "all") return true;
    const d = new Date(iso).getTime();
    const now = Date.now();
    if (period === "today") {
      const start = new Date(); start.setHours(0, 0, 0, 0);
      return d >= start.getTime();
    }
    if (period === "7d")  return now - d <= 7  * 86400_000;
    if (period === "30d") return now - d <= 30 * 86400_000;
    return true;
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items
      .filter((c) => (showArchived ? archived.has(c.id) : !archived.has(c.id)))
      .filter((c) => inPeriod(c.updated_at))
      .filter((c) => catFilter === "all" || (c.category || "Geral") === catFilter)
      .filter((c) => !q || (c.title || "").toLowerCase().includes(q))
      .sort((a, b) => {
        const pa = pinned.has(a.id) ? 1 : 0;
        const pb = pinned.has(b.id) ? 1 : 0;
        if (pa !== pb) return pb - pa;
        return b.updated_at.localeCompare(a.updated_at);
      });
  }, [items, query, period, pinned, archived, showArchived, catFilter]);

  const fmtDate = (iso: string) => {
    const d = new Date(iso);
    const now = new Date();
    const sameDay =
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate();
    return sameDay
      ? d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
      : d.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });
  };

  const PERIODS: { id: Period; label: string }[] = [
    { id: "all",   label: "Tudo" },
    { id: "today", label: "Hoje" },
    { id: "7d",    label: "7d" },
    { id: "30d",   label: "30d" },
  ];

  return (
    <>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>{trigger}</SheetTrigger>
        <SheetContent
          side="left"
          className="w-[88vw] sm:w-[380px] bg-background border-r border-white/20 p-0 flex flex-col"
        >
          <SheetHeader className="px-4 pt-5 pb-3 border-b border-white/15">
            <SheetTitle className="font-display tracking-[0.2em] text-sm gold-gradient-text">
              HISTÓRICO
            </SheetTitle>
          </SheetHeader>

          <div className="px-3 py-3 space-y-2 border-b border-white/10">
            <button
              onClick={() => { onNew(); setOpen(false); }}
              className="w-full flex items-center justify-center gap-2 h-10 rounded-lg border border-white/40 text-foreground hover:bg-accent/10 transition text-sm"
            >
              <Plus className="w-4 h-4" /> Nova análise
            </button>

            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar conversa…"
                className="w-full pl-8 pr-2 h-9 rounded-lg bg-input/70 border border-white/20 focus:border-white/60 focus:outline-none text-xs placeholder:text-muted-foreground/70"
              />
            </div>

            <div className="flex items-center gap-1">
              {PERIODS.map((p) => (
                <button
                  key={p.id}
                  onClick={() => setPeriod(p.id)}
                  className={`flex-1 text-[10px] uppercase tracking-wider py-1.5 rounded-md border transition ${
                    period === p.id
                      ? "border-white/70 bg-white/10 text-foreground"
                      : "border-white/15 text-muted-foreground hover:text-foreground hover:border-white/40"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 flex-wrap">
              {(["all","Comercial","Liderança","Analytics","Playbooks","RPP","IA","Diagramas","Geral"] as CatFilter[]).map((cat) => {
                const count = cat === "all" ? items.length : items.filter(i => (i.category || "Geral") === cat).length;
                if (cat !== "all" && count === 0) return null;
                const active = catFilter === cat;
                return (
                  <button key={cat} onClick={() => setCatFilter(cat)}
                    className={`text-[9px] uppercase tracking-wider px-2 py-1 rounded-full border transition ${
                      active ? "border-white/70 bg-white/10 text-foreground" : "border-white/15 text-muted-foreground hover:text-foreground hover:border-white/40"
                    }`}>
                    {cat === "all" ? "Todas" : cat} <span className="opacity-60">({count})</span>
                  </button>
                );
              })}
            </div>

            <button
              onClick={() => setShowArchived((v) => !v)}
              className={`w-full flex items-center justify-center gap-1.5 text-[10px] uppercase tracking-wider py-1.5 rounded-md border transition ${
                showArchived
                  ? "border-white/60 bg-white/10 text-foreground"
                  : "border-white/15 text-muted-foreground hover:text-foreground"
              }`}
            >
              {showArchived ? <ArchiveRestore className="w-3 h-3" /> : <Archive className="w-3 h-3" />}
              {showArchived ? "Ver ativas" : "Ver arquivadas"}
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-2 py-2">
            {loading && (
              <div className="flex items-center justify-center py-10 text-muted-foreground">
                <Loader2 className="w-4 h-4 animate-spin" />
              </div>
            )}

            {!loading && filtered.length === 0 && (
              <p className="text-center text-xs text-muted-foreground px-4 py-10">
                {query ? "Nada encontrado para essa busca." : showArchived ? "Sem conversas arquivadas." : "Nenhuma conversa neste período."}
              </p>
            )}

            {!loading &&
              filtered.map((c) => {
                const active = c.id === currentId;
                const editing = editingId === c.id;
                const isPinned = pinned.has(c.id);
                const isArchived = archived.has(c.id);
                const attach = hasAttach.has(c.id);
                return (
                  <div
                    key={c.id}
                    className={`group rounded-lg mb-1 transition border ${
                      active
                        ? "border-white/50 bg-accent/10"
                        : "border-transparent hover:border-white/20 hover:bg-primary/5"
                    }`}
                  >
                    {editing ? (
                      <div className="flex items-center gap-1 px-2 py-2">
                        <input
                          autoFocus
                          value={editValue}
                          onChange={(e) => setEditValue(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") saveRename(c.id);
                            if (e.key === "Escape") setEditingId(null);
                          }}
                          className="flex-1 min-w-0 bg-input border border-white/40 rounded px-2 py-1 text-xs focus:outline-none focus:border-white"
                        />
                        <button onClick={() => saveRename(c.id)} className="w-7 h-7 flex items-center justify-center rounded text-foreground hover:bg-accent/15">
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button onClick={() => setEditingId(null)} className="w-7 h-7 flex items-center justify-center rounded text-muted-foreground hover:bg-primary/10">
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1 px-2 py-2">
                        <button
                          onClick={() => { onSelect(c.id); setOpen(false); }}
                          className="flex-1 min-w-0 flex items-start gap-2 text-left"
                        >
                          <MessageSquare className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${active ? "text-foreground" : "text-muted-foreground"}`} />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              {isPinned && <Pin className="w-3 h-3 text-primary shrink-0" />}
                              <p className={`text-xs truncate ${active ? "text-foreground" : "text-foreground/85"}`}>
                                {c.title || "Sem título"}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                              <span>{fmtDate(c.updated_at)}</span>
                              {attach && <Paperclip className="w-2.5 h-2.5" />}
                              {c.category && c.category !== "Geral" && (
                                <span className={`text-[8px] uppercase tracking-widest px-1 py-px rounded border ${CATEGORY_META[(c.category as ConvCategory)]?.color || CATEGORY_META.Geral.color}`}>
                                  {c.category}
                                </span>
                              )}
                              {isArchived && <span className="uppercase tracking-wider text-[9px]">arquivada</span>}
                            </div>
                          </div>
                        </button>
                        <button
                          onClick={() => togglePin(c.id)}
                          className={`w-7 h-7 flex items-center justify-center rounded hover:bg-accent/10 transition ${
                            isPinned ? "text-primary opacity-100" : "text-muted-foreground opacity-0 group-hover:opacity-100 hover:text-primary"
                          }`}
                          title={isPinned ? "Desafixar" : "Fixar"}
                        >
                          <Star className={`w-3.5 h-3.5 ${isPinned ? "fill-current" : ""}`} />
                        </button>
                        <button
                          onClick={() => toggleArchive(c.id)}
                          className="w-7 h-7 flex items-center justify-center rounded text-muted-foreground opacity-0 group-hover:opacity-100 hover:text-foreground hover:bg-accent/10 transition"
                          title={isArchived ? "Desarquivar" : "Arquivar"}
                        >
                          {isArchived ? <ArchiveRestore className="w-3.5 h-3.5" /> : <Archive className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          onClick={() => startRename(c)}
                          className="w-7 h-7 flex items-center justify-center rounded text-muted-foreground opacity-0 group-hover:opacity-100 hover:text-foreground hover:bg-accent/10 transition"
                          title="Renomear"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => setDeleteId(c.id)}
                          className="w-7 h-7 flex items-center justify-center rounded text-muted-foreground opacity-0 group-hover:opacity-100 hover:text-destructive hover:bg-destructive/10 transition"
                          title="Apagar"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
          </div>
        </SheetContent>
      </Sheet>

      <AlertDialog open={!!deleteId} onOpenChange={(o) => !o && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Apagar conversa?</AlertDialogTitle>
            <AlertDialogDescription>
              Essa ação não pode ser desfeita. Todas as mensagens dessa conversa serão removidas.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Apagar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};
