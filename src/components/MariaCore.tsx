interface MariaCoreProps {
  state: "idle" | "thinking" | "speaking";
}

export const MariaCore = ({ state }: MariaCoreProps) => {
  return (
    <div className="relative w-56 h-56 sm:w-72 sm:h-72 flex items-center justify-center">
      {/* Outer rotating ring */}
      <div className="absolute inset-0 rounded-full border border-white/30 animate-spin-slow">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1 w-2 h-2 rounded-full bg-primary shadow-[0_0_12px_hsl(var(--primary))]" />
        <div className="absolute bottom-0 left-1/2 -translate-x-1/2 translate-y-1 w-1.5 h-1.5 rounded-full bg-primary/70" />
      </div>

      {/* Inner reverse ring */}
      <div className="absolute inset-6 rounded-full border border-white/20 animate-spin-reverse">
        <div className="absolute top-1/2 left-0 -translate-y-1/2 -translate-x-1 w-1.5 h-1.5 rounded-full bg-primary/80" />
      </div>

      {/* Glow halo */}
      <div
        className={`absolute inset-10 rounded-full ${
          state === "thinking" ? "animate-pulse-core" : ""
        }`}
        style={{ background: "var(--gradient-core)" }}
      />

      {/* Core sphere */}
      <div className="relative w-32 h-32 sm:w-40 sm:h-40 rounded-full bg-background/60 border border-white/60 flex items-center justify-center "
        style={{ boxShadow: "var(--shadow-core)" }}
      >
        <div className="absolute inset-2 rounded-full bg-gradient-to-br from-primary/20 via-transparent to-primary/10" />
        <span className="font-display font-black text-2xl sm:text-3xl text-glow tracking-widest text-primary-foreground/95 z-10">
          MarIA
        </span>
        {/* Scan line */}
        <div className="absolute inset-2 rounded-full overflow-hidden">
          <div className="absolute inset-x-0 h-px bg-gradient-to-r from-transparent via-primary to-transparent animate-scan" />
        </div>
      </div>

      {/* Status label */}
      <div className="absolute -bottom-8 left-1/2 -translate-x-1/2 text-xs font-display tracking-[0.3em] uppercase text-primary/80 whitespace-nowrap">
        {state === "thinking" ? "● Analisando" : state === "speaking" ? "● Respondendo" : "● Online"}
      </div>
    </div>
  );
};
