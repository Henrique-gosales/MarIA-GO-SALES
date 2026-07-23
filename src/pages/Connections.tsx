import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Loader2, Plug, ShieldCheck, ExternalLink, XCircle, CheckCircle2, Clock, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { MariaAvatar } from "@/components/MariaAvatar";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

type Status = "connected" | "disconnected" | "pending" | "error";

type Row = {
  id: string;
  provider: string;
  status: Status;
  last_sync_at: string | null;
  error_message: string | null;
  scopes: string[] | null;
};

type ConnectorDef = {
  key: string;
  label: string;
  group: "Documentos" | "Agenda e reuniões" | "Tarefas";
  desc: string;
  scopes: string[];
  usageHints: string[];
};

const CONNECTORS: ConnectorDef[] = [
  { key: "google_drive",   label: "Google Drive",  group: "Documentos", desc: "Ler planilhas, docs e PDFs autorizados.",
    scopes: ["Leitura de arquivos autorizados"],
    usageHints: ["“MarIA, analise a planilha de forecast no Drive.”"] },
  { key: "google_docs",    label: "Google Docs",   group: "Documentos", desc: "Ler atas e documentos comerciais.",
    scopes: ["Leitura de documentos"],
    usageHints: ["“Leia a ata da reunião no Docs.”"] },
  { key: "google_sheets",  label: "Google Sheets", group: "Documentos", desc: "Ler planilhas de pipeline, forecast e KPIs.",
    scopes: ["Leitura de planilhas"],
    usageHints: ["“Resuma o funil desta planilha.”"] },
  { key: "onedrive",       label: "OneDrive",      group: "Documentos", desc: "Acessar arquivos comerciais na Microsoft.",
    scopes: ["Leitura de arquivos autorizados"], usageHints: [] },
  { key: "excel",          label: "Microsoft Excel", group: "Documentos", desc: "Ler planilhas Excel autorizadas.",
    scopes: ["Leitura de planilhas"], usageHints: [] },
  { key: "notion",         label: "Notion",        group: "Documentos", desc: "Ler páginas e bases comerciais no Notion.",
    scopes: ["Leitura de páginas autorizadas"], usageHints: [] },

  { key: "google_calendar", label: "Google Calendar", group: "Agenda e reuniões", desc: "Ver agenda comercial da semana.",
    scopes: ["Leitura da agenda"], usageHints: ["“Como está minha agenda comercial da semana?”"] },
  { key: "google_meet",     label: "Google Meet",     group: "Agenda e reuniões", desc: "Resumir reuniões (via transcrição autorizada).",
    scopes: ["Transcrições autorizadas"], usageHints: [] },
  { key: "zoom",            label: "Zoom",            group: "Agenda e reuniões", desc: "Resumir reuniões do time comercial.",
    scopes: ["Transcrições autorizadas"], usageHints: ["“Resuma a última reunião do Zoom.”"] },

  { key: "trello",          label: "Trello", group: "Tarefas", desc: "Criar tarefas a partir de planos gerados pela MarIA.",
    scopes: ["Escrita em quadros autorizados (com confirmação)"],
    usageHints: ["“Transforme este plano em tarefas no Trello.”"] },
];

const STATUS_META: Record<Status, { label: string; icon: any; className: string }> = {
  connected:    { label: "Conectado",            icon: CheckCircle2, className: "text-emerald-400 border-emerald-500/40 bg-emerald-500/10" },
  disconnected: { label: "Desconectado",         icon: XCircle,      className: "text-muted-foreground border-white/20 bg-white/5" },
  pending:      { label: "Aguardando autorização", icon: Clock,      className: "text-yellow-400 border-yellow-500/40 bg-yellow-500/10" },
  error:        { label: "Erro",                 icon: AlertTriangle,className: "text-destructive border-destructive/40 bg-destructive/10" },
};

export default function Connections() {
  const { user } = useAuth();
  const [rows, setRows] = useState<Record<string, Row>>({});
  const [loading, setLoading] = useState(true);
  const [confirming, setConfirming] = useState<ConnectorDef | null>(null);

  const load = async () => {
    if (!user) return;
    setLoading(true);
    const { data } = await supabase
      .from("user_connectors")
      .select("id,provider,status,last_sync_at,error_message,scopes")
      .eq("user_id", user.id);
    const map: Record<string, Row> = {};
    (data || []).forEach((r: any) => { map[r.provider] = r as Row; });
    setRows(map);
    setLoading(false);
  };

  useEffect(() => { load(); }, [user]);

  const requestAuth = async (c: ConnectorDef) => {
    if (!user) return;
    const { error } = await supabase.from("user_connectors").upsert({
      user_id: user.id,
      provider: c.key,
      status: "pending" as Status,
      scopes: c.scopes,
      updated_at: new Date().toISOString(),
    }, { onConflict: "user_id,provider" });
    if (error) { toast.error("Falha ao registrar autorização."); return; }
    await supabase.from("connector_audit").insert({
      user_id: user.id, provider: c.key, action: "authorize_requested",
      detail: `Escopos: ${c.scopes.join(", ")}`,
    });
    toast.success(`Autorização de ${c.label} solicitada. A integração será ativada em breve.`);
    setConfirming(null);
    load();
  };

  const disconnect = async (c: ConnectorDef) => {
    if (!user) return;
    if (!confirm(`Desconectar ${c.label}?`)) return;
    const { error } = await supabase
      .from("user_connectors")
      .update({ status: "disconnected", updated_at: new Date().toISOString() })
      .eq("user_id", user.id)
      .eq("provider", c.key);
    if (error) { toast.error("Falha ao desconectar."); return; }
    await supabase.from("connector_audit").insert({
      user_id: user.id, provider: c.key, action: "disconnected",
    });
    toast.success(`${c.label} desconectado.`);
    load();
  };

  const groups: ConnectorDef["group"][] = ["Documentos", "Agenda e reuniões", "Tarefas"];

  return (
    <main className="relative min-h-screen w-full overflow-hidden bg-background">
      <div className="absolute inset-0 grid-bg opacity-20 pointer-events-none" />

      <header className="relative z-10 flex items-center justify-between px-6 py-4 border-b border-white/15">
        <div className="flex items-center gap-3">
          <Link to="/" className="w-9 h-9 flex items-center justify-center rounded-lg border border-white/30 hover:border-white transition">
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div className="flex items-center gap-3">
            <MariaAvatar state="idle" size="sm" />
            <div>
              <p className="font-display text-sm tracking-[0.2em] gold-gradient-text">CONEXÕES</p>
              <p className="text-[9px] tracking-[0.3em] uppercase text-muted-foreground">Ferramentas autorizadas pela MarIA</p>
            </div>
          </div>
        </div>
      </header>

      <div className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-8">
        <section className="rounded-2xl border border-white/25 bg-secondary/30 p-4 flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-primary mt-0.5 shrink-0" />
          <div className="text-xs text-foreground/80 space-y-1 leading-relaxed">
            <p><strong className="text-foreground">Regras de segurança das conexões</strong></p>
            <p>· Cada integração exige autorização explícita antes de acessar seus dados.</p>
            <p>· Você pode desconectar a qualquer momento.</p>
            <p>· Ações de criação ou alteração em ferramentas externas exigem confirmação.</p>
            <p>· Nada é misturado entre usuários. Suas conexões são só suas.</p>
          </div>
        </section>

        {loading && (
          <div className="flex items-center justify-center py-16 text-muted-foreground">
            <Loader2 className="w-4 h-4 animate-spin" />
          </div>
        )}

        {!loading && groups.map((g) => (
          <section key={g} className="space-y-3">
            <h2 className="font-display text-xs tracking-[0.25em] uppercase text-primary">{g}</h2>
            <div className="grid sm:grid-cols-2 gap-3">
              {CONNECTORS.filter((c) => c.group === g).map((c) => {
                const row = rows[c.key];
                const status: Status = (row?.status as Status) || "disconnected";
                const meta = STATUS_META[status];
                const Icon = meta.icon;
                return (
                  <div key={c.key} className="rounded-xl border border-white/20 bg-secondary/30 p-4 flex flex-col gap-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Plug className="w-4 h-4 text-primary shrink-0" />
                        <span className="font-display text-sm text-foreground truncate">{c.label}</span>
                      </div>
                      <span className={`flex items-center gap-1 text-[9px] uppercase tracking-widest px-1.5 py-0.5 rounded border ${meta.className}`}>
                        <Icon className="w-3 h-3" /> {meta.label}
                      </span>
                    </div>
                    <p className="text-[11px] text-foreground/70 leading-relaxed">{c.desc}</p>
                    {c.usageHints.length > 0 && (
                      <p className="text-[10px] text-muted-foreground italic">Ex.: {c.usageHints[0]}</p>
                    )}
                    {row?.last_sync_at && (
                      <p className="text-[10px] uppercase tracking-widest text-muted-foreground/80">
                        Última sync: {new Date(row.last_sync_at).toLocaleString("pt-BR")}
                      </p>
                    )}
                    {row?.error_message && (
                      <p className="text-[11px] text-destructive/80">Erro: {row.error_message}</p>
                    )}
                    <div className="flex items-center gap-2 mt-auto pt-1">
                      {status === "connected" || status === "pending" ? (
                        <button
                          onClick={() => disconnect(c)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-destructive/40 text-destructive text-[10px] font-display tracking-widest uppercase hover:bg-destructive/10 transition"
                        >
                          <XCircle className="w-3 h-3" /> Desconectar
                        </button>
                      ) : (
                        <button
                          onClick={() => setConfirming(c)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-accent text-accent-foreground text-[10px] font-display tracking-widest uppercase hover:opacity-90 transition"
                        >
                          <ExternalLink className="w-3 h-3" /> Autorizar
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      <AlertDialog open={!!confirming} onOpenChange={(o) => !o && setConfirming(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Autorizar {confirming?.label}?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="text-xs space-y-2">
                <p>A MarIA irá solicitar acesso apenas ao seguinte:</p>
                <ul className="list-disc pl-5 text-foreground/80">
                  {confirming?.scopes.map((s) => <li key={s}>{s}</li>)}
                </ul>
                <p className="text-muted-foreground">
                  Nenhuma criação ou alteração é feita sem sua confirmação explícita.
                </p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => confirming && requestAuth(confirming)}>
              Autorizar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </main>
  );
}
