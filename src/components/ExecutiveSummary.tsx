import { useEffect, useState } from "react";
import { AlertTriangle, Target, TrendingDown, Sparkles, Activity } from "lucide-react";

type Card = {
  icon: typeof AlertTriangle;
  label: string;
  title: string;
  body: string;
  tone: "warn" | "risk" | "ok" | "info";
};

const CARDS: Card[] = [
  {
    icon: AlertTriangle,
    label: "Gargalo principal",
    title: "PROCESSOS · Follow-up",
    body: "Ausência de cadência estruturada após a proposta. Padrão recorrente em operações similares.",
    tone: "warn",
  },
  {
    icon: Target,
    label: "Prioridade do dia",
    title: "Reativar leads parados",
    body: "Concentrar 1h no topo do funil com proposta enviada nos últimos 14 dias.",
    tone: "info",
  },
  {
    icon: TrendingDown,
    label: "Risco operacional",
    title: "Forecast em risco moderado",
    body: "Baixa atualização do CRM reduz confiança da previsão da semana.",
    tone: "risk",
  },
  {
    icon: Sparkles,
    label: "Oportunidade detectada",
    title: "Upsell em clientes maduros",
    body: "Cohort com NPS alto sem proposta de expansão nos últimos 90 dias.",
    tone: "ok",
  },
];

const toneRing: Record<Card["tone"], string> = {
  warn: "border-amber-500/30 hover:border-amber-500/60 bg-amber-500/[0.04]",
  risk: "border-red-500/30 hover:border-red-500/60 bg-red-500/[0.04]",
  ok: "border-emerald-500/30 hover:border-emerald-500/60 bg-emerald-500/[0.04]",
  info: "border-white/30 hover:border-white/60 bg-accent/[0.04]",
};
const toneIcon: Record<Card["tone"], string> = {
  warn: "text-amber-400",
  risk: "text-red-400",
  ok: "text-emerald-400",
  info: "text-accent",
};

export const ExecutiveSummary = () => {
  const [pulse, setPulse] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => setPulse((p) => p + 1), 5000);
    return () => clearInterval(t);
  }, []);

  return (
    <aside className="hidden xl:flex flex-col gap-2.5 w-[280px] shrink-0 pt-2">
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-1.5">
          <Activity className="w-3 h-3 text-accent" />
          <p className="text-[9px] uppercase tracking-[0.3em] text-accent/80">Executive Summary</p>
        </div>
        <span key={pulse} className="text-[9px] uppercase tracking-wider text-muted-foreground animate-fade-up">
          live
        </span>
      </div>

      {CARDS.map((c, i) => {
        const Icon = c.icon;
        return (
          <div
            key={c.label}
            className={`group p-3 rounded-xl border ${toneRing[c.tone]}  transition-all duration-300 hover:-translate-y-0.5 animate-fade-up shimmer-on-hover cursor-default`}
            style={{ animationDelay: `${i * 90}ms` }}
          >
            <div className="flex items-center gap-1.5 mb-1.5">
              <Icon className={`w-3 h-3 ${toneIcon[c.tone]}`} />
              <p className="text-[9px] uppercase tracking-[0.2em] text-muted-foreground">{c.label}</p>
            </div>
            <p className="text-[11px] font-semibold text-foreground/95 leading-tight mb-1">{c.title}</p>
            <p className="text-[10px] text-muted-foreground leading-snug">{c.body}</p>
          </div>
        );
      })}

      <p className="text-[9px] text-muted-foreground/70 px-1 mt-1 leading-snug">
        Sinais gerados pela MarIA com base no padrão Go Sales · RPP. Envie dados reais para personalizar.
      </p>
    </aside>
  );
};
