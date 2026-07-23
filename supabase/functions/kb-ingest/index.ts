// kb-ingest — admin uploads documents/images; AI extracts knowledge → knowledge_base
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const GEMINI_MODEL = "gemini-3.6-flash"; // ajuste aqui se quiser trocar o modelo

const SYSTEM = `Você extrai conhecimento comercial útil para a MarIA (consultora de vendas Go Sales).
Receberá um documento, foto ou print enviado por um administrador.
Sua tarefa: ler tudo, extrair APENAS o conteúdo relevante para vendas/comercial/RPP (Rotinas, Processos, Pessoas), e devolver de forma organizada.

Regras:
- Ignore ruído, cabeçalhos repetidos, marcas d'água.
- Preserve números, métricas, fórmulas, tabelas (em markdown), processos, scripts e regras de negócio.
- Se for print de conversa/CRM, resuma o aprendizado prático.
- Português brasileiro. Sem emojis. Sem floreios.
- Se o conteúdo NÃO tiver nada útil para vendas, retorne title vazio e content vazio.`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const GOOGLE_API_KEY = Deno.env.get("GOOGLE_API_KEY");
    if (!GOOGLE_API_KEY) throw new Error("GOOGLE_API_KEY ausente");
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
    const authHeader = req.headers.get("Authorization") ?? "";
    const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return new Response(JSON.stringify({ error: "Não autenticado" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });

    const { data: roleRow } = await supabase.from("user_roles").select("role").eq("user_id", user.id).eq("role", "admin").maybeSingle();
    if (!roleRow) return new Response(JSON.stringify({ error: "Apenas admin" }), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });

    const body = await req.json();
    const { filename, mimeType, dataBase64, textContent, category, priority, hint } = body || {};
    if (!filename) return new Response(JSON.stringify({ error: "filename obrigatório" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });

    const isImage = typeof mimeType === "string" && mimeType.startsWith("image/");
    const isPdf = mimeType === "application/pdf" || /\.pdf$/i.test(filename);
    const isDocx = mimeType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" || /\.docx$/i.test(filename);

    let extractedText = textContent as string | undefined;

    if (!extractedText && dataBase64 && (isPdf || isDocx)) {
      try {
        const bin = Uint8Array.from(atob(dataBase64), (c) => c.charCodeAt(0));
        if (isPdf) {
          const { extractText, getDocumentProxy } = await import("https://esm.sh/unpdf@0.12.1");
          const pdf = await getDocumentProxy(bin);
          const { text } = await extractText(pdf, { mergePages: true });
          extractedText = Array.isArray(text) ? text.join("\n\n") : String(text || "");
        } else if (isDocx) {
          const mammoth = (await import("https://esm.sh/mammoth@1.8.0?bundle")).default;
          const { value } = await mammoth.extractRawText({ arrayBuffer: bin.buffer });
          extractedText = value;
        }
      } catch (e) {
        console.error("extract error", e);
        return new Response(JSON.stringify({ error: `Falha ao ler ${isPdf ? "PDF" : "DOCX"}: ${e instanceof Error ? e.message : "erro"}` }), { status: 422, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      if (!extractedText || !extractedText.trim()) {
        return new Response(JSON.stringify({ error: "Não foi possível extrair texto. PDF pode ser escaneado — tire prints das páginas." }), { status: 422, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
    }

    // Monta as "parts" no formato do Gemini
    const userParts: any[] = [];
    if (hint) userParts.push({ text: `Contexto fornecido pelo admin: ${hint}` });
    userParts.push({ text: `Arquivo: ${filename} (${mimeType || "tipo desconhecido"}). Extraia o conhecimento comercial e devolva no formato pedido.` });

    if (isImage && dataBase64) {
      userParts.push({ inlineData: { mimeType, data: dataBase64 } });
    } else if (extractedText) {
      userParts.push({ text: `\n\n=== CONTEÚDO DO ARQUIVO ===\n${extractedText.slice(0, 200_000)}` });
    } else {
      return new Response(JSON.stringify({ error: "Envie imagem, PDF, DOCX ou texto." }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const aiResp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GOOGLE_API_KEY}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM }] },
          contents: [{ role: "user", parts: userParts }],
          tools: [{
            functionDeclarations: [{
              name: "save_knowledge",
              description: "Salva o conhecimento extraído na base da MarIA",
              parameters: {
                type: "OBJECT",
                properties: {
                  title: { type: "STRING", description: "Título curto e descritivo (máx 80 chars). Vazio se nada útil." },
                  category: { type: "STRING", description: "Categoria: Funil, Prospecção, Follow-up, Pessoas, Processos, Rotinas, CRM, Métricas, Geral." },
                  content: { type: "STRING", description: "Conhecimento extraído em markdown rico, pronto para alimentar a IA. Vazio se nada útil." },
                },
                required: ["title", "category", "content"],
              },
            }],
          }],
          toolConfig: {
            functionCallingConfig: { mode: "ANY", allowedFunctionNames: ["save_knowledge"] },
          },
        }),
      }
    );

    if (!aiResp.ok) {
      const t = await aiResp.text();
      console.error("AI error", aiResp.status, t);
      if (aiResp.status === 429) return new Response(JSON.stringify({ error: "Limite de IA atingido. Tente em instantes." }), { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      return new Response(JSON.stringify({ error: "Falha na IA" }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const aiData = await aiResp.json();
    const parts = aiData?.candidates?.[0]?.content?.parts ?? [];
    const call = parts.find((p: any) => p.functionCall?.name === "save_knowledge");
    if (!call) return new Response(JSON.stringify({ error: "Sem extração" }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });

    const args = call.functionCall.args || {};
    const title = (args.title || "").trim();
    const content = (args.content || "").trim();
    if (!title || !content) {
      return new Response(JSON.stringify({ error: "Nenhum conteúdo comercial relevante encontrado neste arquivo." }), { status: 422, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const finalTitle = `${title} (${filename})`.slice(0, 200);
    const finalCategory = category || args.category || "Geral";

    const { data: inserted, error } = await supabase
      .from("knowledge_base")
      .insert({
        title: finalTitle,
        content,
        category: finalCategory,
        priority: typeof priority === "number" ? priority : 0,
        active: true,
        created_by: user.id,
      })
      .select("id,title,content,category,active,priority")
      .single();

    if (error) {
      console.error("insert err", error);
      return new Response(JSON.stringify({ error: error.message }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    return new Response(JSON.stringify({ ok: true, item: inserted }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (e) {
    console.error("kb-ingest", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Erro" }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});