// Transcreve áudio (webm/opus base64) para texto via API direta do Google (Gemini)

// Origens permitidas a chamar essa function. Adicione aqui o domínio de produção
// quando a hospedagem do frontend for definida (Vercel/Netlify).
  const ALLOWED_ORIGINS = [
  "http://localhost:8080",
  "http://localhost:8081",
  // "https://seu-dominio-final.com",
];

function buildCorsHeaders(origin: string | null) {
  const allowOrigin = origin && ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Vary": "Origin",
  };
}

Deno.serve(async (req) => {
  const corsHeaders = buildCorsHeaders(req.headers.get("origin"));

  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { audio, mimeType } = await req.json();
    if (!audio) {
      return new Response(JSON.stringify({ error: "audio é obrigatório (base64)" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const GOOGLE_API_KEY = Deno.env.get("GOOGLE_API_KEY");
    if (!GOOGLE_API_KEY) throw new Error("GOOGLE_API_KEY não configurado");

    const mt = mimeType || "audio/webm";

    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.6-flash:generateContent?key=${GOOGLE_API_KEY}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{
              text: "Você é um transcritor profissional de áudio em português brasileiro. Devolva APENAS a transcrição literal, sem comentários, sem aspas, sem prefixos.",
            }],
          },
          contents: [{
            role: "user",
            parts: [
              { text: "Transcreva este áudio em pt-BR." },
              { inline_data: { mime_type: mt, data: audio } },
            ],
          }],
          generationConfig: {
            thinkingConfig: { thinkingLevel: "minimal" },
          },
        }),
      },
    );

    if (!resp.ok) {
      const t = await resp.text();
      console.error("transcribe error:", resp.status, t);
      return new Response(JSON.stringify({ error: "Falha na transcrição" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const data = await resp.json();
    const parts = data.candidates?.[0]?.content?.parts ?? [];
    const text = parts.filter((p: any) => !p.thought && p.text).map((p: any) => p.text).join("").trim();

    return new Response(JSON.stringify({ text }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("voice-transcribe error:", e);
    return new Response(
      JSON.stringify({ error: e instanceof Error ? e.message : "Erro" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});