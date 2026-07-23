import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Target, Layers, TrendingUp, AlertCircle, ClipboardCheck, ArrowRight, Compass } from "lucide-react";
import { Mermaid } from "./Mermaid";

const EXEC_BLOCKS: { match: RegExp; icon: any; tone: string }[] = [
  { match: /diagn(ó|o)stico/i,             icon: Compass,         tone: "text-primary" },
  { match: /leitura\s*rpp|rpp/i,           icon: Layers,          tone: "text-primary" },
  { match: /impacto|financeiro|receita/i,  icon: TrendingUp,      tone: "text-accent" },
  { match: /causa|gargalo|risco/i,         icon: AlertCircle,     tone: "text-destructive" },
  { match: /recomenda(ç|c)(ão|oes|ões)/i,  icon: ClipboardCheck,  tone: "text-accent" },
  { match: /plano de a(ç|c)(ão|ao)/i,      icon: Target,          tone: "text-primary" },
  { match: /pr(ó|o)ximo passo/i,           icon: ArrowRight,      tone: "text-accent" },
];

const asText = (children: any): string => {
  if (children == null) return "";
  if (typeof children === "string") return children;
  if (Array.isArray(children)) return children.map(asText).join("");
  if (children.props?.children) return asText(children.props.children);
  return "";
};

const ExecHeading = ({ level, children }: { level: 2 | 3; children: any }) => {
  const text = asText(children).trim();
  const match = EXEC_BLOCKS.find((b) => b.match.test(text));
  if (!match) {
    return level === 2
      ? <h2>{children}</h2>
      : <h3>{children}</h3>;
  }
  const Icon = match.icon;
  return (
    <div className="not-prose mt-6 mb-2 flex items-center gap-2 pl-3 border-l-2 border-white/40">
      <Icon className={`w-3.5 h-3.5 ${match.tone}`} />
      <span className="font-display text-[11px] tracking-[0.24em] uppercase text-foreground/85">
        {text}
      </span>
    </div>
  );
};

export const MarkdownMessage = ({ content }: { content: string }) => {
  return (
    <div className="prose prose-invert max-w-none prose-sm
      prose-headings:font-display prose-headings:tracking-wide prose-headings:text-foreground
      prose-h1:text-base prose-h1:mt-5 prose-h1:mb-2
      prose-h2:text-sm prose-h2:mt-5 prose-h2:mb-2
      prose-h3:text-[11px] prose-h3:uppercase prose-h3:tracking-[0.22em] prose-h3:text-foreground/70 prose-h3:mt-4 prose-h3:mb-1.5
      prose-p:text-foreground/90 prose-p:leading-[1.75] prose-p:my-3
      prose-strong:text-foreground prose-strong:font-semibold
      prose-ul:my-3 prose-ol:my-3 prose-li:my-1
      prose-li:marker:text-foreground/50
      prose-table:border prose-table:border-white/20 prose-table:rounded-md prose-table:overflow-hidden
      prose-th:bg-white/5 prose-th:text-foreground prose-th:font-display prose-th:tracking-wider prose-th:text-[10px] prose-th:uppercase prose-th:px-3 prose-th:py-2
      prose-td:px-3 prose-td:py-2 prose-td:border-t prose-td:border-white/10 prose-td:text-xs
      prose-code:text-foreground prose-code:bg-white/10 prose-code:px-1.5 prose-code:py-0.5 prose-code:rounded prose-code:before:content-none prose-code:after:content-none
      prose-hr:border-white/15 prose-hr:my-6
      prose-blockquote:border-l-2 prose-blockquote:border-white/30 prose-blockquote:text-foreground/80 prose-blockquote:not-italic
      ">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h2: ({ children }: any) => <ExecHeading level={2}>{children}</ExecHeading>,
          h3: ({ children }: any) => <ExecHeading level={3}>{children}</ExecHeading>,
          code({ className, children, ...props }: any) {
            const match = /language-(\w+)/.exec(className || "");
            const lang = match?.[1];
            const code = String(children).replace(/\n$/, "");
            if (lang === "mermaid") return <Mermaid code={code} />;
            const inline = !match;
            if (inline) return <code className={className} {...props}>{children}</code>;
            return (
              <pre className="bg-black/60 border border-white/20 rounded-md p-3 overflow-auto text-xs">
                <code>{code}</code>
              </pre>
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
};
