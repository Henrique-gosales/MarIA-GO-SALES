import { Activity, Brain, Mic, Sparkles, Waves, FileSearch, WifiOff, CheckCircle2, AlertTriangle } from "lucide-react";

type Props = {
  streaming: boolean;
  recording: boolean;
  transcribing: boolean;
  hasMessages: boolean;
  readingDoc?: boolean;
  offline?: boolean;
  uploadOk?: boolean;
  errored?: boolean;
};

export const AIStatusStrip = ({ streaming, recording, transcribing, hasMessages, readingDoc, offline, uploadOk, errored }: Props) => {
  let label = hasMessages ? "Sessão executiva ativa" : "MarIA pronta · aguardando seu cenário";
  let Icon: any = hasMessages ? Activity : Sparkles;
  let tone = "accent";

  if (offline)        { label = "Sem conexão · aguardando internet"; Icon = WifiOff; tone = "destructive"; }
  else if (errored)   { label = "Algo falhou · tentando novamente"; Icon = AlertTriangle; tone = "destructive"; }
  else if (recording) { label = "Captando voz · análise em tempo real"; Icon = Mic; tone = "destructive"; }
  else if (transcribing) { label = "Transcrevendo e interpretando intenção…"; Icon = Waves; tone = "primary"; }
  else if (readingDoc && streaming) { label = "Lendo o documento e extraindo o essencial…"; Icon = FileSearch; tone = "primary"; }
  else if (streaming) { label = "Analisando pela ótica RPP · estruturando a recomendação"; Icon = Brain; tone = "primary"; }
  else if (uploadOk)  { label = "Upload concluído · anexos prontos para análise"; Icon = CheckCircle2; tone = "accent"; }

  const ring =
    tone === "destructive" ? "border-destructive/40 bg-destructive/10 text-destructive" :
    tone === "primary" ? "border-white/35 bg-primary/[0.06] text-primary" :
    "border-white/30 bg-accent/[0.04] text-foreground";

  const dot =
    tone === "destructive" ? "bg-destructive" :
    tone === "primary" ? "bg-primary" :
    "bg-accent";

  return (
    <div className="max-w-3xl mx-auto mb-2 px-1">
      <div className={`flex items-center gap-2.5 px-3 py-1.5 rounded-full border  ${ring} transition-all duration-300`}>
        <span className="relative flex h-2 w-2">
          {(streaming || recording || transcribing) && (
            <span className={`absolute inset-0 rounded-full ${dot} opacity-60 animate-ping`} />
          )}
          <span className={`relative inline-flex h-2 w-2 rounded-full ${dot}`} />
        </span>
        <Icon className="w-3.5 h-3.5 shrink-0" />
        <span className="text-[10px] sm:text-[11px] uppercase tracking-[0.22em] font-medium truncate">{label}</span>
        <span className="ml-auto hidden sm:inline text-[9px] tracking-[0.3em] uppercase opacity-60">Go Sales AI OS</span>
      </div>
    </div>
  );
};
