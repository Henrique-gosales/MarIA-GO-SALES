// Classificador leve para categorizar conversas automaticamente.
// Alinha com os agentes invisíveis do maria-chat.
export type ConvCategory =
  | "Comercial"
  | "Liderança"
  | "Analytics"
  | "Playbooks"
  | "RPP"
  | "IA"
  | "Diagramas"
  | "Geral";

const RULES: { cat: ConvCategory; re: RegExp }[] = [
  { cat: "RPP",        re: /\b(rpp|rotina|processo|pessoas?|maturidade|causa raiz|gargalo|diagn[oó]stico)\b/i },
  { cat: "Comercial",  re: /\b(venda|vender|pipeline|funil|prospec|lead|conver[sç]ão|fechamento|objeç|negocia|spin|jolt|challenger|proposta|ticket)\b/i },
  { cat: "Liderança",  re: /\b(gest[aã]o|l[ií]der|coach|feedback|meta|accountability|desenvolv|gerente|1[- ]?1|reuni[aã]o)\b/i },
  { cat: "Analytics",  re: /\b(kpi|indicador|m[eé]trica|forecast|receita|produtiv|margem|ticket m[eé]dio|cac|ltv|dashboard|relat[oó]rio)\b/i },
  { cat: "Playbooks",  re: /\b(playbook|sop|script|cad[eê]ncia|checklist|documenta|padron|procediment)\b/i },
  { cat: "Diagramas",  re: /\b(diagrama|fluxograma|organograma|jornada|roadmap|mapa mental|mermaid)\b/i },
  { cat: "IA",         re: /\b(ia|intelig[eê]ncia artificial|copiloto|agente|automa[cç][aã]o|prompt|chatgpt|gpt)\b/i },
];

export function classifyConversation(text: string): ConvCategory {
  const t = (text || "").toLowerCase();
  for (const r of RULES) if (r.re.test(t)) return r.cat;
  return "Geral";
}

export const CATEGORY_META: Record<ConvCategory, { color: string }> = {
  Comercial:  { color: "text-emerald-300 border-emerald-400/40 bg-emerald-400/10" },
  Liderança:  { color: "text-amber-300 border-amber-400/40 bg-amber-400/10" },
  Analytics:  { color: "text-sky-300 border-sky-400/40 bg-sky-400/10" },
  Playbooks:  { color: "text-violet-300 border-violet-400/40 bg-violet-400/10" },
  RPP:        { color: "text-rose-300 border-rose-400/40 bg-rose-400/10" },
  IA:         { color: "text-cyan-300 border-cyan-400/40 bg-cyan-400/10" },
  Diagramas:  { color: "text-fuchsia-300 border-fuchsia-400/40 bg-fuchsia-400/10" },
  Geral:      { color: "text-muted-foreground border-white/20 bg-white/5" },
};
