import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Plus, Trash2, Save, Shield, Loader2, UserCheck, UserX, Clock, Ban, Unlock, History, Upload, FileText, Image as ImageIcon, Sparkles, Tag, X, Search, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useIsAdmin } from "@/hooks/useIsAdmin";
import { MariaAvatar } from "@/components/MariaAvatar";

type KB = {
  id: string;
  title: string;
  content: string;
  category: string | null;
  active: boolean;
  priority: number;
  tags: string[] | null;
  version: number;
};

type KBVersion = {
  id: string;
  kb_id: string;
  version: number;
  title: string;
  content: string;
  category: string | null;
  tags: string[] | null;
  changed_at: string;
};

type Profile = {
  full_name: string | null;
  company: string | null;
  role_title: string | null;
  segment: string | null;
};

type AdminUser = {
  user_id: string;
  full_name: string | null;
  company: string | null;
  role_title: string | null;
  phone: string | null;
  created_at: string;
  approved: boolean;
  blocked: boolean;
  blocked_reason: string | null;
  last_seen_at: string | null;
};

type AuditEntry = {
  id: string;
  target_user_id: string;
  actor_id: string | null;
  action: "approved" | "rejected" | "blocked" | "unblocked";
  reason: string | null;
  target_name: string | null;
  target_company: string | null;
  created_at: string;
};

const ONLINE_WINDOW_MS = 90_000;

export default function Settings() {
  const { user } = useAuth();
  const { isAdmin, loading: roleLoading } = useIsAdmin();
  const [profile, setProfile] = useState<Profile>({ full_name: "", company: "", role_title: "", segment: "" });
  const [items, setItems] = useState<KB[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState({ title: "", content: "", category: "Geral", priority: 0, tags: "" });
  const [saving, setSaving] = useState(false);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [actorNames, setActorNames] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState<"pending" | "approved" | "blocked" | "all">("pending");
  const [, setTick] = useState(0);
  const [ingesting, setIngesting] = useState(false);
  const [ingestHint, setIngestHint] = useState("");
  const [ingestProgress, setIngestProgress] = useState<{ current: number; total: number; name: string } | null>(null);
  const [kbQuery, setKbQuery] = useState("");
  const [kbCategoryFilter, setKbCategoryFilter] = useState<string>("all");
  const [editingTagsId, setEditingTagsId] = useState<string | null>(null);
  const [tagsDraft, setTagsDraft] = useState("");
  const [versionsFor, setVersionsFor] = useState<KB | null>(null);
  const [versions, setVersions] = useState<KBVersion[]>([]);
  const [loadingVersions, setLoadingVersions] = useState(false);

  const isOnline = (ts: string | null) => !!ts && Date.now() - new Date(ts).getTime() < ONLINE_WINDOW_MS;

  const loadAdminData = async () => {
    const { data: u } = await supabase
      .from("profiles")
      .select("user_id,full_name,company,role_title,phone,created_at,approved,blocked,blocked_reason,last_seen_at")
      .order("created_at", { ascending: false });
    setUsers((u ?? []) as AdminUser[]);

    const { data: a } = await supabase
      .from("approval_audit")
      .select("id,target_user_id,actor_id,action,reason,target_name,target_company,created_at")
      .order("created_at", { ascending: false })
      .limit(50);
    const audits = (a ?? []) as AuditEntry[];
    setAudit(audits);

    const actorIds = Array.from(new Set(audits.map((e) => e.actor_id).filter(Boolean) as string[]));
    if (actorIds.length) {
      const { data: actors } = await supabase
        .from("profiles")
        .select("user_id,full_name")
        .in("user_id", actorIds);
      const map: Record<string, string> = {};
      (actors ?? []).forEach((p: any) => { map[p.user_id] = p.full_name || "Admin"; });
      setActorNames(map);
    }
  };

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data: p } = await supabase
        .from("profiles")
        .select("full_name,company,role_title,segment")
        .eq("user_id", user.id)
        .maybeSingle();
      if (p) setProfile(p);

      await loadKB();
      setLoading(false);
    })();
  }, [user]);

  const loadKB = async () => {
    const { data: kb } = await supabase
      .from("knowledge_base")
      .select("id,title,content,category,active,priority,tags,version")
      .order("priority", { ascending: false })
      .order("created_at", { ascending: false });
    if (kb) setItems(kb as KB[]);
  };



  useEffect(() => {
    if (!isAdmin) return;
    loadAdminData();
    const t = setInterval(() => setTick((x) => x + 1), 20000);
    return () => clearInterval(t);
  }, [isAdmin]);

  const logAudit = async (target: AdminUser, action: AuditEntry["action"], reason?: string | null) => {
    await supabase.from("approval_audit").insert({
      target_user_id: target.user_id,
      actor_id: user!.id,
      action,
      reason: reason || null,
      target_name: target.full_name,
      target_company: target.company,
    });
  };

  const approveUser = async (u: AdminUser) => {
    const { error } = await supabase
      .from("profiles")
      .update({ approved: true, approved_at: new Date().toISOString(), approved_by: user!.id, blocked: false })
      .eq("user_id", u.user_id);
    if (error) { toast.error("Erro ao aprovar."); return; }
    await logAudit(u, "approved");
    toast.success("Usuário aprovado.");
    loadAdminData();
  };

  const rejectUser = async (u: AdminUser) => {
    const reason = prompt("Motivo da rejeição (opcional):");
    if (reason === null) return;
    if (!confirm(`Rejeitar e remover o cadastro de ${u.full_name || "este usuário"}?`)) return;
    await logAudit(u, "rejected", reason);
    const { error } = await supabase.from("profiles").delete().eq("user_id", u.user_id);
    if (error) { toast.error("Erro ao rejeitar."); return; }
    toast.success("Cadastro removido.");
    loadAdminData();
  };

  const blockUser = async (u: AdminUser) => {
    const reason = prompt("Motivo do bloqueio:");
    if (reason === null) return;
    if (!reason.trim()) { toast.error("Informe um motivo."); return; }
    const { error } = await supabase
      .from("profiles")
      .update({ blocked: true, blocked_at: new Date().toISOString(), blocked_reason: reason })
      .eq("user_id", u.user_id);
    if (error) { toast.error("Erro ao bloquear."); return; }
    await logAudit(u, "blocked", reason);
    toast.success("Acesso bloqueado.");
    loadAdminData();
  };

  const unblockUser = async (u: AdminUser) => {
    const { error } = await supabase
      .from("profiles")
      .update({ blocked: false, blocked_at: null, blocked_reason: null })
      .eq("user_id", u.user_id);
    if (error) { toast.error("Erro ao desbloquear."); return; }
    await logAudit(u, "unblocked");
    toast.success("Acesso restaurado.");
    loadAdminData();
  };

  const filteredUsers = users.filter((u) => {
    if (filter === "pending") return !u.approved && !u.blocked;
    if (filter === "approved") return u.approved && !u.blocked;
    if (filter === "blocked") return u.blocked;
    return true;
  });

  const onlineCount = users.filter((u) => isOnline(u.last_seen_at) && u.approved && !u.blocked).length;

  const actionLabel = (a: AuditEntry["action"]) =>
    a === "approved" ? "Aprovado" : a === "rejected" ? "Rejeitado" : a === "blocked" ? "Bloqueado" : "Desbloqueado";
  const actionStyle = (a: AuditEntry["action"]) =>
    a === "approved" ? "text-foreground border-white/40 bg-accent/10"
    : a === "unblocked" ? "text-primary border-white/40 bg-primary/10"
    : "text-destructive border-destructive/40 bg-destructive/10";


  const saveProfile = async () => {
    if (!user) return;
    setSaving(true);
    const { error } = await supabase
      .from("profiles")
      .update({ ...profile, updated_at: new Date().toISOString() })
      .eq("user_id", user.id);
    setSaving(false);
    if (error) toast.error("Erro ao salvar perfil.");
    else toast.success("Perfil atualizado.");
  };

  const addKB = async () => {
    if (!draft.title.trim() || !draft.content.trim()) { toast.error("Preencha título e conteúdo."); return; }
    const tagsArr = draft.tags.split(",").map(t => t.trim()).filter(Boolean);
    const { data, error } = await supabase
      .from("knowledge_base")
      .insert({
        title: draft.title,
        content: draft.content,
        category: draft.category,
        priority: draft.priority,
        tags: tagsArr,
        source: "manual",
      })
      .select("id,title,content,category,active,priority,tags,version")
      .single();
    if (error) { toast.error("Erro ao adicionar."); return; }
    setItems([data as KB, ...items]);
    setDraft({ title: "", content: "", category: "Geral", priority: 0, tags: "" });
    toast.success("Conhecimento adicionado.");
  };

  const saveTags = async (id: string) => {
    const tagsArr = tagsDraft.split(",").map(t => t.trim()).filter(Boolean);
    const { error } = await supabase.from("knowledge_base").update({ tags: tagsArr }).eq("id", id);
    if (error) { toast.error("Erro ao salvar tags."); return; }
    setItems(items.map(i => i.id === id ? { ...i, tags: tagsArr } : i));
    setEditingTagsId(null);
    toast.success("Tags atualizadas.");
  };

  const openVersions = async (kb: KB) => {
    setVersionsFor(kb);
    setLoadingVersions(true);
    const { data, error } = await supabase
      .from("knowledge_versions")
      .select("id,kb_id,version,title,content,category,tags,changed_at")
      .eq("kb_id", kb.id)
      .order("version", { ascending: false });
    setLoadingVersions(false);
    if (error) { toast.error("Erro ao carregar histórico."); return; }
    setVersions((data || []) as KBVersion[]);
  };

  const restoreVersion = async (v: KBVersion) => {
    if (!versionsFor) return;
    const { error } = await supabase.from("knowledge_base").update({
      title: v.title, content: v.content, category: v.category, tags: v.tags,
    }).eq("id", versionsFor.id);
    if (error) { toast.error("Erro ao restaurar."); return; }
    toast.success(`Versão v${v.version} restaurada.`);
    setVersionsFor(null);
    loadKB();
  };

  const updateKB = async (id: string, patch: Partial<KB>) => {
    const { error } = await supabase.from("knowledge_base").update(patch).eq("id", id);
    if (error) { toast.error("Erro ao atualizar."); return; }
    setItems(items.map(i => i.id === id ? { ...i, ...patch } : i));
  };

  const deleteKB = async (id: string) => {
    if (!confirm("Remover este conhecimento?")) return;
    const { error } = await supabase.from("knowledge_base").delete().eq("id", id);
    if (error) { toast.error("Erro ao remover."); return; }
    setItems(items.filter(i => i.id !== id));
    toast.success("Removido.");
  };

  const fileToBase64 = (file: File): Promise<string> => new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => {
      const s = r.result as string;
      resolve(s.split(",")[1] || "");
    };
    r.onerror = reject;
    r.readAsDataURL(file);
  });

  const ingestFiles = async (files: FileList | File[]) => {
    const list = Array.from(files);
    if (!list.length) return;
    setIngesting(true);
    let okCount = 0;
    const newItems: KB[] = [];
    for (let i = 0; i < list.length; i++) {
      const f = list[i];
      setIngestProgress({ current: i + 1, total: list.length, name: f.name });
      try {
        if (f.size > 15 * 1024 * 1024) { toast.error(`${f.name}: maior que 15MB.`); continue; }
        const isImage = f.type.startsWith("image/");
        const isText = f.type.startsWith("text/") || /\.(txt|md|csv|json|html?)$/i.test(f.name);
        const isPdf = f.type === "application/pdf" || /\.pdf$/i.test(f.name);
        const isDocx = f.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" || /\.docx$/i.test(f.name);
        const payload: any = { filename: f.name, mimeType: f.type, hint: ingestHint || undefined };
        if (isImage || isPdf || isDocx) {
          payload.dataBase64 = await fileToBase64(f);
        } else if (isText) {
          payload.textContent = await f.text();
        } else {
          toast.error(`${f.name}: formato não suportado. Use JPG, PNG, WEBP, PDF, DOCX, TXT, MD ou CSV.`);
          continue;
        }

        const { data, error } = await supabase.functions.invoke("kb-ingest", { body: payload });
        if (error) {
          toast.error(`${f.name}: ${(error as any)?.message || "falha"}`);
        } else if (data?.ok && data.item) {
          okCount++;
          newItems.push(data.item as KB);
        } else if (data?.error) {
          toast.error(`${f.name}: ${data.error}`);
        }
      } catch (e: any) {
        toast.error(`${f.name}: ${e?.message || "erro"}`);
      }
    }
    setIngestProgress(null);
    setIngesting(false);
    if (newItems.length) setItems((prev) => [...newItems, ...prev]);
    if (okCount) toast.success(`${okCount} arquivo(s) incorporado(s) à MarIA.`);
    setIngestHint("");
  };


  return (
    <main className="relative min-h-screen w-full overflow-hidden bg-background">
      <div className="absolute inset-0 grid-bg opacity-20 pointer-events-none" />

      <header className="relative z-10 flex items-center justify-between px-6 py-4 border-b border-white/15 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <Link to="/" className="w-9 h-9 flex items-center justify-center rounded-lg border border-white/30 hover:border-white transition">
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div className="flex items-center gap-3">
            <MariaAvatar state="idle" size="sm" />
            <div>
              <p className="font-display text-sm tracking-[0.2em] gold-gradient-text">CONFIGURAÇÕES</p>
              <p className="text-[9px] tracking-[0.3em] uppercase text-muted-foreground">Perfil & Base de conhecimento</p>
            </div>
          </div>
        </div>
        {isAdmin && (
          <span className="flex items-center gap-1.5 text-[10px] uppercase tracking-widest text-foreground border border-white/40 px-2.5 py-1 rounded-full">
            <Shield className="w-3 h-3" /> Admin
          </span>
        )}
      </header>

      <div className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-10">
        {/* Admin console */}
        {isAdmin && (
          <section className="panel-glow rounded-2xl border border-white/30 p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-sm tracking-[0.25em] uppercase text-foreground flex items-center gap-2">
                <Shield className="w-4 h-4" /> Console de usuários
              </h2>
              <div className="flex items-center gap-3 text-[10px] uppercase tracking-widest">
                <span className="flex items-center gap-1.5 text-emerald-400">
                  <span className="relative flex w-2 h-2">
                    <span className="absolute inset-0 rounded-full bg-emerald-400 animate-ping opacity-60" />
                    <span className="relative rounded-full w-2 h-2 bg-emerald-400" />
                  </span>
                  {onlineCount} online
                </span>
                <span className="text-muted-foreground">{users.length} total</span>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {([
                ["pending", "Pendentes", users.filter(u => !u.approved && !u.blocked).length],
                ["approved", "Aprovados", users.filter(u => u.approved && !u.blocked).length],
                ["blocked", "Bloqueados", users.filter(u => u.blocked).length],
                ["all", "Todos", users.length],
              ] as const).map(([key, label, count]) => (
                <button key={key} onClick={() => setFilter(key as any)}
                  className={`text-[10px] font-display tracking-widest uppercase px-3 py-1.5 rounded-full border transition ${
                    filter === key
                      ? "bg-accent text-accent-foreground border-white"
                      : "border-border text-muted-foreground hover:border-white/50 hover:text-foreground"
                  }`}>
                  {label} <span className="opacity-70">({count})</span>
                </button>
              ))}
            </div>

            {filteredUsers.length === 0 ? (
              <p className="text-xs text-muted-foreground py-3">Nenhum usuário neste filtro.</p>
            ) : (
              <ul className="space-y-2">
                {filteredUsers.map((u) => {
                  const online = isOnline(u.last_seen_at);
                  const status = u.blocked ? "blocked" : u.approved ? "approved" : "pending";
                  return (
                    <li key={u.user_id} className="rounded-xl border border-border bg-secondary/40 p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-display text-sm text-primary truncate">{u.full_name || "Sem nome"}</span>
                          {status === "approved" && (
                            <span className="text-[9px] uppercase tracking-widest px-1.5 py-0.5 rounded bg-accent/20 text-foreground border border-white/30">Aprovado</span>
                          )}
                          {status === "pending" && (
                            <span className="text-[9px] uppercase tracking-widest px-1.5 py-0.5 rounded bg-yellow-500/15 text-yellow-400 border border-yellow-500/30">Pendente</span>
                          )}
                          {status === "blocked" && (
                            <span className="text-[9px] uppercase tracking-widest px-1.5 py-0.5 rounded bg-destructive/15 text-destructive border border-destructive/30">Bloqueado</span>
                          )}
                          {u.approved && !u.blocked && (
                            <span className={`flex items-center gap-1 text-[9px] uppercase tracking-widest ${online ? "text-emerald-400" : "text-muted-foreground"}`}>
                              <span className={`w-1.5 h-1.5 rounded-full ${online ? "bg-emerald-400" : "bg-muted-foreground/50"}`} />
                              {online ? "online" : "offline"}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-muted-foreground truncate">
                          {[u.role_title, u.company].filter(Boolean).join(" · ") || "—"}
                        </p>
                        {u.phone && <p className="text-[11px] text-muted-foreground">📱 {u.phone}</p>}
                        {u.blocked && u.blocked_reason && (
                          <p className="text-[11px] text-destructive/80 mt-1 italic">Motivo: {u.blocked_reason}</p>
                        )}
                        <p className="text-[10px] uppercase tracking-widest text-muted-foreground/70 mt-1">
                          Cadastro: {new Date(u.created_at).toLocaleString("pt-BR")}
                          {u.last_seen_at && ` · Visto: ${new Date(u.last_seen_at).toLocaleString("pt-BR")}`}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {!u.approved && !u.blocked && (
                          <>
                            <button onClick={() => approveUser(u)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-accent text-accent-foreground text-[11px] font-display tracking-widest uppercase hover:opacity-90 transition">
                              <UserCheck className="w-3.5 h-3.5" /> Aprovar
                            </button>
                            <button onClick={() => rejectUser(u)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-destructive/40 text-destructive text-[11px] font-display tracking-widest uppercase hover:bg-destructive/10 transition">
                              <UserX className="w-3.5 h-3.5" /> Rejeitar
                            </button>
                          </>
                        )}
                        {u.approved && !u.blocked && u.user_id !== user!.id && (
                          <button onClick={() => blockUser(u)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-destructive/40 text-destructive text-[11px] font-display tracking-widest uppercase hover:bg-destructive/10 transition">
                            <Ban className="w-3.5 h-3.5" /> Bloquear
                          </button>
                        )}
                        {u.blocked && (
                          <button onClick={() => unblockUser(u)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-primary-foreground text-[11px] font-display tracking-widest uppercase hover:opacity-90 transition">
                            <Unlock className="w-3.5 h-3.5" /> Desbloquear
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}

        {/* Audit log */}
        {isAdmin && (
          <section className="panel-glow rounded-2xl border border-white/20 p-6">
            <h2 className="font-display text-sm tracking-[0.25em] uppercase text-primary flex items-center gap-2 mb-1">
              <History className="w-4 h-4" /> Histórico de auditoria
            </h2>
            <p className="text-xs text-muted-foreground mb-4">Últimas 50 ações de aprovação, rejeição e bloqueio.</p>
            {audit.length === 0 ? (
              <p className="text-xs text-muted-foreground py-3">Nenhum registro ainda.</p>
            ) : (
              <ul className="space-y-1.5">
                {audit.map((e) => (
                  <li key={e.id} className="rounded-lg border border-border bg-secondary/30 p-3 text-xs">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className={`text-[9px] uppercase tracking-widest px-1.5 py-0.5 rounded border ${actionStyle(e.action)}`}>
                        {actionLabel(e.action)}
                      </span>
                      <span className="text-[10px] text-muted-foreground">
                        {new Date(e.created_at).toLocaleString("pt-BR")}
                      </span>
                    </div>
                    <p className="mt-1.5 text-foreground">
                      <span className="font-display text-primary">{e.target_name || "—"}</span>
                      {e.target_company && <span className="text-muted-foreground"> · {e.target_company}</span>}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      por {e.actor_id ? (actorNames[e.actor_id] || "Admin") : "Sistema"}
                      {e.reason && <> · <span className="italic">{e.reason}</span></>}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {/* Profile */}
        <section className="panel-glow rounded-2xl border border-white/20 p-6">
          <h2 className="font-display text-sm tracking-[0.25em] uppercase text-primary mb-4">Seu perfil</h2>
          <div className="grid sm:grid-cols-2 gap-3">
            <Input label="Nome" value={profile.full_name ?? ""} onChange={(v) => setProfile({ ...profile, full_name: v })} />
            <Input label="Empresa" value={profile.company ?? ""} onChange={(v) => setProfile({ ...profile, company: v })} />
            <Input label="Cargo" value={profile.role_title ?? ""} onChange={(v) => setProfile({ ...profile, role_title: v })} />
            <Input label="Segmento" value={profile.segment ?? ""} onChange={(v) => setProfile({ ...profile, segment: v })} />
          </div>
          <button onClick={saveProfile} disabled={saving}
            className="mt-4 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-xs font-display tracking-widest uppercase hover:bg-primary-glow disabled:opacity-50 transition flex items-center gap-2">
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />} Salvar
          </button>
        </section>

        {/* KB Admin */}
        <section className="panel-glow rounded-2xl border border-white/25 p-6">
          <div className="flex items-center justify-between mb-1">
            <h2 className="font-display text-sm tracking-[0.25em] uppercase text-foreground">Base de conhecimento da MarIA</h2>
          </div>
          <p className="text-xs text-muted-foreground mb-5">
            Estes conteúdos são compartilhados com todos os usuários e influenciam todas as respostas da MarIA.
            {!isAdmin && " Apenas administradores podem editar."}
          </p>

          {isAdmin && (
            <div className="border border-white/30 rounded-xl p-4 mb-6 bg-accent/5 space-y-3">
              <div className="grid sm:grid-cols-3 gap-3">
                <Input label="Título" value={draft.title} onChange={(v: string) => setDraft({ ...draft, title: v })} placeholder="Ex.: Cadência ideal de follow-up" />
                <Input label="Categoria" value={draft.category} onChange={(v: string) => setDraft({ ...draft, category: v })} />
                <Input label="Prioridade" value={String(draft.priority)} onChange={(v: string) => setDraft({ ...draft, priority: Number(v) || 0 })} type="number" />
              </div>
              <Input label="Tags (separadas por vírgula)" value={draft.tags} onChange={(v: string) => setDraft({ ...draft, tags: v })} placeholder="Ex.: rpp, follow-up, objeção" />
              <Textarea label="Conteúdo" value={draft.content} onChange={(v: string) => setDraft({ ...draft, content: v })}
                placeholder="Texto que será injetado no cérebro da MarIA..." />
              <button onClick={addKB}
                className="px-4 py-2 rounded-lg bg-accent text-accent-foreground text-xs font-display tracking-widest uppercase hover:opacity-90 transition flex items-center gap-2">
                <Plus className="w-3.5 h-3.5" /> Adicionar
              </button>
            </div>
          )}

          {isAdmin && (
            <div className="border border-white/30 rounded-xl p-4 mb-6 bg-primary/5 space-y-3">
              <div className="flex items-start gap-2">
                <Sparkles className="w-4 h-4 text-primary mt-0.5 shrink-0" />
                <div>
                  <p className="font-display text-xs tracking-widest uppercase text-primary">Ensinar a MarIA com arquivos</p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Carregue documentos, fotos ou prints. A IA lê, extrai o conhecimento comercial relevante e incorpora à base. Aceita PDF, DOCX, JPG, PNG, WEBP, TXT, MD, CSV. Até 15MB por arquivo.
                  </p>
                </div>
              </div>

              <Input label="Contexto opcional" value={ingestHint} onChange={setIngestHint}
                placeholder="Ex.: Política de descontos atualizada, Print do funil do João..." />

              <label
                onDragOver={(e) => { e.preventDefault(); }}
                onDrop={(e) => { e.preventDefault(); if (!ingesting && e.dataTransfer.files.length) ingestFiles(e.dataTransfer.files); }}
                className={`flex flex-col items-center justify-center gap-2 border-2 border-dashed rounded-xl p-6 cursor-pointer transition ${
                  ingesting ? "border-white/30 bg-primary/5 cursor-wait" : "border-border hover:border-white/60 hover:bg-primary/5"
                }`}
              >
                <input
                  type="file"
                  multiple
                  accept="image/*,application/pdf,.pdf,.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain,text/markdown,text/csv,.txt,.md,.csv,.json"
                  className="hidden"
                  disabled={ingesting}
                  onChange={(e) => { if (e.target.files) { ingestFiles(e.target.files); e.target.value = ""; } }}
                />
                {ingesting ? (
                  <>
                    <Loader2 className="w-6 h-6 text-primary animate-spin" />
                    <p className="text-xs text-primary font-display tracking-widest uppercase">Lendo e extraindo...</p>
                    {ingestProgress && (
                      <p className="text-[11px] text-muted-foreground truncate max-w-full">
                        {ingestProgress.current}/{ingestProgress.total} · {ingestProgress.name}
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    <div className="flex items-center gap-3 text-primary">
                      <Upload className="w-5 h-5" />
                      <ImageIcon className="w-5 h-5" />
                      <FileText className="w-5 h-5" />
                    </div>
                    <p className="text-xs font-display tracking-widest uppercase text-primary">Clique ou arraste arquivos</p>
                    <p className="text-[10px] text-muted-foreground">Imagens, prints, textos — múltiplos arquivos</p>
                  </>
                )}
              </label>
            </div>
          )}

          {loading || roleLoading ? (
            <div className="text-center py-8 text-muted-foreground text-xs">Carregando...</div>
          ) : items.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground text-xs">Nenhum conhecimento cadastrado ainda.</div>
          ) : (
            <>
              <div className="flex flex-col sm:flex-row gap-2 mb-3">
                <div className="relative flex-1">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                  <input
                    value={kbQuery}
                    onChange={(e) => setKbQuery(e.target.value)}
                    placeholder="Buscar por título, conteúdo ou tag…"
                    className="w-full pl-8 pr-2 h-9 rounded-lg bg-input/70 border border-white/20 focus:border-white/60 focus:outline-none text-xs placeholder:text-muted-foreground/70"
                  />
                </div>
                <select
                  value={kbCategoryFilter}
                  onChange={(e) => setKbCategoryFilter(e.target.value)}
                  className="h-9 rounded-lg bg-input/70 border border-white/20 focus:border-white/60 focus:outline-none text-xs px-2"
                >
                  <option value="all">Todas as categorias</option>
                  {Array.from(new Set(items.map(i => i.category || "Geral"))).sort().map(c => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <ul className="space-y-2">
                {items
                  .filter(it => kbCategoryFilter === "all" || (it.category || "Geral") === kbCategoryFilter)
                  .filter(it => {
                    const q = kbQuery.trim().toLowerCase();
                    if (!q) return true;
                    return it.title.toLowerCase().includes(q)
                      || it.content.toLowerCase().includes(q)
                      || (it.tags || []).some(t => t.toLowerCase().includes(q));
                  })
                  .map((it) => (
                <li key={it.id} className="rounded-xl border border-border bg-secondary/40 p-4">
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`font-display text-sm ${it.active ? "text-primary" : "text-muted-foreground line-through"}`}>{it.title}</span>
                        {it.category && <span className="text-[9px] uppercase tracking-widest px-1.5 py-0.5 rounded bg-accent/20 text-foreground">{it.category}</span>}
                        <span className="text-[9px] uppercase tracking-widest text-muted-foreground">P{it.priority}</span>
                        <span className="text-[9px] uppercase tracking-widest text-muted-foreground">v{it.version || 1}</span>
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap mt-1.5">
                        {(it.tags || []).map((t) => (
                          <span key={t} className="text-[9px] px-1.5 py-0.5 rounded-full border border-white/20 text-foreground/80 bg-white/5 flex items-center gap-1">
                            <Tag className="w-2.5 h-2.5" />{t}
                          </span>
                        ))}
                        {isAdmin && editingTagsId !== it.id && (
                          <button
                            onClick={() => { setEditingTagsId(it.id); setTagsDraft((it.tags || []).join(", ")); }}
                            className="text-[9px] uppercase tracking-widest px-1.5 py-0.5 rounded border border-white/20 hover:border-white/60 text-muted-foreground hover:text-foreground"
                          >
                            {(it.tags || []).length ? "Editar tags" : "+ tags"}
                          </button>
                        )}
                      </div>
                      {isAdmin && editingTagsId === it.id && (
                        <div className="flex items-center gap-1 mt-2">
                          <input
                            autoFocus
                            value={tagsDraft}
                            onChange={(e) => setTagsDraft(e.target.value)}
                            onKeyDown={(e) => { if (e.key === "Enter") saveTags(it.id); if (e.key === "Escape") setEditingTagsId(null); }}
                            placeholder="tag1, tag2, tag3"
                            className="flex-1 bg-input border border-white/40 rounded px-2 py-1 text-xs focus:outline-none focus:border-white"
                          />
                          <button onClick={() => saveTags(it.id)} className="text-[10px] px-2 py-1 rounded border border-white/40 uppercase tracking-wider hover:border-white">Salvar</button>
                          <button onClick={() => setEditingTagsId(null)} className="w-7 h-7 flex items-center justify-center rounded text-muted-foreground hover:bg-primary/10"><X className="w-3.5 h-3.5" /></button>
                        </div>
                      )}
                    </div>
                    {isAdmin && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button onClick={() => openVersions(it)} title="Histórico de versões"
                          className="w-7 h-7 flex items-center justify-center rounded border border-border hover:border-white text-muted-foreground hover:text-foreground">
                          <History className="w-3.5 h-3.5" />
                        </button>
                        <button onClick={() => updateKB(it.id, { active: !it.active })}
                          className="text-[10px] px-2 py-1 rounded border border-border hover:border-white uppercase tracking-wider">
                          {it.active ? "Desativar" : "Ativar"}
                        </button>
                        <button onClick={() => deleteKB(it.id)}
                          className="w-7 h-7 flex items-center justify-center rounded border border-destructive/40 text-destructive hover:bg-destructive/10">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                  <p className="text-xs text-foreground/80 whitespace-pre-wrap leading-relaxed">{it.content}</p>
                </li>
                ))}
              </ul>
            </>
          )}
        </section>
      </div>

      {versionsFor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80" onClick={() => setVersionsFor(null)}>
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-2xl max-h-[85vh] overflow-hidden flex flex-col rounded-2xl border border-white/30 bg-background">
            <div className="flex items-center justify-between p-4 border-b border-white/15">
              <div className="min-w-0">
                <p className="text-[9px] tracking-[0.3em] uppercase text-muted-foreground">Histórico de versões</p>
                <p className="font-display text-sm truncate">{versionsFor.title}</p>
              </div>
              <button onClick={() => setVersionsFor(null)} className="w-8 h-8 flex items-center justify-center rounded hover:bg-white/10"><X className="w-4 h-4" /></button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {loadingVersions ? (
                <div className="flex items-center justify-center py-10 text-muted-foreground"><Loader2 className="w-4 h-4 animate-spin" /></div>
              ) : versions.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-6">Nenhuma versão anterior. As alterações futuras serão registradas aqui automaticamente.</p>
              ) : versions.map((v) => (
                <div key={v.id} className="rounded-lg border border-white/15 p-3 bg-secondary/40">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] uppercase tracking-widest px-1.5 py-0.5 rounded bg-accent/20 text-foreground">v{v.version}</span>
                      {v.category && <span className="text-[9px] uppercase tracking-widest px-1.5 py-0.5 rounded bg-white/10 text-foreground/80">{v.category}</span>}
                      <span className="text-[10px] text-muted-foreground">{new Date(v.changed_at).toLocaleString("pt-BR")}</span>
                    </div>
                    <button onClick={() => restoreVersion(v)} className="text-[10px] px-2 py-1 rounded border border-white/30 hover:border-white uppercase tracking-wider flex items-center gap-1">
                      <RotateCcw className="w-3 h-3" /> Restaurar
                    </button>
                  </div>
                  <p className="text-xs font-display mb-1">{v.title}</p>
                  {(v.tags || []).length > 0 && (
                    <div className="flex items-center gap-1 flex-wrap mb-1">
                      {(v.tags || []).map(t => <span key={t} className="text-[9px] px-1.5 py-0.5 rounded-full border border-white/15 text-foreground/70">{t}</span>)}
                    </div>
                  )}
                  <p className="text-[11px] text-foreground/75 whitespace-pre-wrap leading-relaxed line-clamp-6">{v.content}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

function Input({ label, value, onChange, type = "text", placeholder }: any) {
  return (
    <div>
      <label className="block text-[10px] font-display tracking-[0.2em] uppercase text-muted-foreground mb-1.5">{label}</label>
      <input type={type} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder}
        className="w-full bg-input/60 border border-border focus:border-white/60 focus:outline-none focus:ring-1 focus:ring-white/30 rounded-lg px-3 py-2 text-sm placeholder:text-muted-foreground transition" />
    </div>
  );
}

function Textarea({ label, value, onChange, placeholder }: any) {
  return (
    <div>
      <label className="block text-[10px] font-display tracking-[0.2em] uppercase text-muted-foreground mb-1.5">{label}</label>
      <textarea value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} rows={5}
        className="w-full bg-input/60 border border-border focus:border-white/60 focus:outline-none focus:ring-1 focus:ring-white/30 rounded-lg px-3 py-2 text-sm placeholder:text-muted-foreground transition resize-y" />
    </div>
  );
}
