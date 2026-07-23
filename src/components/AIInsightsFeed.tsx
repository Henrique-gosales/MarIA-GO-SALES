import { useEffect, useState } from "react";
import { AlertTriangle, TrendingUp, Target, Brain, Zap, Users, Activity } from "lucide-react";

type Insight = {
  icon: typeof AlertTriangle;
  color: string;
  text: string;
  meta: string;
};

const POOL: Insight[] = [
  { icon: AlertTriangle, color: "text-amber-400", text: "Conversão caiu 12% após etapa de proposta", meta: "Padrão · últimos 30 dias" },
  { icon: Target, color: "text-red-400", text: "14 leads sem próxima ação definida", meta: "Pipeline · ação imediata" },
  { icon: TrendingUp, color: "text-emerald-400", text: "SDR Ana aumentou reuniões em 21%", meta: "Performance · semana" },
  { icon: Activity, color: "text-amber-400", text: "Forecast da semana em risco moderado", meta: "Risco · receita" },
  { icon: Brain, color: "text-accent", text: "Padrão detectado: baixa aderência ao CRM", meta: "AI Pattern" },
  { icon: Zap, color: "text-primary", text: "Oportunidade: 6 contas paradas há 21 dias", meta: "Reativação" },
  { icon: Users, color: "text-emerald-400", text: "Time bate 87% da meta · gap em 2 vendedores", meta: "Coaching" },
  { icon: AlertTriangle, color: "text-red-400", text: "Ciclo de venda subiu 18% no último mês", meta: "Eficiência" },
  { icon: TrendingUp, color: "text-accent", text: "Ticket médio cresceu 9% em inbound", meta: "Tendência positiva" },
  { icon: Brain, color: "text-primary", text: "Cluster de objeções em preço · revisar pitch", meta: "AI Pattern" },
];

export const AIInsightsFeed = () => {
  const [items, setItems] = useState<Insight[]>(() => POOL.slice(0, 5));
  const [cursor, setCursor] = useState(5);

  useEffect(() => {
    const t = window.setInterval(() => {
      const next = POOL[cursor % POOL.length];
      setItems((prev) => [next, ...prev].slice(0, 5));
      setCursor((c) => c + 1);
    }, 6500);
    return () => clearInterval(t);
  }, [cursor]);

  return (
    <aside className="hidden xl:flex flex-col gap-2 w-[280px] shrink-0 pt-2">
      <div className="flex items-center justify-between px-1">
        <div className="flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-live-pulse" />
          <p className="text-[9px] uppercase tracking-[0.3em] text-accent/80">AI Insights Feed</p>
        </div>
        <span className="text-[9px] uppercase tracking-wider text-muted-foreground">stream</span>
      </div>

      <div className="flex flex-col gap-2">
        {items.map((it, i) => {
          const Icon = it.icon;
          return (
            <div
              key={`${it.text}-${i}-${cursor}`}
              className="group p-2.5 rounded-lg border border-white/15 bg-gradient-to-br from-background/40 to-background/10  hover:border-white/50 transition-all duration-300 hover:-translate-y-0.5 animate-fade-up shimmer-on-hover"
              style={{ animationDelay: `${i * 60}ms` }}
            >
              <div className="flex items-start gap-2">
                <Icon className={`w-3.5 h-3.5 ${it.color} shrink-0 mt-0.5`} />
                <div className="min-w-0">
                  <p className="text-[11px] text-foreground/95 leading-snug">{it.text}</p>
                  <p className="text-[9px] uppercase tracking-wider text-muted-foreground/80 mt-1">{it.meta}</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <p className="text-[9px] text-muted-foreground/70 px-1 mt-1 leading-snug">
        Sinais demonstrativos. Conecte CRM ou envie prints/relatórios e a MarIA passa a gerar insights da sua operação.
      </p>
    </aside>
  );
};
