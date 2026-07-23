ALTER TABLE public.conversations
  ADD COLUMN IF NOT EXISTS category TEXT,
  ADD COLUMN IF NOT EXISTS agents_used TEXT[] DEFAULT '{}';

CREATE INDEX IF NOT EXISTS idx_conversations_category
  ON public.conversations(user_id, category);

ALTER TABLE public.knowledge_base
  ADD COLUMN IF NOT EXISTS tags TEXT[] DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS source TEXT,
  ADD COLUMN IF NOT EXISTS version INT NOT NULL DEFAULT 1;

CREATE INDEX IF NOT EXISTS idx_kb_tags ON public.knowledge_base USING GIN (tags);
CREATE INDEX IF NOT EXISTS idx_kb_category ON public.knowledge_base(category);

CREATE TABLE IF NOT EXISTS public.knowledge_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  kb_id UUID NOT NULL REFERENCES public.knowledge_base(id) ON DELETE CASCADE,
  version INT NOT NULL,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  category TEXT,
  tags TEXT[] DEFAULT '{}',
  source TEXT,
  changed_by UUID,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, DELETE ON public.knowledge_versions TO authenticated;
GRANT ALL ON public.knowledge_versions TO service_role;

ALTER TABLE public.knowledge_versions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Auth read KB versions" ON public.knowledge_versions;
CREATE POLICY "Auth read KB versions"
  ON public.knowledge_versions FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Admins write KB versions" ON public.knowledge_versions;
CREATE POLICY "Admins write KB versions"
  ON public.knowledge_versions FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Admins delete KB versions" ON public.knowledge_versions;
CREATE POLICY "Admins delete KB versions"
  ON public.knowledge_versions FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE INDEX IF NOT EXISTS idx_kb_versions_kb ON public.knowledge_versions(kb_id, version DESC);

CREATE OR REPLACE FUNCTION public.snapshot_kb_version()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF (OLD.title IS DISTINCT FROM NEW.title
      OR OLD.content IS DISTINCT FROM NEW.content
      OR OLD.category IS DISTINCT FROM NEW.category
      OR OLD.tags IS DISTINCT FROM NEW.tags) THEN
    INSERT INTO public.knowledge_versions (kb_id, version, title, content, category, tags, source, changed_by)
    VALUES (OLD.id, OLD.version, OLD.title, OLD.content, OLD.category, OLD.tags, OLD.source, auth.uid());
    NEW.version = COALESCE(OLD.version, 1) + 1;
    NEW.updated_at = now();
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.snapshot_kb_version() FROM PUBLIC;

DROP TRIGGER IF EXISTS trg_kb_version_snapshot ON public.knowledge_base;
CREATE TRIGGER trg_kb_version_snapshot
  BEFORE UPDATE ON public.knowledge_base
  FOR EACH ROW EXECUTE FUNCTION public.snapshot_kb_version();

CREATE TABLE IF NOT EXISTS public.user_connectors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'disconnected',
  scopes TEXT[] DEFAULT '{}',
  last_sync_at TIMESTAMPTZ,
  error_message TEXT,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, provider)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_connectors TO authenticated;
GRANT ALL ON public.user_connectors TO service_role;

ALTER TABLE public.user_connectors ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users CRUD own connectors" ON public.user_connectors;
CREATE POLICY "Users CRUD own connectors"
  ON public.user_connectors FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Admins read all connectors" ON public.user_connectors;
CREATE POLICY "Admins read all connectors"
  ON public.user_connectors FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE TABLE IF NOT EXISTS public.connector_audit (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  action TEXT NOT NULL,
  detail TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT ON public.connector_audit TO authenticated;
GRANT ALL ON public.connector_audit TO service_role;

ALTER TABLE public.connector_audit ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own connector audit" ON public.connector_audit;
CREATE POLICY "Users read own connector audit"
  ON public.connector_audit FOR SELECT TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users insert own connector audit" ON public.connector_audit;
CREATE POLICY "Users insert own connector audit"
  ON public.connector_audit FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);