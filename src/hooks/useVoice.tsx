import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Voz nativa do browser — STT (Web Speech API) + TTS (SpeechSynthesis).
 * Expõe um AnalyserNode quando o mic está ativo, para visualização.
 */

type VoiceState = "idle" | "listening" | "speaking";

export const useVoice = (opts: {
  onTranscript?: (text: string) => void;
  lang?: string;
}) => {
  const { onTranscript, lang = "pt-BR" } = opts;

  const [state, setState] = useState<VoiceState>("idle");
  const [interim, setInterim] = useState("");
  const [supported, setSupported] = useState({ stt: false, tts: false });
  const [audioLevel, setAudioLevel] = useState(0);
  const analyserRef = useRef<AnalyserNode | null>(null);

  const recogRef = useRef<any>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const ttsAnalyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number>();

  useEffect(() => {
    const SR =
      (window as any).SpeechRecognition ||
      (window as any).webkitSpeechRecognition;
    setSupported({
      stt: !!SR,
      tts: typeof window !== "undefined" && "speechSynthesis" in window,
    });
  }, []);

  const tickLevel = useCallback(() => {
    const a = analyserRef.current;
    if (!a) return;
    const data = new Uint8Array(a.frequencyBinCount);
    a.getByteFrequencyData(data);
    let sum = 0;
    for (let i = 0; i < data.length; i++) sum += data[i];
    setAudioLevel(Math.min(1, sum / data.length / 128));
    rafRef.current = requestAnimationFrame(tickLevel);
  }, []);

  const startListening = useCallback(async () => {
    const SR =
      (window as any).SpeechRecognition ||
      (window as any).webkitSpeechRecognition;
    if (!SR) return;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      audioCtxRef.current = ctx;
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      analyserRef.current = analyser;
      tickLevel();
    } catch (e) {
      console.warn("Mic permission denied", e);
    }

    const r = new SR();
    r.lang = lang;
    r.continuous = false;
    r.interimResults = true;
    r.onresult = (ev: any) => {
      let finalText = "";
      let inter = "";
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const res = ev.results[i];
        if (res.isFinal) finalText += res[0].transcript;
        else inter += res[0].transcript;
      }
      if (inter) setInterim(inter);
      if (finalText && onTranscript) onTranscript(finalText.trim());
    };
    r.onend = () => {
      setInterim("");
      setState("idle");
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      audioCtxRef.current?.close();
      audioCtxRef.current = null;
      analyserRef.current = null;
      setAudioLevel(0);
    };
    r.onerror = () => {
      setState("idle");
    };
    recogRef.current = r;
    setState("listening");
    r.start();
  }, [lang, onTranscript, tickLevel]);

  const stopListening = useCallback(() => {
    recogRef.current?.stop();
  }, []);

  // ------- TTS (dinâmico, por frase, com prosódia variável) -------
  const queueRef = useRef<SpeechSynthesisUtterance[]>([]);
  const cancelledRef = useRef(false);

  const pickVoice = useCallback(() => {
    if (!("speechSynthesis" in window)) return null;
    const voices = window.speechSynthesis.getVoices();
    const pt = voices.filter((v) => v.lang?.toLowerCase().startsWith("pt"));
    // Preferência: Google pt-BR feminina > Microsoft Maria/Francisca > qualquer feminina pt > qualquer pt
    const pref =
      pt.find((v) => /google/i.test(v.name) && /pt-br/i.test(v.lang) && /female|feminin/i.test(v.name)) ||
      pt.find((v) => /google/i.test(v.name) && /pt-br/i.test(v.lang)) ||
      pt.find((v) => /maria|francisca|luciana|fernanda|camila|vitoria|helo[ií]sa/i.test(v.name)) ||
      pt.find((v) => /pt-br/i.test(v.lang)) ||
      pt[0];
    return pref || null;
  }, []);

  const splitIntoChunks = (text: string): string[] => {
    // Quebra por sentença mantendo a pontuação para variar prosódia
    const cleaned = text
      .replace(/```[\s\S]*?```/g, " ")
      .replace(/[#*_`>]/g, "")
      .replace(/[🎯📉⚡✅❌👉•·]/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!cleaned) return [];
    const parts = cleaned.match(/[^.!?…]+[.!?…]+|[^.!?…]+$/g) || [cleaned];
    // Junta sentenças muito curtas com a próxima para fluir melhor
    const out: string[] = [];
    for (const p of parts) {
      const s = p.trim();
      if (!s) continue;
      if (out.length && out[out.length - 1].length < 24) out[out.length - 1] += " " + s;
      else out.push(s);
    }
    return out;
  };

  const speak = useCallback(
    (text: string, onEnd?: () => void) => {
      if (!("speechSynthesis" in window) || !text.trim()) {
        onEnd?.();
        return;
      }
      window.speechSynthesis.cancel();
      cancelledRef.current = false;
      queueRef.current = [];

      const voice = pickVoice();
      const chunks = splitIntoChunks(text);
      if (chunks.length === 0) { onEnd?.(); return; }

      setState("speaking");

      // Pulso sintético com "respiração" + ataque por sílaba
      let alive = true;
      let baseLevel = 0.35;
      const pulse = () => {
        if (!alive) return;
        const t = performance.now() / 1000;
        // Combina onda lenta (respiração) + onda rápida (sílabas) + ruído leve
        const breath = (Math.sin(t * 1.3) + 1) / 2;          // 0..1
        const syllable = Math.abs(Math.sin(t * 11)) ** 1.5;  // picos rápidos
        const noise = Math.random() * 0.08;
        const lvl = Math.min(1, baseLevel * 0.5 + breath * 0.25 + syllable * 0.55 + noise);
        setAudioLevel(lvl);
        rafRef.current = requestAnimationFrame(pulse);
      };
      pulse();

      chunks.forEach((chunk, i) => {
        const u = new SpeechSynthesisUtterance(chunk);
        u.lang = lang;
        if (voice) u.voice = voice;

        // Prosódia variável: mais grave/lenta em frases longas, mais rápida em curtas,
        // sobe levemente em "?" e cai em "."
        const len = chunk.length;
        const ends = chunk.slice(-1);
        const baseRate = len > 90 ? 1.0 : len > 40 ? 1.08 : 1.15;
        const basePitch = ends === "?" ? 1.18 : ends === "!" ? 1.12 : 1.02;
        // pequena variação aleatória para soar humano
        u.rate = Math.max(0.85, Math.min(1.3, baseRate + (Math.random() - 0.5) * 0.06));
        u.pitch = Math.max(0.8, Math.min(1.4, basePitch + (Math.random() - 0.5) * 0.08));
        u.volume = 1;

        u.onstart = () => {
          baseLevel = 0.45 + Math.random() * 0.2;
        };
        u.onend = () => {
          if (i === chunks.length - 1) {
            alive = false;
            if (rafRef.current) cancelAnimationFrame(rafRef.current);
            setAudioLevel(0);
            setState("idle");
            onEnd?.();
          }
        };
        u.onerror = () => {
          if (i === chunks.length - 1) {
            alive = false;
            if (rafRef.current) cancelAnimationFrame(rafRef.current);
            setAudioLevel(0);
            setState("idle");
            onEnd?.();
          }
        };
        queueRef.current.push(u);
        window.speechSynthesis.speak(u);
      });
    },
    [lang, pickVoice]
  );

  const stopSpeaking = useCallback(() => {
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    setState("idle");
    setAudioLevel(0);
  }, []);

  // load voices
  useEffect(() => {
    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.getVoices();
    window.speechSynthesis.onvoiceschanged = () => {
      window.speechSynthesis.getVoices();
    };
  }, []);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      audioCtxRef.current?.close();
      window.speechSynthesis?.cancel();
    };
  }, []);

  return {
    state,
    interim,
    supported,
    audioLevel,
    analyser: analyserRef.current,
    startListening,
    stopListening,
    speak,
    stopSpeaking,
  };
};
