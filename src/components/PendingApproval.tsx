import { useAuth } from "@/hooks/useAuth";
import { MariaAvatar } from "@/components/MariaAvatar";
import { Clock, LogOut, Ban } from "lucide-react";

export const PendingApproval = ({ blocked = false }: { blocked?: boolean }) => {
  const { signOut, user } = useAuth();
  return (
    <main className="relative min-h-screen w-full overflow-hidden flex items-center justify-center px-4 py-10">
      <div className="absolute inset-0 grid-bg opacity-40 pointer-events-none" />
      <div className="relative z-10 w-full max-w-md flex flex-col items-center gap-6 text-center">
        <MariaAvatar state="idle" size="lg" />
        <div className={`panel-glow rounded-2xl border p-7 w-full ${blocked ? "border-destructive/40" : "border-white/30"}`}>
          {blocked ? <Ban className="w-10 h-10 mx-auto mb-3 text-destructive" /> : <Clock className="w-10 h-10 mx-auto mb-3 text-foreground" />}
          <h1 className="font-display text-xl tracking-wider gold-gradient-text mb-2">
            {blocked ? "Acesso bloqueado" : "Aguardando aprovação"}
          </h1>
          <p className="text-sm text-muted-foreground leading-relaxed mb-2">
            {blocked
              ? "Seu acesso foi bloqueado pelo administrador."
              : "Seu cadastro foi enviado e está em análise pelo administrador."}
          </p>
          <p className="text-xs text-muted-foreground/80 mb-6">
            {blocked
              ? "Entre em contato para mais informações."
              : "Você verá o acesso liberado aqui assim que for aprovado."}
          </p>
          <p className="text-[10px] uppercase tracking-widest text-muted-foreground mb-4">{user?.email}</p>
          <button onClick={signOut}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-white/30 text-xs font-display tracking-widest uppercase hover:border-white transition">
            <LogOut className="w-3.5 h-3.5" /> Sair
          </button>
        </div>
      </div>
    </main>
  );
};
