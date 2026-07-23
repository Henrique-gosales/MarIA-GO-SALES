import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { MariaAvatar } from "@/components/MariaAvatar";

export default function ResetPassword() {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    // O link do email loga a sessão automaticamente (fluxo de recovery do Supabase).
    // Só liberamos o formulário quando existir uma sessão válida.
    supabase.auth.getSession().then(({ data }) => {
      setReady(!!data.session);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) setReady(true);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 6) { toast.error("Senha deve ter ao menos 6 caracteres."); return; }
    if (password !== confirm) { toast.error("As senhas não coincidem."); return; }
    setBusy(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      toast.success("Senha atualizada com sucesso.");
      navigate("/", { replace: true });
    } catch (err: any) {
      toast.error(err?.message ?? "Falha ao atualizar a senha.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="relative min-h-screen w-full overflow-hidden flex items-center justify-center px-4 py-10">
      <div className="absolute inset-0 grid-bg opacity-40 pointer-events-none" />
      <div className="absolute -top-40 left-1/2 -translate-x-1/2 w-[700px] h-[700px] rounded-full opacity-30 pointer-events-none blur-3xl"
        style={{ background: "var(--gradient-core)" }} />

      <div className="relative z-10 w-full max-w-md flex flex-col items-center gap-6">
        <MariaAvatar state="idle" size="lg" />
        <div className="text-center">
          <h1 className="font-display text-3xl tracking-wider aurora-text">MarIA</h1>
          <p className="text-xs tracking-[0.3em] uppercase text-muted-foreground mt-1">Definir nova senha</p>
        </div>

        <div className="w-full panel-glow rounded-2xl border border-white/25 p-6 sm:p-7">
          {!ready ? (
            <p className="text-xs text-muted-foreground text-center py-4">
              Validando o link de recuperação...
            </p>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <label className="block text-[10px] font-display tracking-[0.2em] uppercase text-muted-foreground mb-1.5">
                  Nova senha
                </label>
                <input type="password" value={password} onChange={(e) => setPassword(e.target.value)}
                  required minLength={6}
                  className="w-full bg-input/60 border border-border focus:border-white/60 focus:outline-none focus:ring-1 focus:ring-white/30 rounded-xl px-4 py-2.5 text-sm transition" />
              </div>
              <div>
                <label className="block text-[10px] font-display tracking-[0.2em] uppercase text-muted-foreground mb-1.5">
                  Confirmar nova senha
                </label>
                <input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)}
                  required minLength={6}
                  className="w-full bg-input/60 border border-border focus:border-white/60 focus:outline-none focus:ring-1 focus:ring-white/30 rounded-xl px-4 py-2.5 text-sm transition" />
              </div>
              <button type="submit" disabled={busy}
                className="w-full mt-2 px-4 py-3 rounded-xl bg-primary text-primary-foreground font-display tracking-widest text-sm uppercase hover:bg-primary-glow disabled:opacity-50 transition shadow-[var(--shadow-glow-sm)]">
                {busy ? "Salvando..." : "Salvar nova senha"}
              </button>
            </form>
          )}
        </div>
      </div>
    </main>
  );
}
