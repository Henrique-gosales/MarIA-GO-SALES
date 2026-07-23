// MarIA Memorize — extrai 1-3 fatos-chave da conversa recente e
// faz upsert em public.user_memory (privado por usuário, RLS aplicada).

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

type MemoryFact = { key: string; value: string };
type IncomingMessage = { role?: string; content?: unknown };

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const GEMINI_MODEL = "gemini-3.5-flash-lite"; // rápido/barato, equivalente ao Haiku

const SYSTEM = `Você extrai fatos COMERCIAIS persistentes sobre o usuário a partir de uma conversa. Retorne ESTRITAMENTE via tool call.

Regras:
- Foco apenas em fatos úteis para futuras consultorias de venda: empresa, segmento, ticket médio, tamanho de time, gargalos recorrentes, metas, ferramentas usadas (CRM), funil, preferências de cadência.
- NUNCA capture dados pessoais sensíveis (CPF, endereço, política, religião, saúde).
- Cada fato tem uma "key" curta em snake_case (ex: ticket_medio, tamanho_time, principal_gargalo, crm_em_uso, meta_mensal).
- "value" é uma frase curta e factual em português.
- Se nada relevante novo apareceu, retorne lista vazia.
- Máximo 3 fatos por chamada. Priorize o mais novo/importante.`;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

const decodeUserIdFromAuthHeader = (authHeader: string) => {
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  const payloadPart = token.split(".")[1];
  if (!payloadPart) return null;

  try {
    const base64 = payloadPart.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
    const payload = JSON.parse(atob(padded));
    return typeof payload?.sub === "string" ? payload.sub : null;
  } catch {
    return null;
  }
};

const normalizeMessages = (messages: IncomingMessage[]) =>
  messages
    .filter((m) => typeof m?.content === "string" && m.content.trim())
    .slice(-6)
    .map((m) => `${String(m.role || "user").toUpperCase()}: ${(m.content as string).slice(0, 1200)}`)
    .join("\n\n")
    .slice(-3000);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    let body: { messages?: IncomingMessage[] } = {};
    try {
      body = await req.json();
    } catch {
      return json({ ok: true, saved: 0, skipped: "invalid_json" });
    }

    if (!Array.isArray(body.messages) || body.messages.length === 0) {
      return json({ ok: true, saved: 0 });
    }

    const transcript = normalizeMessages(body.messages);
    if (!transcript) return json({ ok: true, saved: 0 });

    const authHeader = req.headers.get("Authorization") ?? "";
    const userId = decodeUserIdFromAuthHeader(authHeader);
    if (!userId) return json({ error: "unauthorized" }, 401);

    const runMemoryExtraction = async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));

      const GOOGLE_API_KEY = Deno.env.get("GOOGLE_API_KEY");
      const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
      const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY");
      if (!GOOGLE_API_KEY || !SUPABASE_URL || !SUPABASE_ANON_KEY) {
        console.error("memorize skipped: missing environment");
        return;
      }

      const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        global: { headers: { Authorization: authHeader } },
        auth: { persistSession: false, autoRefreshToken: false },
      });

      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort("memorize_ai_timeout"), 12_000);

      try {
        const aiResp = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GOOGLE_API_KEY}`,
          {
            method: "POST",
            signal: controller.signal,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: SYSTEM }] },
              contents: [
                { role: "user", parts: [{ text: `Conversa recente:\n\n${transcript}\n\nExtraia os fatos.` }] },
              ],
              generationConfig: { temperature: 0.1, maxOutputTokens: 450 },
              tools: [{
                functionDeclarations: [{
                  name: "save_memory",
                  description: "Salva fatos comerciais persistentes do usuário.",
                  parameters: {
                    type: "OBJECT",
                    properties: {
                      facts: {
                        type: "ARRAY",
                        items: {
                          type: "OBJECT",
                          properties: {
                            key: { type: "STRING" },
                            value: { type: "STRING" },
                          },
                          required: ["key", "value"],
                        },
                      },
                    },
                    required: ["facts"],
                  },
                }],
              }],
              toolConfig: {
                functionCallingConfig: { mode: "ANY", allowedFunctionNames: ["save_memory"] },
              },
            }),
          }
        );

        if (!aiResp.ok) {
          console.error("memorize ai error", aiResp.status, await aiResp.text());
          return;
        }

        const data = await aiResp.json();
        const parts = data?.candidates?.[0]?.content?.parts ?? [];
        const call = parts.find((p: any) => p.functionCall?.name === "save_memory");
        let facts: MemoryFact[] = [];
        if (call?.functionCall?.args) {
          facts = Array.isArray(call.functionCall.args.facts) ? call.functionCall.args.facts : [];
        }

        const rows = facts
          .filter((f) => f.key && f.value)
          .slice(0, 3)
          .map((f) => ({
            user_id: userId,
            key: f.key.toLowerCase().replace(/[^a-z0-9_]/g, "_").slice(0, 60),
            value: f.value.slice(0, 500),
            updated_at: new Date().toISOString(),
          }));

        if (rows.length) {
          const { error } = await supabase.from("user_memory").upsert(rows, { onConflict: "user_id,key" });
          if (error) console.error("upsert memory error", error);
        }
      } catch (err) {
        console.error("memorize background error", err);
      } finally {
        clearTimeout(timeoutId);
      }
    };

    // @ts-ignore EdgeRuntime is provided by the edge runtime
    if (typeof EdgeRuntime !== "undefined" && EdgeRuntime?.waitUntil) {
      // @ts-ignore
      EdgeRuntime.waitUntil(runMemoryExtraction());
    }

    return json({ ok: true, queued: true }, 202);
  } catch (e) {
    console.error("memorize error", e);
    return json({ ok: false, skipped: "memorize_failed" });
  }
});