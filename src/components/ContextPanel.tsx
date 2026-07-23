import { useEffect, useState } from "react";
import { Brain, Loader2, Pencil, Trash2, Check, X, Plus, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import {
  Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger,
} from "@/components/ui/sheet";

type Mem = { id: string; key: string; value: string; updated_at: string };

interface Props {
  userId: string;
  trigger: React.ReactNode;
}

// "Contexto da operação" — visualização discreta da memória contextual.
// O usuário pode ver, editar, corrigir, excluir e adicionar itens.
export const ContextPanel = ({ userId, trigger }: Props) => {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Mem[]>([]);
  const [loading, setLoading] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  const [draft, setDraft] = useState({ key: "", value: "" });

  const load = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("user_memory")
      .select("id,key,value,updated_at")
      .eq("user_id", userId)
      .order("updated_at", { ascending: false })
      .limit(200);
    if (error) toast.error("Falha ao carregar contexto.");
    else setItems(data || []);
    setLoading(false);
  };

  useEffect(() => { if (open) load(); }, [open, userId]);

  const saveEdit = async (id: string) => {
    const v = editValue.trim();
    if (!v) { toast.error("Conteúdo vazio."); return; }
    const { error } = await supabase
      .from("user_memory")
      .update({ value: v, updated_at: new Date().toISOString() })
      .eq("id", id);
    if (error) { toast.error("Não consegui salvar."); return; }
    setItems((prev) => prev.map((m) => m.id === id ? { ...m, value: v } : m));
    setEditingId(null);
    toast.success("Contexto atualizado.");
  };

  const remove = async (id: string) => {
    if (!confirm("Remover este item de contexto?")) return;
    const { error } = await supabase.from("user_memory").delete().eq("id", id);
    if (error) { toast.error("Falha ao remover."); return; }
    setItems((prev) => prev.filter((m) => m.id !== id));
    toast.success("Removido.");
  };

  const add = async () => {
    const k = draft.key.trim().toLowerCase().replace(/\s+/g, "_");
    const v = draft.value.trim();
    if (!k || !v) { toast.error("Preencha chave e valor."); return; }
    const { data, error } = await supabase
      .from("user_memory")
      .upsert({ user_id: userId, key: k, value: v, updated_at: new Date().toISOString() }, { onConflict: "user_id,key" })
      .select("id,key,value,updated_at")
      .single();
    if (error) { toast.error("Falha ao adicionar."); return; }
    setItems((prev) => [data as Mem, ...prev.filter((m) => m.id !== (data as Mem).id)]);
    setDraft({ key: "", value: "" });
    toast.success("Contexto adicionado.");
  };

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>{trigger}</SheetTrigger>
      <SheetContent side="right" className="w-[92vw] sm:w-[420px] bg-background border-l border-white/20 p-0 flex flex-col">
        <SheetHeader className="px-4 pt-5 pb-3 border-b border-white/15">
          <SheetTitle className="font-display tracking-[0.2em] text-sm gold-gradient-text flex items-center gap-2">
            <Brain className="w-4 h-4" /> CONTEXTO DA OPERAÇÃO
          </SheetTitle>
          <p className="text-[10px] uppercase tracking-widest text-muted-foreground">
            O que a MarIA lembra sobre você. Corrija, remova ou complete.
          </p>
        </SheetHeader>

        <div className="px-3 py-3 space-y-2 border-b border-white/10">
          <div className="grid grid-cols-2 gap-2">
            <input
              value={draft.key}
              onChange={(e) => setDraft({ ...draft, key: e.target.value })}
              placeholder="chave (empresa, ticket, meta…)"
              className="h-9 rounded-lg bg-input/70 border border-white/20 focus:border-white/60 focus:outline-none text-xs px-2"
            />
            <input
              value={draft.value}
              onChange={(e) => setDraft({ ...draft, value: e.target.value })}
              placeholder="valor"
              className="h-9 rounded-lg bg-input/70 border border-white/20 focus:border-white/60 focus:outline-none text-xs px-2"
            />
          </div>
          <button
            onClick={add}
            className="w-full flex items-center justify-center gap-2 h-9 rounded-lg border border-white/40 text-foreground hover:bg-accent/10 transition text-xs"
          >
            <Plus className="w-3.5 h-3.5" /> Adicionar / atualizar item
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-3">
          {loading && (
            <div className="flex items-center justify-center py-10 text-muted-foreground">
              <Loader2 className="w-4 h-4 animate-spin" />
            </div>
          )}

          {!loading && items.length === 0 && (
            <div className="text-center text-xs text-muted-foreground px-4 py-10 space-y-2">
              <ShieldCheck className="w-6 h-6 mx-auto opacity-60" />
              <p>Nenhum item de contexto ainda.</p>
              <p className="text-[10px] opacity-80">A MarIA irá aprender à medida que você conversar. Você pode adicionar/corrigir aqui a qualquer momento.</p>
            </div>
          )}

          <ul className="space-y-1.5">
            {items.map((m) => {
              const editing = editingId === m.id;
              return (
                <li key={m.id} className="rounded-lg border border-white/15 bg-secondary/30 p-3">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-[10px] uppercase tracking-widest text-primary font-display truncate">{m.key}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      {editing ? (
                        <>
                          <button onClick={() => saveEdit(m.id)} className="w-6 h-6 flex items-center justify-center rounded hover:bg-accent/10 text-foreground">
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button onClick={() => setEditingId(null)} className="w-6 h-6 flex items-center justify-center rounded hover:bg-accent/10 text-muted-foreground">
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </>
                      ) : (
                        <>
                          <button onClick={() => { setEditingId(m.id); setEditValue(m.value); }} className="w-6 h-6 flex items-center justify-center rounded text-muted-foreground hover:text-foreground hover:bg-accent/10">
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button onClick={() => remove(m.id)} className="w-6 h-6 flex items-center justify-center rounded text-muted-foreground hover:text-destructive hover:bg-destructive/10">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                  {editing ? (
                    <textarea
                      autoFocus
                      value={editValue}
                      onChange={(e) => setEditValue(e.target.value)}
                      rows={3}
                      className="w-full bg-input/70 border border-white/30 rounded px-2 py-1.5 text-xs focus:outline-none focus:border-white"
                    />
                  ) : (
                    <p className="text-xs text-foreground/85 whitespace-pre-wrap leading-relaxed">{m.value}</p>
                  )}
                  <p className="mt-1 text-[9px] uppercase tracking-widest text-muted-foreground/70">
                    Atualizado: {new Date(m.updated_at).toLocaleString("pt-BR")}
                  </p>
                </li>
              );
            })}
          </ul>
        </div>
      </SheetContent>
    </Sheet>
  );
};
