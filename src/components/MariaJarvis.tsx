import { useEffect, useRef, useState } from "react";
import { Mic, Send, Square, LogOut, Plus, Loader2, Settings as SettingsIcon, Paperclip, X, FileText, Image as ImageIcon, AudioWaveform, Menu, Copy, Check, ArrowDown, ArrowUp, ChevronUp, ChevronDown, RefreshCcw, CornerDownRight, Bookmark, BookmarkCheck, FolderKanban, MoreHorizontal, ClipboardList, Target, BookOpen, GitBranch, FileDown, Sparkles, Brain, Plug, Pause } from "lucide-react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { useIsAdmin } from "@/hooks/useIsAdmin";
import { supabase } from "@/integrations/supabase/client";
import { prefs } from "@/lib/prefs";
import { workspace, type DeliverableType, DELIVERABLE_LABELS } from "@/lib/workspace";
import { generatePDF } from "@/lib/pdf";
import { MarkdownMessage } from "./MarkdownMessage";
import { MariaAvatar } from "./MariaAvatar";
import { ConversationHistory } from "./ConversationHistory";
import { ContextPanel } from "./ContextPanel";
import { AIStatusStrip } from "./AIStatusStrip";
import { Workspace } from "./Workspace";
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";

type Msg = { role: "user" | "assistant"; content: string };

const CHAT_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/maria-chat`;
const TRANSCRIBE_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/voice-transcribe`;
const MEMORIZE_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/maria-memorize`;

type Profile = {
  full_name: string | null;
  company: string | null;
  role_title: string | null;
  segment: string | null;
};

type Attachment = {
  id: string;
  name: string;
  mime: string;
  dataUrl: string; // base64 data URL
  isImage: boolean;
};

const QUICK = [
  "Minhas vendas caíram nos últimos 30 dias",
  "Tenho leads, mas ninguém fecha",
  "Meu comercial depende só de indicação",
  "Meu time não bate meta",
  "Meu funil está travado",
  "Quero previsibilidade comercial",
];


const FOLLOWUP_CTAS = [
  "Gerar plano de ação de 30 dias",
  "Estimar quanto estou deixando na mesa",
  "Fazer diagnóstico executivo completo",
  "Qual é meu principal gargalo no RPP?",
];


const DYNAMIC_PLACEHOLDERS = [
  "Envie um print do CRM…",
  "Cole seu forecast…",
  "Descreva seu gargalo comercial…",
  "Analise meu pipeline…",
  "Meu time não converte…",
  "Crie um plano comercial de 30 dias…",
  "Analise minhas oportunidades perdidas…",
  "Segure o mic para falar, ou escreva aqui…",
];

const THINKING_PHASES = [
  "Lendo o cenário comercial…",
  "Mapeando pilares de Rotinas, Processos e Pessoas…",
  "Cruzando com padrões da base Go Sales…",
  "Calculando impacto em receita…",
  "Montando próxima ação executiva…",
];

const MAX_FILE_MB = 8;

// Slash-commands: atalho para gerar entregáveis diretamente da barra de input.
type SlashSpec = { type: DeliverableType; title: string; instruction: (arg: string) => string };
const SLASH_COMMANDS: Record<string, SlashSpec> = {
  plano: {
    type: "plano",
    title: "Plano de ação",
    instruction: (a) => `Gere um **Plano de Ação executivo** ${a ? `sobre: ${a}` : "sobre o cenário conversado até aqui"}.\n\nFormato obrigatório em markdown:\n\n## Diagnóstico\n## Leitura RPP\n## Impacto financeiro\n## Recomendações\n## Plano de Ação (7/30/90 dias)\n## Próximo passo\n\nSeja objetivo, executivo e pronto para exportar.`,
  },
  "30-60-90": {
    type: "plano-30-60-90",
    title: "Plano 30/60/90",
    instruction: (a) => `Monte um **Plano 30/60/90 dias** ${a ? `para: ${a}` : "com base na conversa"}.\n\n## Objetivos\n## 0-30 dias · Estabilizar\n## 31-60 dias · Otimizar\n## 61-90 dias · Escalar\n## KPIs de acompanhamento\n\nEntregue em markdown, com bullets acionáveis.`,
  },
  checklist: {
    type: "checklist",
    title: "Checklist",
    instruction: (a) => `Gere um **Checklist operacional** ${a ? `sobre: ${a}` : "sobre o tema conversado"}.\n\nUse bullets marcáveis - [ ] agrupados por seção. Priorize itens executáveis em <15 minutos.`,
  },
  sop: {
    type: "sop",
    title: "SOP",
    instruction: (a) => `Escreva um **SOP (Standard Operating Procedure)** ${a ? `para: ${a}` : "para o processo conversado"}.\n\n## Objetivo\n## Escopo\n## Responsáveis\n## Passo a passo\n## Critérios de qualidade\n## Métricas`,
  },
  playbook: {
    type: "playbook",
    title: "Playbook",
    instruction: (a) => `Crie um **Playbook comercial** ${a ? `sobre: ${a}` : "para o time"}.\n\n## Contexto\n## Perfil de cliente (ICP)\n## Cadência de contato\n## Scripts (abertura, objeções, fechamento)\n## Critérios de qualificação (BANT / DISC)\n## Métricas`,
  },
  script: {
    type: "script",
    title: "Script",
    instruction: (a) => `Gere um **Script de vendas** ${a ? `para: ${a}` : ""}.\n\nInclua: abertura, descoberta, objeções (com respostas), fechamento. Marque falas do vendedor em **negrito** e reações esperadas do cliente em itálico.`,
  },
  cadencia: {
    type: "cadencia",
    title: "Cadência de contato",
    instruction: (a) => `Monte uma **Cadência de contato** de 14 dias ${a ? `para: ${a}` : ""} em tabela markdown com colunas: Dia | Canal | Objetivo | Mensagem-chave.`,
  },
  diagnostico: {
    type: "diagnostico",
    title: "Diagnóstico executivo",
    instruction: (a) => `Entregue um **Diagnóstico executivo completo** ${a ? `sobre: ${a}` : "com base no que foi discutido"}.\n\n## Diagnóstico\n## Score RPP (tabela)\n## Causas raiz\n## Impacto financeiro estimado\n## Recomendações priorizadas\n## Próximo passo`,
  },
  matriz: {
    type: "matriz-rpp",
    title: "Matriz RPP",
    instruction: (a) => `Monte a **Matriz RPP (Rotinas · Processos · Pessoas)** ${a ? `sobre: ${a}` : ""} em tabela markdown: Pilar | Estado atual | Gap | Ação prioritária | Impacto esperado.`,
  },
  organograma: {
    type: "organograma",
    title: "Organograma comercial",
    instruction: (a) => `Gere um **Organograma comercial** ${a ? `para: ${a}` : "sugerido para o cenário"} usando bloco \`\`\`mermaid\`\`\` com um flowchart TD. Inclua diretoria, gestão, times e responsabilidades resumidas em cada nó. Após o diagrama, liste as funções-chave em bullets.`,
  },
  fluxograma: {
    type: "fluxograma",
    title: "Fluxograma de processo",
    instruction: (a) => `Gere um **Fluxograma do processo comercial** ${a ? `para: ${a}` : "conversado"} em bloco \`\`\`mermaid\`\`\` (flowchart LR) com etapas, decisões (losangos) e loops de retorno. Depois do diagrama, explique gargalos e onde intervir.`,
  },
  roadmap: {
    type: "roadmap",
    title: "Roadmap comercial",
    instruction: (a) => `Gere um **Roadmap comercial** ${a ? `sobre: ${a}` : ""} em bloco \`\`\`mermaid\`\`\` (gantt) com fases em semanas, seguido de tabela markdown de entregáveis por fase.`,
  },
  diagrama: {
    type: "diagrama",
    title: "Diagrama",
    instruction: (a) => `Gere um **Diagrama** ${a ? `sobre: ${a}` : "sobre o tema"} em bloco \`\`\`mermaid\`\`\` (escolha o tipo mais adequado: flowchart, sequenceDiagram, mindmap ou gantt). Explique brevemente abaixo.`,
  },
  analise: {
    type: "relatorio",
    title: "Análise profunda",
    instruction: (a) => `Faça uma **Análise profunda** ${a ? `de: ${a}` : "dos anexos e do contexto"}.\n\n## Resumo executivo\n## Riscos\n## Gargalos\n## Oportunidades\n## Recomendações priorizadas\n## Próximo passo\n\nSeja específico, cite números quando houver.`,
  },
  resumo: {
    type: "resumo-executivo",
    title: "Resumo executivo",
    instruction: (a) => `Escreva um **Resumo executivo** ${a ? `de: ${a}` : "da conversa"} em até 300 palavras, terminando com 3 recomendações priorizadas em bullets.`,
  },
};

const SLASH_HINTS = [
  { cmd: "/plano", label: "Plano de ação" },
  { cmd: "/30-60-90", label: "30/60/90" },
  { cmd: "/checklist", label: "Checklist" },
  { cmd: "/sop", label: "SOP" },
  { cmd: "/playbook", label: "Playbook" },
  { cmd: "/diagnostico", label: "Diagnóstico" },
  { cmd: "/matriz", label: "Matriz RPP" },
  { cmd: "/organograma", label: "Organograma" },
  { cmd: "/fluxograma", label: "Fluxograma" },
  { cmd: "/roadmap", label: "Roadmap" },
  { cmd: "/analise", label: "Riscos & Oportunidades" },
];

const parseSlash = (raw: string): { spec: SlashSpec; rewritten: string } | null => {
  const m = raw.match(/^\s*\/([a-z0-9-]+)(?:\s+([\s\S]*))?$/i);
  if (!m) return null;
  const key = m[1].toLowerCase();
  const arg = (m[2] || "").trim();
  const spec = SLASH_COMMANDS[key];
  if (!spec) return null;
  return { spec, rewritten: spec.instruction(arg) };
};

export const MariaJarvis = () => {
  const { user, session, signOut } = useAuth();
  const { isAdmin } = useIsAdmin();
  const [messages, setMessages] = useState<Msg[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [input, setInput] = useState("");
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [streaming, setStreaming] = useState(false);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [recElapsed, setRecElapsed] = useState(0);
  const [historyRefresh, setHistoryRefresh] = useState(0);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [phIdx, setPhIdx] = useState(0);
  const [thinkingIdx, setThinkingIdx] = useState(0);
  const [showJump, setShowJump] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [offline, setOffline] = useState(typeof navigator !== "undefined" ? !navigator.onLine : false);
  const [uploadOk, setUploadOk] = useState(false);
  const [savedKeys, setSavedKeys] = useState<Set<string>>(new Set());
  const [wsRefresh, setWsRefresh] = useState(0);
  const [pendingTransform, setPendingTransform] = useState<{ type: DeliverableType; title: string } | null>(null);



  useEffect(() => {
    if (input.length > 0 || streaming || transcribing || recording) return;
    const t = window.setInterval(() => setPhIdx((i) => (i + 1) % DYNAMIC_PLACEHOLDERS.length), 6000);
    return () => clearInterval(t);
  }, [input, streaming, transcribing, recording]);

  useEffect(() => {
    if (!streaming) { setThinkingIdx(0); return; }
    const t = window.setInterval(() => setThinkingIdx((i) => i + 1), 2200);
    return () => clearInterval(t);
  }, [streaming]);

  useEffect(() => {
    const on = () => setOffline(false);
    const off = () => setOffline(true);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); };
  }, []);

  useEffect(() => {
    if (user) setSavedKeys(prefs.saved(user.id));
  }, [user]);

  const copyMsg = (text: string, idx: number) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopiedIdx(idx);
      setTimeout(() => setCopiedIdx(null), 1500);
    });
  };

  

  const scrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recTimerRef = useRef<number>();

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data: prof } = await supabase
        .from("profiles")
        .select("full_name,company,role_title,segment")
        .eq("user_id", user.id)
        .maybeSingle();
      if (prof) setProfile(prof);

      const { data: conv } = await supabase
        .from("conversations")
        .select("id")
        .eq("user_id", user.id)
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (conv) {
        setConversationId(conv.id);
        const { data: msgs } = await supabase
          .from("messages")
          .select("role,content")
          .eq("conversation_id", conv.id)
          .order("created_at", { ascending: true });
        if (msgs) setMessages(msgs as Msg[]);
      }
    })();
  }, [user]);

  const autoFollowRef = useRef(true);
  const [autoFollow, setAutoFollow] = useState(true);

  useEffect(() => {
    if (!autoFollowRef.current) return;
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, streaming]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onScroll = () => {
      const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
      const nearBottom = distance < 120;
      setShowJump(distance > 240);
      autoFollowRef.current = nearBottom;
      setAutoFollow(nearBottom);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, []);

  const jumpToLatest = () => {
    autoFollowRef.current = true;
    setAutoFollow(true);
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  };

  const jumpToTop = () => {
    autoFollowRef.current = false;
    setAutoFollow(false);
    scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  };

  // Navega entre as respostas da MarIA (mensagens do assistente)
  const jumpAssistant = (dir: "prev" | "next") => {
    const el = scrollRef.current;
    if (!el) return;
    const nodes = Array.from(el.querySelectorAll<HTMLElement>("[data-assistant-msg]"));
    if (!nodes.length) return;
    const scrollTop = el.scrollTop;
    const offsets = nodes.map((n) => n.offsetTop - 24);
    let target: number | undefined;
    if (dir === "next") {
      target = offsets.find((o) => o > scrollTop + 8);
      if (target === undefined) target = offsets[offsets.length - 1];
    } else {
      const prev = [...offsets].reverse().find((o) => o < scrollTop - 8);
      target = prev !== undefined ? prev : offsets[0];
    }
    autoFollowRef.current = false;
    setAutoFollow(false);
    el.scrollTo({ top: Math.max(0, target), behavior: "smooth" });
  };

  const ensureConversation = async (firstMsg: string): Promise<string | null> => {
    const { classifyConversation } = await import("@/lib/classify");
    const category = classifyConversation(firstMsg);
    if (conversationId) {
      // Reforça a categoria da conversa em andamento
      supabase.from("conversations").update({ category }).eq("id", conversationId).then(() => {});
      return conversationId;
    }
    const { data, error } = await supabase
      .from("conversations")
      .insert({ user_id: user!.id, title: firstMsg.slice(0, 60) || "Anexos para análise", category })
      .select("id")
      .single();
    if (error) { toast.error("Não consegui salvar a conversa."); return null; }
    setConversationId(data.id);
    setHistoryRefresh((n) => n + 1);
    return data.id;
  };

  const loadConversation = async (id: string) => {
    setConversationId(id);
    setAttachments([]);
    const { data: msgs } = await supabase
      .from("messages")
      .select("role,content")
      .eq("conversation_id", id)
      .order("created_at", { ascending: true });
    setMessages((msgs as Msg[]) || []);
  };

  const memorize = async (recent: Msg[]) => {
    if (!session) return;
    try {
      await fetch(MEMORIZE_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
          apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
        },
        body: JSON.stringify({ messages: recent.slice(-6) }),
      });
    } catch { /* silent */ }
  };

  const readFileAsDataUrl = (file: File) =>
    new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });

  const handleFiles = async (files: FileList | null) => {
    if (!files) return;
    const accepted: Attachment[] = [];
    for (const f of Array.from(files)) {
      if (f.size > MAX_FILE_MB * 1024 * 1024) {
        toast.error(`${f.name} excede ${MAX_FILE_MB}MB`);
        continue;
      }
      try {
        const dataUrl = await readFileAsDataUrl(f);
        accepted.push({
          id: crypto.randomUUID(),
          name: f.name,
          mime: f.type || "application/octet-stream",
          dataUrl,
          isImage: f.type.startsWith("image/"),
        });
      } catch {
        toast.error(`Falha ao ler ${f.name}`);
      }
    }
    if (accepted.length) {
      setAttachments((prev) => [...prev, ...accepted]);
      setUploadOk(true);
      window.setTimeout(() => setUploadOk(false), 2200);
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const removeAttachment = (id: string) => setAttachments((prev) => prev.filter((a) => a.id !== id));

  const toggleSave = (idx: number) => {
    if (!user || !conversationId) return;
    const k = `${conversationId}:${idx}`;
    const next = prefs.toggleSaved(user.id, k);
    setSavedKeys(new Set(next));
    toast.success(next.has(k) ? "Resposta salva" : "Removida dos salvos");
  };

  // Salva a mensagem da assistente direto no Workspace
  const saveMsgToWorkspace = (content: string, type: DeliverableType = "livre", customTitle?: string) => {
    if (!user) return;
    const title = customTitle || `${DELIVERABLE_LABELS[type]} — ${new Date().toLocaleDateString("pt-BR")}`;
    workspace.create(user.id, {
      conversationId,
      type,
      title,
      content,
    });
    setWsRefresh((n) => n + 1);
    toast.success(`Salvo no Workspace como ${DELIVERABLE_LABELS[type]}`);
  };

  // Gera PDF de uma mensagem individual
  const exportMsgAsPDF = async (content: string, title?: string) => {
    try {
      await generatePDF({
        title: title || "Análise MarIA",
        subtitle: "Análise executiva",
        contentMarkdown: content,
        author: profile?.full_name || undefined,
      });
      toast.success("PDF gerado");
    } catch (e) {
      console.error(e);
      toast.error("Falha ao gerar PDF");
    }
  };

  // Pede à MarIA para transformar a última resposta em um entregável (plano/checklist/etc.)
  const transformLast = async (type: DeliverableType, instruction: string, title: string) => {
    if (streaming) return;
    setPendingTransform({ type, title });
    await send(instruction);
  };

  // Regenerar entregável do Workspace via chat
  const regenerateDeliverable = async (d: { type: DeliverableType; title: string; content: string }) => {
    if (streaming) return;
    setPendingTransform({ type: d.type, title: `${d.title} (v.nova)` });
    await send(`Regenere o entregável abaixo com melhorias, mantendo o mesmo escopo e o formato ${DELIVERABLE_LABELS[d.type]}. Devolva em markdown completo e pronto para uso.\n\n---\n${d.content}`);
  };

  const regenerateLast = async () => {
    if (streaming) return;
    // Find last user message
    let lastUserIdx = -1;
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === "user") { lastUserIdx = i; break; }
    }
    if (lastUserIdx < 0) return;
    const lastUserContent = messages[lastUserIdx].content;
    // Drop everything after (and including) the last assistant reply that followed
    const trimmed = messages.slice(0, lastUserIdx);
    setMessages(trimmed);
    // Persist deletion of subsequent messages? Keep simple: just resend; DB may keep old.
    await send(lastUserContent);
  };

  const continueLast = async () => {
    if (streaming) return;
    await send("Continue de onde parou, aprofundando com clareza e ação prática.");
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault(); setDragOver(false);
    if (e.dataTransfer.files?.length) handleFiles(e.dataTransfer.files);
  };
  const onPaste = (e: React.ClipboardEvent) => {
    const files = e.clipboardData?.files;
    if (files && files.length) { handleFiles(files); }
  };

  const send = async (text: string) => {
    const raw = text;
    const trimmed = raw.trim();
    if ((!trimmed && attachments.length === 0) || streaming || !user || !session) return;

    // Slash-command? Substitui o prompt por uma instrução estruturada e agenda auto-save.
    let effectiveText = trimmed;
    const slash = trimmed ? parseSlash(trimmed) : null;
    if (slash) {
      setPendingTransform({ type: slash.spec.type, title: slash.spec.title });
      effectiveText = slash.rewritten;
    }

    // Análise profunda automática de anexos quando o usuário não deu instrução clara.
    const autoDeepDoc = attachments.length > 0 && (!trimmed || trimmed.length < 12) && !slash;
    if (autoDeepDoc) {
      effectiveText = `Faça uma **análise profunda** dos anexos enviados. Devolva em markdown com as seções: **Resumo executivo**, **Riscos**, **Gargalos**, **Oportunidades**, **Recomendações priorizadas** e **Próximo passo**. Cite números e trechos quando existirem.`;
    }

    // Rótulo salvo no histórico permanece o texto original do usuário.
    const attachLabels = attachments.map((a) => `[anexo: ${a.name}]`).join(" ");
    const storedContent = [trimmed, attachLabels].filter(Boolean).join(" ").trim();

    const userMsg: Msg = { role: "user", content: storedContent };
    const next = [...messages, userMsg];
    setMessages(next);
    setInput("");

    // Build multimodal payload for the API
    const images = attachments.filter((a) => a.isImage);
    const pdfs = attachments.filter((a) => !a.isImage && (a.mime === "application/pdf" || /\.pdf$/i.test(a.name)));
    const others = attachments.filter((a) => !a.isImage && !(a.mime === "application/pdf" || /\.pdf$/i.test(a.name)));
    const docNote = others.length
      ? `\n\n[Anexos enviados (Office/planilha/documento): ${others.map((d) => `${d.name} (${d.mime})`).join(", ")}. Trate o nome e contexto; se precisar do conteúdo bruto, peça ao usuário para colar o trecho relevante.]`
      : "";

    const hasMultimodal = images.length > 0 || pdfs.length > 0;
    const apiText = (effectiveText || "Analise os anexos enviados.") + docNote;
    const apiUserContent: any = hasMultimodal
      ? [
          { type: "text", text: apiText },
          ...images.map((img) => ({ type: "image_url", image_url: { url: img.dataUrl } })),
          ...pdfs.map((p) => ({ type: "file", file: { filename: p.name, file_data: p.dataUrl } })),
        ]
      : apiText;

    const apiMessages = [
      ...messages.map((m) => ({ role: m.role, content: m.content })),
      { role: "user", content: apiUserContent },
    ];

    setAttachments([]);
    setStreaming(true);

    const convId = await ensureConversation(storedContent || "Anexos");
    if (!convId) { setStreaming(false); return; }
    if (attachments.length > 0) prefs.markAttach(user.id, convId);


    await supabase.from("messages").insert({
      conversation_id: convId, user_id: user.id, role: "user", content: storedContent || "(anexos)",
    });

    let assistantSoFar = "";
    const upsert = (chunk: string) => {
      assistantSoFar += chunk;
      setMessages((prev) => {
        const last = prev[prev.length - 1];
        if (last?.role === "assistant") {
          return prev.map((m, i) => (i === prev.length - 1 ? { ...m, content: assistantSoFar } : m));
        }
        return [...prev, { role: "assistant", content: assistantSoFar }];
      });
    };

    try {
      const resp = await fetch(CHAT_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
          apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
        },
        body: JSON.stringify({ messages: apiMessages }),
      });

      if (!resp.ok || !resp.body) {
        if (resp.status === 429) toast.error("MarIA está sobrecarregada. Tente em instantes.");
        else if (resp.status === 402) toast.error("Créditos de IA esgotados.");
        else toast.error("Falha ao conectar com a MarIA.");
        setStreaming(false);
        return;
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let done = false;
      while (!done) {
        const { done: d, value } = await reader.read();
        if (d) break;
        buffer += decoder.decode(value, { stream: true });
        let idx: number;
        while ((idx = buffer.indexOf("\n")) !== -1) {
          let line = buffer.slice(0, idx);
          buffer = buffer.slice(idx + 1);
          if (line.endsWith("\r")) line = line.slice(0, -1);
          if (!line || line.startsWith(":")) continue;
          if (!line.startsWith("data: ")) continue;
          const json = line.slice(6).trim();
          if (json === "[DONE]") { done = true; break; }
          try {
            const parsed = JSON.parse(json);
            const content = parsed.choices?.[0]?.delta?.content;
            if (content) upsert(content);
          } catch { buffer = line + "\n" + buffer; break; }
        }
      }

      if (assistantSoFar) {
        const finalMsgs: Msg[] = [...next, { role: "assistant", content: assistantSoFar }];
        await supabase.from("messages").insert({
          conversation_id: convId, user_id: user.id, role: "assistant", content: assistantSoFar,
        });
        await supabase.from("conversations").update({ updated_at: new Date().toISOString() }).eq("id", convId);
        memorize(finalMsgs);
        setHistoryRefresh((n) => n + 1);

        // Auto-save no Workspace se houver transformação pendente
        if (pendingTransform && user) {
          workspace.create(user.id, {
            conversationId: convId,
            type: pendingTransform.type,
            title: pendingTransform.title,
            content: assistantSoFar,
          });
          setWsRefresh((n) => n + 1);
          toast.success(`${DELIVERABLE_LABELS[pendingTransform.type]} adicionado ao Workspace`);
          setPendingTransform(null);
        }
      }

    } catch (e) {
      console.error(e);
      toast.error("Conexão perdida com a MarIA.");
    } finally {
      setStreaming(false);
    }
  };

  // Voice - press & hold
  const startRecording = async () => {
    if (recording || transcribing || streaming) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream, { mimeType: "audio/webm" });
      chunksRef.current = [];
      mr.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
      mr.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: "audio/webm" });
        if (blob.size < 800) { toast.info("Áudio muito curto."); return; }
        await transcribeAndFillInput(blob);
      };
      mr.start();
      mediaRecRef.current = mr;
      setRecording(true);
      setRecElapsed(0);
      const start = Date.now();
      recTimerRef.current = window.setInterval(() => setRecElapsed(Math.floor((Date.now() - start) / 1000)), 250);
    } catch {
      toast.error("Não consegui acessar o microfone.");
    }
  };

  const stopRecording = () => {
    if (!recording || !mediaRecRef.current) return;
    mediaRecRef.current.stop();
    mediaRecRef.current = null;
    setRecording(false);
    if (recTimerRef.current) { clearInterval(recTimerRef.current); recTimerRef.current = undefined; }
  };

  const transcribeAndFillInput = async (blob: Blob) => {
    setTranscribing(true);
    try {
      const buf = await blob.arrayBuffer();
      let binary = "";
      const bytes = new Uint8Array(buf);
      const chunkSize = 0x8000;
      for (let i = 0; i < bytes.length; i += chunkSize) {
        binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + chunkSize)));
      }
      const base64 = btoa(binary);
      const resp = await fetch(TRANSCRIBE_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
          Authorization: `Bearer ${session?.access_token}`,
        },
        body: JSON.stringify({ audio: base64, mimeType: "audio/webm" }),
      });
      if (!resp.ok) { toast.error("Falha ao transcrever áudio."); return; }
      const { text } = await resp.json();
      if (text?.trim()) {
        setInput((prev) => (prev ? prev + " " : "") + text.trim());
        // Foca no textarea para o usuário ver e confirmar
        setTimeout(() => textareaRef.current?.focus(), 100);
      } else {
        toast.info("Não entendi o áudio. Tente novamente.");
      }
    } catch {
      toast.error("Erro na transcrição.");
    } finally {
      setTranscribing(false);
    }
  };

  const newConversation = () => { setConversationId(null); setMessages([]); setAttachments([]); };

  const fmtTime = (s: number) => {
    const m = Math.floor(s / 60).toString().padStart(2, "0");
    const ss = (s % 60).toString().padStart(2, "0");
    return `${m}:${ss}`;
  };

  const lastIsUser = messages[messages.length - 1]?.role === "user";
  const orbState: "idle" | "thinking" | "speaking" =
    streaming && lastIsUser ? "thinking" : streaming ? "speaking" : "idle";

  const firstName = profile?.full_name?.split(" ")[0];
  const canSend = (input.trim().length > 0 || attachments.length > 0) && !streaming && !recording && !transcribing;

  return (
    <main
      onDragOver={(e) => { e.preventDefault(); if (!dragOver) setDragOver(true); }}
      onDragLeave={() => setDragOver(false)}
      onDrop={onDrop}
      className="relative h-[100dvh] w-full overflow-hidden bg-background flex flex-col"
    >
      <div className="absolute inset-0 grid-bg opacity-25 pointer-events-none" />
      <div
        className="absolute -top-40 left-1/2 -translate-x-1/2 w-[800px] h-[800px] rounded-full opacity-30 pointer-events-none blur-3xl"
        style={{ background: "var(--gradient-core)" }}
      />

      {dragOver && (
        <div className="absolute inset-0 z-40 pointer-events-none flex items-center justify-center bg-background/70 ">
          <div className="px-6 py-4 rounded-2xl border-2 border-dashed border-white/50 bg-accent/10 flex items-center gap-3 text-sm text-foreground">
            <Paperclip className="w-4 h-4" />
            Solte para anexar arquivos, prints ou fotos
          </div>
        </div>
      )}


      {/* Header */}
      <header className="sticky top-0 z-30 flex items-center justify-between px-3 sm:px-8 py-3 sm:py-4 border-b border-white/15 bg-background/95 backdrop-blur-sm">
        <div className="flex items-center gap-2 min-w-0">
          {user && (
            <ConversationHistory
              userId={user.id}
              currentId={conversationId}
              refreshKey={historyRefresh}
              onSelect={loadConversation}
              onNew={newConversation}
              onDeleteCurrent={newConversation}
              trigger={
                <button
                  className="w-9 h-9 flex items-center justify-center rounded-lg border border-white/30 text-muted-foreground hover:text-primary hover:border-white/60 transition shrink-0"
                  title="Histórico de conversas"
                >
                  <Menu className="w-4 h-4" />
                </button>
              }
            />
          )}
          <MariaAvatar state={orbState} size="sm" />
          <div className="leading-tight min-w-0">
            <div className="flex items-center gap-1.5">
              <p className="font-display font-bold text-sm tracking-[0.2em] gold-gradient-text">MarIA</p>
              <span className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full border border-emerald-500/40 bg-emerald-500/10 text-[8px] tracking-[0.2em] uppercase text-emerald-400">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                Online
              </span>
            </div>
            <p className="text-[9px] tracking-[0.25em] uppercase text-muted-foreground truncate">
              Go Sales · Sales Intelligence
              {messages.length > 0 && (
                <span className="ml-2 normal-case tracking-normal text-foreground/80">· {messages.length} interações</span>
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          {user && (
            <Workspace
              userId={user.id}
              conversationId={conversationId}
              refreshKey={wsRefresh}
              authorName={profile?.full_name || undefined}
              onRegenerate={regenerateDeliverable}
              trigger={
                <button
                  className="w-9 h-9 flex items-center justify-center rounded-lg border border-white/30 text-muted-foreground hover:text-primary hover:border-white/60 transition shrink-0"
                  title="Workspace de entregáveis"
                >
                  <FolderKanban className="w-4 h-4" />
                </button>
              }
            />
          )}
          <button onClick={newConversation} className="hidden sm:flex h-9 px-3 items-center gap-1.5 rounded-lg border border-white/30 text-xs text-muted-foreground hover:text-primary hover:border-white/60 transition">
            <Plus className="w-3.5 h-3.5" /> Nova análise
          </button>
          <button onClick={newConversation} className="sm:hidden w-9 h-9 flex items-center justify-center rounded-lg border border-white/30 text-muted-foreground hover:text-primary hover:border-white/60 transition" title="Nova análise">
            <Plus className="w-4 h-4" />
          </button>
          {user && (
            <ContextPanel
              userId={user.id}
              trigger={
                <button className="w-9 h-9 flex items-center justify-center rounded-lg border border-white/30 text-muted-foreground hover:text-foreground hover:border-white/60 transition" title="Contexto da operação">
                  <Brain className="w-4 h-4" />
                </button>
              }
            />
          )}
          <Link to="/connections" className="w-9 h-9 flex items-center justify-center rounded-lg border border-white/30 text-muted-foreground hover:text-foreground hover:border-white/60 transition" title="Conexões">
            <Plug className="w-4 h-4" />
          </Link>
          {isAdmin && (
            <Link to="/settings" className="w-9 h-9 flex items-center justify-center rounded-lg border border-white/30 text-muted-foreground hover:text-foreground hover:border-white/60 transition" title="Configurações">
              <SettingsIcon className="w-4 h-4" />
            </Link>
          )}
          <button onClick={signOut} className="w-9 h-9 flex items-center justify-center rounded-lg border border-white/30 text-muted-foreground hover:text-primary hover:border-white/60 transition" title="Sair">
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Conversation */}
      <section ref={scrollRef} className="relative z-10 flex-1 overflow-y-auto px-3 sm:px-6 py-4 sm:py-8">
        <div className="max-w-3xl mx-auto space-y-5 sm:space-y-6 pb-40">
          {messages.length === 0 && (
            <div className="min-h-[calc(100dvh-240px)] flex flex-col items-center justify-center gap-8 sm:gap-10 animate-fade-up py-8">
              <MariaAvatar state="idle" size="lg" />
              <div className="text-center px-3">
                <p className="text-sm sm:text-base text-muted-foreground max-w-xl mx-auto leading-relaxed">
                  A inteligência comercial da Go Sales para diagnosticar, organizar e acelerar sua operação de vendas.
                </p>
              </div>

              <div className="w-full max-w-2xl px-2">
                <p className="text-[10px] uppercase tracking-[0.3em] text-foreground/60 mb-3 text-center">O que está travando seu comercial agora?</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {QUICK.map((q) => (
                    <button key={q} onClick={() => send(q)}
                      className="text-left text-sm px-4 py-3 rounded-xl border border-white/20 bg-primary/5 hover:bg-primary/10 hover:border-white/50 transition">
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {messages.map((m, i) => (
            <div key={i} className={`flex animate-fade-up ${m.role === "user" ? "justify-end" : "justify-start"}`}>
              {m.role === "user" ? (
                <div className="max-w-[80%] px-4 py-2.5 rounded-3xl bg-white/[0.08] text-foreground text-[15px] whitespace-pre-wrap break-words">
                  {m.content}
                </div>
              ) : (
                <div data-assistant-msg className="group w-full text-[15px] leading-[1.75] text-foreground scroll-mt-24">
                  <MarkdownMessage content={m.content} />
                  <div className="mt-3 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition flex items-center gap-3 text-[11px] text-muted-foreground">
                    <button
                      onClick={() => copyMsg(m.content, i)}
                      className="flex items-center gap-1 hover:text-foreground transition"
                      title="Copiar resposta"
                    >
                      {copiedIdx === i ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      {copiedIdx === i ? "Copiado" : "Copiar"}
                    </button>
                    {(() => {
                      const k = conversationId ? `${conversationId}:${i}` : "";
                      const saved = !!k && savedKeys.has(k);
                      return (
                        <button
                          onClick={() => toggleSave(i)}
                          className={`flex items-center gap-1 transition ${saved ? "text-primary" : "hover:text-foreground"}`}
                          title={saved ? "Remover dos salvos" : "Salvar resposta"}
                        >
                          {saved ? <BookmarkCheck className="w-3 h-3" /> : <Bookmark className="w-3 h-3" />}
                          {saved ? "Salvo" : "Salvar"}
                        </button>
                      );
                    })()}
                    {i === messages.length - 1 && !streaming && (
                      <>
                        <button
                          onClick={regenerateLast}
                          className="flex items-center gap-1 hover:text-foreground transition"
                          title="Gerar nova resposta"
                        >
                          <RefreshCcw className="w-3 h-3" /> Regenerar
                        </button>
                        <button
                          onClick={continueLast}
                          className="flex items-center gap-1 hover:text-foreground transition"
                          title="Continuar a partir deste ponto"
                        >
                          <CornerDownRight className="w-3 h-3" /> Continuar
                        </button>
                      </>
                    )}

                    {/* Mais ações — sempre disponível na resposta da MarIA */}
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button
                          className="flex items-center gap-1 hover:text-foreground transition"
                          title="Mais ações"
                        >
                          <MoreHorizontal className="w-3 h-3" /> Mais
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="start" className="bg-background border-white/30 z-50 w-64">
                        <DropdownMenuLabel className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">Workspace</DropdownMenuLabel>
                        <DropdownMenuItem onClick={() => saveMsgToWorkspace(m.content, "livre")}>
                          <FolderKanban className="w-3.5 h-3.5 mr-2" /> Salvar no Workspace
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => saveMsgToWorkspace(m.content, "diagnostico", "Diagnóstico executivo")}>
                          <ClipboardList className="w-3.5 h-3.5 mr-2" /> Salvar como Diagnóstico
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuLabel className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">Transformar em</DropdownMenuLabel>
                        <DropdownMenuItem
                          onClick={() => transformLast(
                            "plano",
                            `Transforme a análise anterior em um PLANO DE AÇÃO EXECUTIVO em markdown, com: objetivo, prioridades, ações detalhadas (o quê, quem, quando), indicadores de sucesso e riscos. Formato profissional pronto para exportar.`,
                            "Plano de ação",
                          )}
                        >
                          <Target className="w-3.5 h-3.5 mr-2" /> Plano de ação
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() => transformLast(
                            "plano-30-60-90",
                            `Transforme a análise anterior em um PLANO 30/60/90 DIAS em markdown, com objetivos, entregas e KPIs por fase. Formato executivo.`,
                            "Plano 30/60/90",
                          )}
                        >
                          <Target className="w-3.5 h-3.5 mr-2" /> Plano 30/60/90
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() => transformLast(
                            "checklist",
                            `Transforme a análise anterior em um CHECKLIST OPERACIONAL em markdown (itens com "- [ ]"). Ações práticas, verificáveis, agrupadas por Rotinas / Processos / Pessoas quando fizer sentido.`,
                            "Checklist operacional",
                          )}
                        >
                          <ClipboardList className="w-3.5 h-3.5 mr-2" /> Checklist
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() => transformLast(
                            "playbook",
                            `Transforme a análise anterior em um PLAYBOOK COMERCIAL em markdown: contexto, gatilhos, passos, scripts, objeções e KPIs. Formato pronto para o time comercial usar.`,
                            "Playbook comercial",
                          )}
                        >
                          <BookOpen className="w-3.5 h-3.5 mr-2" /> Playbook
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() => transformLast(
                            "sop",
                            `Transforme a análise anterior em um SOP (Procedimento Operacional Padrão) em markdown com: objetivo, escopo, responsáveis, passos numerados, critérios de aceite e indicadores.`,
                            "SOP",
                          )}
                        >
                          <BookOpen className="w-3.5 h-3.5 mr-2" /> SOP
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() => transformLast(
                            "diagrama",
                            `Gere um DIAGRAMA em markdown com bloco \`\`\`mermaid representando o processo/fluxo discutido acima. Use flowchart TD para fluxo, sequenceDiagram para follow-up/cadência, ou mindmap para mapa mental. Inclua rótulos claros e legíveis. Adicione uma legenda curta em texto abaixo do diagrama.`,
                            "Diagrama",
                          )}
                        >
                          <GitBranch className="w-3.5 h-3.5 mr-2" /> Diagrama (mermaid)
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() => transformLast(
                            "matriz-rpp",
                            `Transforme a análise em uma MATRIZ RPP em markdown: tabela com pilares (Rotinas, Processos, Pessoas), gargalos identificados, ações e responsáveis. Formato executivo.`,
                            "Matriz RPP",
                          )}
                        >
                          <ClipboardList className="w-3.5 h-3.5 mr-2" /> Matriz RPP
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem onClick={() => exportMsgAsPDF(m.content, "Análise MarIA")}>
                          <FileDown className="w-3.5 h-3.5 mr-2" /> Exportar como PDF
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>
              )}
            </div>
          ))}

          {streaming && lastIsUser && (
            <div className="flex justify-start animate-fade-up">
              <div className="px-4 py-3 rounded-2xl rounded-bl-sm panel-glow border border-white/30 flex items-center gap-3 min-w-[280px] relative overflow-hidden">
                <span className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent/60 to-transparent animate-scan" />
                <div className="flex gap-1 items-center">
                  <span className="w-1.5 h-1.5 rounded-full bg-accent animate-live-pulse" />
                  <span className="w-1.5 h-1.5 rounded-full bg-accent/70 animate-live-pulse" style={{ animationDelay: "0.25s" }} />
                  <span className="w-1.5 h-1.5 rounded-full bg-accent/50 animate-live-pulse" style={{ animationDelay: "0.5s" }} />
                </div>
                <span key={thinkingIdx} className="text-xs text-foreground/80 animate-fade-up">
                  {THINKING_PHASES[thinkingIdx % THINKING_PHASES.length]}
                </span>
              </div>
            </div>
          )}

          {/* CTAs de continuidade — só após resposta da assistente */}
          {!streaming && messages.length > 0 && messages[messages.length - 1]?.role === "assistant" && (
            <div className="animate-fade-up pt-1">
              <p className="text-[10px] uppercase tracking-[0.3em] text-foreground/70 mb-2 px-1">Próximo passo executivo</p>
              <div className="flex flex-wrap gap-2">
                {FOLLOWUP_CTAS.map((c) => (
                  <button
                    key={c}
                    onClick={() => send(c)}
                    className="text-xs px-3 py-2 rounded-full border border-white/30 bg-accent/[0.06] text-foreground/90 hover:bg-accent/15 hover:border-white/70 hover:text-glow-blue transition"
                  >
                    {c}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Nav rail — navegar entre respostas da MarIA */}
      {messages.some((m) => m.role === "assistant") && (
        <div className="hidden sm:flex absolute z-30 right-4 top-1/2 -translate-y-1/2 flex-col items-center gap-1.5 p-1.5 rounded-full border border-white/20 bg-background/70 backdrop-blur-sm shadow-[0_0_24px_-8px_hsl(var(--accent)/0.4)]">
          <button
            onClick={jumpToTop}
            title="Ir ao início da conversa"
            className="w-8 h-8 flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-white/10 transition"
          >
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => jumpAssistant("prev")}
            title="Resposta anterior da MarIA"
            className="w-8 h-8 flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-white/10 transition"
          >
            <ChevronUp className="w-4 h-4" />
          </button>
          <div className="w-6 h-px bg-white/20" />
          <button
            onClick={() => jumpAssistant("next")}
            title="Próxima resposta da MarIA"
            className="w-8 h-8 flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-white/10 transition"
          >
            <ChevronDown className="w-4 h-4" />
          </button>
          <button
            onClick={jumpToLatest}
            title="Ir para o final"
            className={`w-8 h-8 flex items-center justify-center rounded-full transition ${
              autoFollow && streaming ? "text-primary bg-primary/15" : "text-muted-foreground hover:text-foreground hover:bg-white/10"
            }`}
          >
            <ArrowDown className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Jump to latest — flutuante centralizado, aparece quando o usuário rolou pra cima */}
      {showJump && (
        <button
          onClick={jumpToLatest}
          className="absolute z-30 bottom-44 sm:bottom-40 left-1/2 -translate-x-1/2 flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-white/50 bg-background/90 text-[10px] uppercase tracking-[0.25em] text-foreground hover:text-glow-blue hover:border-white transition-all duration-200 animate-fade-up shadow-[0_0_24px_-6px_hsl(var(--accent)/0.45)]"
        >
          {streaming ? (
            <>
              <span className="relative flex h-2 w-2">
                <span className="absolute inset-0 rounded-full bg-primary opacity-70 animate-ping" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-primary" />
              </span>
              MarIA respondendo · acompanhar
            </>
          ) : (
            <>
              <ArrowDown className="w-3 h-3" /> Última resposta
            </>
          )}
        </button>
      )}


      {/* Composer */}
      <div className="relative z-20 px-3 sm:px-4 pb-[max(env(safe-area-inset-bottom),12px)] pt-3 bg-gradient-to-t from-background via-background/95 to-transparent border-t border-white/10">
        <AIStatusStrip
          streaming={streaming}
          recording={recording}
          transcribing={transcribing}
          hasMessages={messages.length > 0}
          readingDoc={attachments.length > 0}
          offline={offline}
          uploadOk={uploadOk}
        />
        <div className="max-w-3xl mx-auto">
          {/* Attachment previews */}
          {attachments.length > 0 && (
            <div className="flex gap-2 overflow-x-auto pb-2 mb-2">
              {attachments.map((a) => (
                <div key={a.id} className="relative shrink-0 group">
                  {a.isImage ? (
                    <img src={a.dataUrl} alt={a.name} className="w-16 h-16 rounded-lg object-cover border border-white/40" />
                  ) : (
                    <div className="w-16 h-16 rounded-lg border border-white/40 bg-accent/10 flex flex-col items-center justify-center gap-1 px-1">
                      <FileText className="w-5 h-5 text-foreground" />
                      <span className="text-[8px] text-muted-foreground truncate w-full text-center">{a.name}</span>
                    </div>
                  )}
                  <button onClick={() => removeAttachment(a.id)} className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-destructive text-white flex items-center justify-center shadow">
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Slash-command hints */}
          {input.trim().startsWith("/") && !streaming && (
            <div className="flex gap-1.5 overflow-x-auto pb-2 mb-1.5 scrollbar-thin">
              {SLASH_HINTS
                .filter((s) => s.cmd.startsWith(input.trim().split(/\s/)[0].toLowerCase()))
                .map((s) => (
                  <button
                    key={s.cmd}
                    type="button"
                    onClick={() => setInput(s.cmd + " ")}
                    className="shrink-0 flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-white/30 bg-white/[0.03] hover:bg-white/10 hover:border-white/60 text-[10px] tracking-wide transition"
                    title={s.label}
                  >
                    <Sparkles className="w-3 h-3 text-primary" />
                    <span className="font-mono text-foreground/90">{s.cmd}</span>
                    <span className="text-muted-foreground">· {s.label}</span>
                  </button>
                ))}
            </div>
          )}


          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/*,application/pdf,.pdf,.doc,.docx,.rtf,.odt,.txt,.csv,.tsv,.xls,.xlsx,.xlsm,.xlsb,.ods,.ppt,.pptx,.odp,.md,.json"
            onChange={(e) => handleFiles(e.target.files)}
            className="hidden"
          />


          <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="flex items-end gap-1.5 sm:gap-2">
            {/* Attach */}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={streaming || recording || transcribing}
              title="Anexar print, foto ou documento"
              className="w-11 h-11 sm:w-12 sm:h-12 flex items-center justify-center rounded-full border border-white/40 text-foreground hover:bg-accent/10 hover:border-white transition disabled:opacity-30 shrink-0"
            >
              <Paperclip className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>

            {/* Mic - press & hold */}
            <button
              type="button"
              onMouseDown={startRecording}
              onMouseUp={stopRecording}
              onMouseLeave={stopRecording}
              onTouchStart={(e) => { e.preventDefault(); startRecording(); }}
              onTouchEnd={(e) => { e.preventDefault(); stopRecording(); }}
              disabled={transcribing || streaming}
              title="Segure para gravar áudio"
              className={`relative w-11 h-11 sm:w-12 sm:h-12 flex items-center justify-center rounded-full transition border shrink-0 select-none touch-none ${
                recording
                  ? "bg-destructive text-white border-destructive shadow-[0_0_30px_hsl(0_90%_60%/0.5)] scale-110"
                  : "border-white/40 text-foreground hover:bg-accent/10 hover:border-white"
              } disabled:opacity-30`}
            >
              {transcribing ? <Loader2 className="w-4 h-4 sm:w-5 sm:h-5 animate-spin" /> : recording ? <Square className="w-4 h-4 fill-current" /> : <Mic className="w-4 h-4 sm:w-5 sm:h-5" />}
              {recording && (
                <>
                  <span className="absolute inset-0 rounded-full border-2 border-destructive animate-ping" />
                  <span className="absolute -top-1.5 left-1/2 -translate-x-1/2 bg-destructive text-white text-[9px] px-1.5 py-0.5 rounded-full whitespace-nowrap shadow">
                    {fmtTime(recElapsed)}
                  </span>
                </>
              )}
            </button>

            <div className="flex-1 relative min-w-0">
              <textarea
                ref={textareaRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(input); } }}
                onPaste={onPaste}
                rows={1}
                placeholder={transcribing ? "Transcrevendo áudio..." : attachments.length ? "Descreva o que avaliar..." : DYNAMIC_PLACEHOLDERS[phIdx]}
                disabled={streaming || transcribing}
                className="w-full resize-none bg-input/95  border border-white/30 focus:border-white/80 focus:outline-none focus:ring-2 focus:ring-white/40 rounded-3xl px-4 sm:px-5 py-3.5 sm:py-4 text-sm placeholder:text-muted-foreground/80 transition max-h-32 shadow-[0_0_30px_-12px_hsl(var(--accent)/0.35)]"
              />
              {recording && (
                <div className="absolute inset-0 rounded-3xl border-2 border-destructive/60 bg-destructive/5 flex items-center gap-2 px-4 pointer-events-none animate-pulse">
                  <AudioWaveform className="w-4 h-4 text-destructive" />
                  <span className="text-xs text-destructive font-medium">Gravando... solte para parar</span>
                  <span className="text-xs text-destructive font-mono ml-auto">{fmtTime(recElapsed)}</span>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={!canSend}
              className="w-11 h-11 sm:w-12 sm:h-12 flex items-center justify-center rounded-full bg-primary text-primary-foreground hover:bg-primary-glow disabled:opacity-30 disabled:cursor-not-allowed transition shadow-[var(--shadow-glow-sm)] shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
          <p className="text-center text-[10px] text-muted-foreground mt-2 tracking-wider">
            {recording ? "Solte o botão do microfone para finalizar a gravação" : "Suas conversas são privadas. Apenas o conhecimento da MarIA é compartilhado."}
          </p>
        </div>
      </div>
    </main>
  );
};