import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { toast } from "sonner";
import { MariaAvatar } from "@/components/MariaAvatar";

type Mode = "login" | "signup" | "forgot";

export default function Auth() {
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  const [mode, setMode] = useState<Mode>("login");
  const [busy, setBusy] = useState(false);

  // login
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  // signup extras
  const [fullName, setFullName] = useState("");
  const [company, setCompany] = useState("");
  const [phone, setPhone] = useState("");
  const [roleTitle, setRoleTitle] = useState("");

  useEffect(() => {
    if (!loading && user) navigate("/", { replace: true });
  }, [user, loading, navigate]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw error;
      toast.success("Bem-vindo. MarIA online.");
      navigate("/", { replace: true });
    } catch (err: any) {
      const msg = err?.message ?? "Falha no acesso.";
      if (msg.toLowerCase().includes("invalid login")) toast.error("Email ou senha incorretos. Se você acabou de se cadastrar, aguarde a aprovação do administrador.");
      else toast.error(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw error;
      toast.success("Se esse email existir, enviamos um link de recuperação.");
      setMode("login");
    } catch (err: any) {
      toast.error(err?.message ?? "Falha ao enviar o email de recuperação.");
    } finally {
      setBusy(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 6) { toast.error("Senha deve ter ao menos 6 caracteres."); return; }
    if (!fullName.trim()) { toast.error("Informe seu nome."); return; }
    setBusy(true);
    try {
      const { error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo: `${window.location.origin}/`,
          data: {
            full_name: fullName.trim(),
            company: company.trim(),
            role_title: roleTitle.trim(),
            phone: phone.trim(),
          },
        },
      });
      if (error) throw error;
      // sign out immediately — user must wait for admin approval
      await supabase.auth.signOut();
      toast.success("Cadastro enviado! Aguarde a aprovação do administrador.");
      setMode("login");
      setPassword("");
    } catch (err: any) {
      const msg = err?.message ?? "Falha no cadastro.";
      if (msg.toLowerCase().includes("already registered") || msg.toLowerCase().includes("already been registered"))
        toast.error("Este email já está cadastrado.");
      else toast.error(msg);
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
          <p className="text-xs tracking-[0.3em] uppercase text-muted-foreground mt-1">Go Sales · Sales Intelligence</p>
        </div>

        <div className="w-full panel-glow rounded-2xl border border-white/25 p-6 sm:p-7">
          <div className="flex gap-1 mb-5 p-1 bg-input/40 rounded-xl border border-border">
            <TabBtn active={mode === "login"} onClick={() => setMode("login")}>Entrar</TabBtn>
            <TabBtn active={mode === "signup"} onClick={() => setMode("signup")}>Criar cadastro</TabBtn>
          </div>

          {mode === "login" ? (
            <form onSubmit={handleLogin} className="space-y-3">
              <Field label="Email" type="email" value={email} onChange={setEmail} required />
              <Field label="Senha" type="password" value={password} onChange={setPassword} required minLength={6} />
              <button type="submit" disabled={busy}
                className="w-full mt-2 px-4 py-3 rounded-xl bg-primary text-primary-foreground font-display tracking-widest text-sm uppercase hover:bg-primary-glow disabled:opacity-50 transition shadow-[var(--shadow-glow-sm)]">
                {busy ? "Conectando..." : "Entrar"}
              </button>
              <button type="button" onClick={() => setMode("forgot")}
                className="w-full text-center text-[11px] text-muted-foreground hover:text-foreground transition mt-1">
                Esqueci minha senha
              </button>
            </form>
          ) : mode === "forgot" ? (
            <form onSubmit={handleForgot} className="space-y-3">
              <p className="text-xs text-muted-foreground mb-1">
                Informe o email da sua conta. Vamos enviar um link para você definir uma nova senha.
              </p>
              <Field label="Email" type="email" value={email} onChange={setEmail} required />
              <button type="submit" disabled={busy}
                className="w-full mt-2 px-4 py-3 rounded-xl bg-primary text-primary-foreground font-display tracking-widest text-sm uppercase hover:bg-primary-glow disabled:opacity-50 transition shadow-[var(--shadow-glow-sm)]">
                {busy ? "Enviando..." : "Enviar link de recuperação"}
              </button>
              <button type="button" onClick={() => setMode("login")}
                className="w-full text-center text-[11px] text-muted-foreground hover:text-foreground transition mt-1">
                Voltar para o login
              </button>
            </form>
          ) : (
            <form onSubmit={handleSignup} className="space-y-3">
              <Field label="Nome completo" value={fullName} onChange={setFullName} required />
              <div className="grid grid-cols-2 gap-3">
                <Field label="Empresa" value={company} onChange={setCompany} />
                <Field label="Cargo" value={roleTitle} onChange={setRoleTitle} />
              </div>
              <Field label="Celular (WhatsApp)" type="tel" value={phone} onChange={setPhone} placeholder="(11) 99999-9999" />
              <Field label="Email" type="email" value={email} onChange={setEmail} required />
              <Field label="Senha" type="password" value={password} onChange={setPassword} required minLength={6} />
              <button type="submit" disabled={busy}
                className="w-full mt-2 px-4 py-3 rounded-xl bg-accent text-accent-foreground font-display tracking-widest text-sm uppercase hover:opacity-90 disabled:opacity-50 transition shadow-[var(--shadow-glow-sm)]">
                {busy ? "Enviando..." : "Solicitar acesso"}
              </button>
              <p className="text-[10px] text-center text-muted-foreground mt-3 leading-relaxed">
                Após o cadastro, o administrador precisa aprovar seu acesso antes do primeiro login.
              </p>
            </form>
          )}
        </div>
      </div>
    </main>
  );
}

function TabBtn({ active, onClick, children }: any) {
  return (
    <button type="button" onClick={onClick}
      className={`flex-1 px-3 py-2 rounded-lg text-[11px] font-display tracking-[0.2em] uppercase transition ${
        active ? "bg-primary text-primary-foreground shadow-[var(--shadow-glow-sm)]" : "text-muted-foreground hover:text-foreground"
      }`}>
      {children}
    </button>
  );
}

function Field({ label, value, onChange, type = "text", required, minLength, placeholder }: any) {
  return (
    <div>
      <label className="block text-[10px] font-display tracking-[0.2em] uppercase text-muted-foreground mb-1.5">{label}</label>
      <input type={type} value={value} onChange={(e) => onChange(e.target.value)} required={required} minLength={minLength} placeholder={placeholder}
        className="w-full bg-input/60 border border-border focus:border-white/60 focus:outline-none focus:ring-1 focus:ring-white/30 rounded-xl px-4 py-2.5 text-sm transition" />
    </div>
  );
}
