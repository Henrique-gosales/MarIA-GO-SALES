import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger,
} from "@/components/ui/sheet";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  FolderKanban, FileText, Trash2, Copy as CopyIcon, Download, ArrowLeft,
  Eye, Pencil, Plus, ClipboardList, Mail, Share2,
} from "lucide-react";
import { workspace, type Deliverable, type DeliverableType, DELIVERABLE_LABELS } from "@/lib/workspace";
import { generatePDF } from "@/lib/pdf";
import { MarkdownMessage } from "./MarkdownMessage";

type Props = {
  userId: string;
  conversationId: string | null;
  refreshKey: number;
  authorName?: string;
  trigger: React.ReactNode;
  onRegenerate?: (d: Deliverable) => void; // envia prompt de regeneração para o chat
};

export const Workspace = ({ userId, conversationId, refreshKey, authorName, trigger, onRegenerate }: Props) => {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Deliverable[]>([]);
  const [scope, setScope] = useState<"conv" | "all">("conv");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState("");
  const [draftContent, setDraftContent] = useState("");
  const [draftType, setDraftType] = useState<DeliverableType>("livre");
  const [confirmDelId, setConfirmDelId] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const load = () => {
    if (!userId) return;
    setItems(workspace.list(userId, scope === "conv" ? conversationId : undefined));
  };

  useEffect(() => { if (open) load(); }, [open, scope, conversationId, refreshKey]);

  const selected = useMemo(() => items.find((d) => d.id === selectedId) || null, [items, selectedId]);

  const startEdit = (d: Deliverable) => {
    setSelectedId(d.id);
    setDraftTitle(d.title);
    setDraftContent(d.content);
    setDraftType(d.type);
    setEditing(true);
  };

  const openViewer = (d: Deliverable) => {
    setSelectedId(d.id);
    setDraftTitle(d.title);
    setDraftContent(d.content);
    setDraftType(d.type);
    setEditing(false);
  };

  const back = () => { setSelectedId(null); setEditing(false); };

  const save = () => {
    if (!selected) return;
    workspace.update(userId, selected.id, {
      title: draftTitle.trim() || DELIVERABLE_LABELS[draftType],
      content: draftContent,
      type: draftType,
    });
    toast.success("Entregável atualizado");
    load();
    setEditing(false);
  };

  const duplicate = (id: string) => {
    const c = workspace.duplicate(userId, id);
    if (c) { toast.success("Duplicado"); load(); }
  };

  const remove = (id: string) => {
    workspace.remove(userId, id);
    toast.success("Removido");
    if (selectedId === id) back();
    load();
    setConfirmDelId(null);
  };

  const createBlank = () => {
    const d = workspace.create(userId, {
      conversationId,
      type: "livre",
      title: "Novo entregável",
      content: "# Novo entregável\n\nEscreva aqui em markdown…",
    });
    load();
    startEdit(d);
  };

  const exportPDF = async () => {
    if (!selected) return;
    setExporting(true);
    try {
      await generatePDF({
        title: draftTitle || selected.title,
        subtitle: DELIVERABLE_LABELS[draftType],
        contentMarkdown: draftContent || selected.content,
        author: authorName,
      });
      toast.success("PDF gerado");
    } catch (e) {
      console.error(e);
      toast.error("Falha ao gerar PDF");
    } finally {
      setExporting(false);
    }
  };

  const copyMarkdown = async () => {
    const md = draftContent || selected?.content || "";
    try {
      await navigator.clipboard.writeText(md);
      toast.success("Markdown copiado");
    } catch {
      toast.error("Não foi possível copiar");
    }
  };

  const shareEmail = () => {
    if (!selected) return;
    const subject = encodeURIComponent(`[MarIA · Go Sales] ${draftTitle || selected.title}`);
    const bodyRaw = `${draftTitle || selected.title}\n${DELIVERABLE_LABELS[draftType]}\n\n${draftContent || selected.content}\n\n—\nGerado pela MarIA · Go Sales`;
    // mailto tem limite ~2000 chars em muitos clientes; truncamos com aviso.
    const MAX = 1800;
    const body = bodyRaw.length > MAX
      ? bodyRaw.slice(0, MAX) + "\n\n[...continua — abra o Workspace para o conteúdo completo]"
      : bodyRaw;
    window.location.href = `mailto:?subject=${subject}&body=${encodeURIComponent(body)}`;
  };

  const shareNative = async () => {
    if (!selected) return;
    const text = `${draftTitle || selected.title}\n\n${draftContent || selected.content}`;
    if (navigator.share) {
      try { await navigator.share({ title: draftTitle || selected.title, text }); return; }
      catch { /* usuário cancelou */ }
    }
    await copyMarkdown();
  };

  return (
    <>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetTrigger asChild>{trigger}</SheetTrigger>
        <SheetContent side="right" className="w-full sm:max-w-2xl bg-background border-white/20 overflow-y-auto">
          <SheetHeader>
            <SheetTitle className="flex items-center gap-2 font-display tracking-[0.2em] text-sm">
              <FolderKanban className="w-4 h-4 text-primary" />
              WORKSPACE
              <span className="ml-auto text-[10px] text-muted-foreground normal-case tracking-normal">
                {items.length} {items.length === 1 ? "item" : "itens"}
              </span>
            </SheetTitle>
          </SheetHeader>

          {!selected && (
            <div className="mt-4 space-y-3">
              <div className="flex items-center gap-2">
                <div className="flex rounded-lg border border-white/20 overflow-hidden text-[10px] tracking-[0.2em] uppercase">
                  <button
                    className={`px-3 py-1.5 transition ${scope === "conv" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
                    onClick={() => setScope("conv")}
                  >Desta conversa</button>
                  <button
                    className={`px-3 py-1.5 transition ${scope === "all" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
                    onClick={() => setScope("all")}
                  >Todos</button>
                </div>
                <button
                  onClick={createBlank}
                  className="ml-auto flex items-center gap-1 px-3 py-1.5 rounded-lg border border-white/30 text-xs hover:bg-primary/10 hover:border-white/70 transition"
                >
                  <Plus className="w-3.5 h-3.5" /> Novo
                </button>
              </div>

              {items.length === 0 && (
                <div className="mt-8 flex flex-col items-center gap-3 text-center px-6">
                  <div className="w-14 h-14 rounded-2xl border border-white/20 bg-primary/5 flex items-center justify-center">
                    <ClipboardList className="w-6 h-6 text-primary/70" />
                  </div>
                  <p className="text-sm text-foreground/80">Nenhum entregável ainda</p>
                  <p className="text-xs text-muted-foreground max-w-xs leading-relaxed">
                    Salve respostas da MarIA ou crie planos, playbooks, checklists e diagramas a partir da conversa.
                  </p>
                </div>
              )}

              <ul className="space-y-2">
                {items.map((d) => (
                  <li key={d.id} className="rounded-xl border border-white/15 bg-white/[0.03] hover:border-white/40 transition">
                    <button
                      onClick={() => openViewer(d)}
                      className="w-full text-left p-3 flex items-start gap-3"
                    >
                      <div className="w-9 h-9 rounded-lg bg-primary/10 border border-white/20 flex items-center justify-center shrink-0">
                        <FileText className="w-4 h-4 text-primary" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-medium text-foreground truncate">{d.title}</p>
                          <span className="text-[9px] uppercase tracking-[0.2em] text-muted-foreground shrink-0">
                            {DELIVERABLE_LABELS[d.type]}
                          </span>
                        </div>
                        <p className="text-[10px] text-muted-foreground mt-0.5">
                          v{d.version} · {new Date(d.updatedAt).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}
                        </p>
                      </div>
                    </button>
                    <div className="flex items-center gap-1 px-2 pb-2">
                      <button onClick={() => duplicate(d.id)} title="Duplicar" className="p-1.5 rounded hover:bg-white/10 text-muted-foreground hover:text-foreground transition"><CopyIcon className="w-3.5 h-3.5" /></button>
                      <button onClick={() => setConfirmDelId(d.id)} title="Excluir" className="p-1.5 rounded hover:bg-destructive/20 text-muted-foreground hover:text-destructive transition"><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {selected && (
            <div className="mt-4 flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <button onClick={back} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition">
                  <ArrowLeft className="w-3.5 h-3.5" /> Voltar
                </button>
                <div className="ml-auto flex items-center gap-1">
                  {!editing ? (
                    <button onClick={() => setEditing(true)} className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-white/30 text-xs hover:bg-white/5 transition">
                      <Pencil className="w-3.5 h-3.5" /> Editar
                    </button>
                  ) : (
                    <button onClick={save} className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs hover:bg-primary-glow transition">
                      Salvar
                    </button>
                  )}
                  {onRegenerate && (
                    <button
                      onClick={() => { onRegenerate(selected); setOpen(false); }}
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-white/30 text-xs hover:bg-white/5 transition"
                      title="Pedir para a MarIA regenerar"
                    >
                      Regenerar
                    </button>
                  )}
                  <button
                    onClick={copyMarkdown}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-white/30 text-xs hover:bg-white/5 transition"
                    title="Copiar markdown"
                  >
                    <CopyIcon className="w-3.5 h-3.5" /> Copiar
                  </button>
                  <button
                    onClick={shareEmail}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-white/30 text-xs hover:bg-white/5 transition"
                    title="Enviar por e-mail"
                  >
                    <Mail className="w-3.5 h-3.5" /> E-mail
                  </button>
                  <button
                    onClick={shareNative}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-white/30 text-xs hover:bg-white/5 transition"
                    title="Compartilhar"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={exportPDF}
                    disabled={exporting}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-white/30 text-xs hover:bg-white/5 transition disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5" /> {exporting ? "Gerando…" : "PDF"}
                  </button>
                </div>
              </div>

              {editing ? (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-[1fr_180px] gap-2">
                    <input
                      value={draftTitle}
                      onChange={(e) => setDraftTitle(e.target.value)}
                      className="w-full bg-input/70 border border-white/30 focus:border-white/70 rounded-lg px-3 py-2 text-sm focus:outline-none"
                      placeholder="Título do entregável"
                    />
                    <Select value={draftType} onValueChange={(v) => setDraftType(v as DeliverableType)}>
                      <SelectTrigger className="bg-input/70 border-white/30"><SelectValue /></SelectTrigger>
                      <SelectContent className="bg-background border-white/30 z-50">
                        {Object.entries(DELIVERABLE_LABELS).map(([k, v]) => (
                          <SelectItem key={k} value={k}>{v}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <textarea
                    value={draftContent}
                    onChange={(e) => setDraftContent(e.target.value)}
                    rows={20}
                    className="w-full bg-input/70 border border-white/30 focus:border-white/70 rounded-lg px-3 py-2 text-sm font-mono focus:outline-none resize-vertical"
                    placeholder="Conteúdo em markdown…"
                  />
                  <p className="text-[10px] text-muted-foreground flex items-center gap-1">
                    <Eye className="w-3 h-3" /> Suporta markdown (títulos, listas, tabelas, mermaid).
                  </p>
                </>
              ) : (
                <div className="rounded-xl border border-white/15 bg-white/[0.02] p-4">
                  <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground mb-1">
                    {DELIVERABLE_LABELS[draftType]}
                  </p>
                  <h3 className="font-display text-lg text-foreground mb-3">{draftTitle}</h3>
                  <MarkdownMessage content={draftContent} />
                </div>
              )}
            </div>
          )}
        </SheetContent>
      </Sheet>

      <AlertDialog open={!!confirmDelId} onOpenChange={(o) => !o && setConfirmDelId(null)}>
        <AlertDialogContent className="bg-background border-white/30">
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir entregável?</AlertDialogTitle>
            <AlertDialogDescription>Esta ação não pode ser desfeita.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => confirmDelId && remove(confirmDelId)} className="bg-destructive hover:bg-destructive/90">
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};
