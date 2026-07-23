
-- 1) Bloquear escalonamento de privilégio no profiles via trigger
CREATE OR REPLACE FUNCTION public.prevent_profile_privilege_escalation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::app_role) THEN
    NEW.approved        := OLD.approved;
    NEW.approved_at     := OLD.approved_at;
    NEW.approved_by     := OLD.approved_by;
    NEW.blocked         := OLD.blocked;
    NEW.blocked_at      := OLD.blocked_at;
    NEW.blocked_reason  := OLD.blocked_reason;
    NEW.user_id         := OLD.user_id;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.prevent_profile_privilege_escalation() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_prevent_profile_privilege_escalation ON public.profiles;
CREATE TRIGGER trg_prevent_profile_privilege_escalation
BEFORE UPDATE ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION public.prevent_profile_privilege_escalation();

-- 2) Revogar EXECUTE de funções de trigger internas (só precisam rodar como trigger)
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.auto_approve_admins() FROM PUBLIC, anon, authenticated;
