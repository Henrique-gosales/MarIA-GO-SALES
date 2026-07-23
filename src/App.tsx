import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes, Navigate } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider, useAuth } from "@/hooks/useAuth";
import { useIsAdmin } from "@/hooks/useIsAdmin";
import { useApproval } from "@/hooks/useApproval";
import { PendingApproval } from "@/components/PendingApproval";
import Index from "./pages/Index.tsx";
import Auth from "./pages/Auth.tsx";
import ResetPassword from "./pages/ResetPassword.tsx";
import Settings from "./pages/Settings.tsx";
import Connections from "./pages/Connections.tsx";
import NotFound from "./pages/NotFound.tsx";

const queryClient = new QueryClient();

const Protected = ({ children }: { children: JSX.Element }) => {
  const { user, loading } = useAuth();
  const { approved, blocked, loading: appLoading } = useApproval();
  if (loading || (user && appLoading)) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="font-display text-xs tracking-[0.3em] uppercase text-primary/70 animate-pulse">
          Inicializando MarIA...
        </div>
      </div>
    );
  }
  if (!user) return <Navigate to="/auth" replace />;
  if (blocked) return <PendingApproval blocked />;
  if (!approved) return <PendingApproval />;
  return children;
};

const AdminOnly = ({ children }: { children: JSX.Element }) => {
  const { isAdmin, loading } = useIsAdmin();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="font-display text-xs tracking-[0.3em] uppercase text-primary/70 animate-pulse">
          Verificando permissões...
        </div>
      </div>
    );
  }
  if (!isAdmin) return <Navigate to="/" replace />;
  return children;
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
          <Routes>
            <Route path="/auth" element={<Auth />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/" element={<Protected><Index /></Protected>} />
            <Route path="/settings" element={<Protected><AdminOnly><Settings /></AdminOnly></Protected>} />
            <Route path="/connections" element={<Protected><Connections /></Protected>} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
