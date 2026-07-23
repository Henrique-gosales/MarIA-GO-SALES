
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS blocked boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS blocked_at timestamptz,
  ADD COLUMN IF NOT EXISTS blocked_reason text,
  ADD COLUMN IF NOT EXISTS last_seen_at timestamptz;

CREATE TABLE IF NOT EXISTS public.approval_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  target_user_id uuid NOT NULL,
  actor_id uuid,
  action text NOT NULL CHECK (action IN ('approved','rejected','blocked','unblocked')),
  reason text,
  target_name text,
  target_company text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.approval_audit ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins view audit"
  ON public.approval_audit FOR SELECT
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins insert audit"
  ON public.approval_audit FOR INSERT
  TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE INDEX IF NOT EXISTS idx_approval_audit_created ON public.approval_audit(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_profiles_last_seen ON public.profiles(last_seen_at DESC);
