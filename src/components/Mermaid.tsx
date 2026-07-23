import { useEffect, useRef, useState } from "react";
import mermaid from "mermaid";

let initialized = false;
function ensureInit() {
  if (initialized) return;
  mermaid.initialize({
    startOnLoad: false,
    theme: "dark",
    securityLevel: "loose",
    suppressErrorRendering: true,
    fontFamily: "Inter, sans-serif",
    themeVariables: {
      background: "transparent",
      primaryColor: "#1a1300",
      primaryTextColor: "#fde68a",
      primaryBorderColor: "#f5b400",
      lineColor: "#f5b400",
      secondaryColor: "#2a1f00",
      tertiaryColor: "#0a0a0a",
      mainBkg: "#1a1300",
      nodeBorder: "#f5b400",
      clusterBkg: "#0f0a00",
      clusterBorder: "#f5b400",
      titleColor: "#fde68a",
      edgeLabelBackground: "#0a0a0a",
      textColor: "#fde68a",
    },
  });
  initialized = true;
}

export const Mermaid = ({ code }: { code: string }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const idRef = useRef(`mmd-${Math.random().toString(36).slice(2, 9)}`);

  // Sanitiza saídas comuns de LLM: remove cercas ```mermaid, espaços extras,
  // aspas curvas, e linhas vazias no início/fim.
  const sanitize = (raw: string) => {
    let s = raw.trim();
    s = s.replace(/^```(?:mermaid)?\s*/i, "").replace(/```$/, "").trim();
    s = s.replace(/[“”]/g, '"').replace(/[‘’]/g, "'");
    return s;
  };

  useEffect(() => {
    ensureInit();
    let cancelled = false;
    const clean = sanitize(code);
    (async () => {
      try {
        await mermaid.parse(clean);
        const { svg } = await mermaid.render(idRef.current, clean);
        if (!cancelled && ref.current) {
          ref.current.innerHTML = svg;
          setError(null);
        }
      } catch (e: any) {
        if (!cancelled) {
          if (ref.current) ref.current.innerHTML = "";
          setError(e?.message || "Diagrama inválido");
        }
      }
    })();
    return () => { cancelled = true; };
  }, [code]);

  if (error) {
    return (
      <details className="my-3 rounded-lg border border-white/20 bg-black/40 p-3 text-xs">
        <summary className="cursor-pointer text-foreground/70 select-none">
          Diagrama indisponível — ver código
        </summary>
        <pre className="mt-2 overflow-auto text-[11px] text-foreground/80 whitespace-pre-wrap">{code}</pre>
      </details>
    );
  }

  return (
    <div className="my-3 w-full overflow-x-auto rounded-lg border border-white/25 bg-black/40 p-4">
      <div ref={ref} className="flex justify-center [&_svg]:max-w-full [&_svg]:h-auto" />
    </div>
  );
};
