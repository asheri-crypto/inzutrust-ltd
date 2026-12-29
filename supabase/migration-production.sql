-- INZUTRUST LTD — Production Store Migration (Zero-downtime, idempotent)
-- Project: labgqabcsxffkbpotwjx (or your own Supabase project)
--
-- HOW THIS WORKS
-- 1. INZUTRUST works IMMEDIATELY on a fresh project without running this file:
--    the server falls back to storing structured records inside public.support_tickets
--    using SYS:<tag>:<ref> subjects and JSON envelopes in description.
-- 2. Running THIS file creates the 11 dedicated tables with the exact columns the
--    server expects, migrates any existing SYS:* fallback rows into them, and moves
--    migrated envelopes out of Help Desk (status = 'resolved').
-- 3. SECURITY: set SUPABASE_SERVICE_ROLE_KEY on the Next.js server (never in NEXT_PUBLIC_*)
--    and then run supabase/rls-lockdown-production.sql to block all browser/anon access
--    to OTP codes, credentials, consent PIN hashes and other server-owned tables.

CREATE TABLE IF NOT EXISTS public.escrow_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL DEFAULT '',
  ref text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT '',
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.platform_fee_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL DEFAULT '',
  ref text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT '',
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.app_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL DEFAULT '',
  ref text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT '',
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.consent_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL DEFAULT '',
  ref text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT '',
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.consent_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL DEFAULT '',
  ref text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT '',
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.trust_score_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL DEFAULT '',
  ref text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT '',
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.auth_otp_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL DEFAULT '',
  ref text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT '',
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.account_credentials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL DEFAULT '',
  ref text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT '',
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.verification_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL DEFAULT '',
  ref text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT '',
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.invitation_terms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL DEFAULT '',
  ref text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT '',
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.payment_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL DEFAULT '',
  ref text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT '',
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Indexes used by store.ts listDocs / findDoc
DO $$
DECLARE
  t text;
  tables text[] := ARRAY[
    'escrow_records', 'platform_fee_entries', 'app_notifications', 'consent_grants',
    'consent_audit_logs', 'trust_score_events', 'auth_otp_codes', 'account_credentials',
    'verification_documents', 'invitation_terms', 'payment_records'
  ];
BEGIN
  FOREACH t IN ARRAY tables LOOP
    EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON public.%I (ref)', 'idx_' || t || '_ref', t);
    EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON public.%I (user_id)', 'idx_' || t || '_user_id', t);
    EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON public.%I (status)', 'idx_' || t || '_status', t);
    EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON public.%I (created_at DESC)', 'idx_' || t || '_created_at', t);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
  END LOOP;
END $$;

-- Migrate any existing fallback SYS:<tag>:<ref> envelopes from support_tickets into dedicated tables.
DO $$
DECLARE
  r record;
  tag text;
  target_table text;
  env jsonb;
BEGIN
  FOR r IN
    SELECT id, subject, status, created_at, description
    FROM public.support_tickets
    WHERE subject LIKE 'SYS:%' AND subject IS NOT NULL
  LOOP
    tag := split_part(r.subject, ':', 2);
    target_table := CASE tag
      WHEN 'escrow' THEN 'escrow_records'
      WHEN 'fee' THEN 'platform_fee_entries'
      WHEN 'notif' THEN 'app_notifications'
      WHEN 'consent' THEN 'consent_grants'
      WHEN 'caudit' THEN 'consent_audit_logs'
      WHEN 'sevent' THEN 'trust_score_events'
      WHEN 'otp' THEN 'auth_otp_codes'
      WHEN 'cred' THEN 'account_credentials'
      WHEN 'doc' THEN 'verification_documents'
      WHEN 'invt' THEN 'invitation_terms'
      WHEN 'pay' THEN 'payment_records'
      ELSE NULL
    END;
    IF target_table IS NULL THEN
      CONTINUE;
    END IF;

    BEGIN
      env := COALESCE(NULLIF(r.description, '')::jsonb, '{}'::jsonb);
    EXCEPTION WHEN others THEN
      env := '{}'::jsonb;
    END;

    IF env ? '__env' THEN
      EXECUTE format(
        'INSERT INTO public.%I (id, user_id, ref, status, data, created_at)
         VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (id) DO NOTHING',
        target_table
      ) USING
        r.id,
        COALESCE(env->>'userId', ''),
        COALESCE(env->>'ref', ''),
        COALESCE(env->>'status', 'active'),
        COALESCE(env->'data', '{}'::jsonb),
        COALESCE((env->>'createdAt')::timestamptz, r.created_at);
    ELSE
      EXECUTE format(
        'INSERT INTO public.%I (id, user_id, ref, status, data, created_at)
         VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (id) DO NOTHING',
        target_table
      ) USING
        r.id,
        '',
        COALESCE(NULLIF(substring(r.subject FROM 'SYS:[^:]+:(.*)$'), ''), ''),
        COALESCE(r.status, 'open'),
        env,
        r.created_at;
    END IF;

    -- Hide migrated envelopes from Help Desk / open ticket lists.
    UPDATE public.support_tickets SET status = 'resolved' WHERE id = r.id AND status <> 'resolved';
  END LOOP;
END $$;

-- Grants & RLS for server access.
-- service_role (when SUPABASE_SERVICE_ROLE_KEY is configured on the Next.js server) bypasses RLS.
-- The permissive anon/authenticated policies below keep the app working even before
-- SUPABASE_SERVICE_ROLE_KEY is configured; run supabase/rls-lockdown-production.sql afterwards
-- to remove browser access to all server-managed tables.
DO $$
DECLARE
  t text;
  tables text[] := ARRAY[
    'escrow_records', 'platform_fee_entries', 'app_notifications', 'consent_grants',
    'consent_audit_logs', 'trust_score_events', 'auth_otp_codes', 'account_credentials',
    'verification_documents', 'invitation_terms', 'payment_records'
  ];
BEGIN
  FOREACH t IN ARRAY tables LOOP
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO service_role', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.%I TO anon, authenticated', t);
    EXECUTE format('DROP POLICY IF EXISTS inzutrust_service_all ON public.%I', t);
    EXECUTE format('CREATE POLICY inzutrust_service_all ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true)', t);
    EXECUTE format('DROP POLICY IF EXISTS inzutrust_server_bridge ON public.%I', t);
    EXECUTE format('CREATE POLICY inzutrust_server_bridge ON public.%I FOR ALL TO anon, authenticated USING (true) WITH CHECK (true)', t);
  END LOOP;
END $$;

-- Ensure support_tickets constraints/policies still allow Help Desk, Voice of the User
-- (suggestion / product_question) and developer roadmap replies.
ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON TABLE public.support_tickets TO anon, authenticated;
ALTER TABLE public.support_tickets ADD COLUMN IF NOT EXISTS admin_reply text;
ALTER TABLE public.support_tickets ADD COLUMN IF NOT EXISTS roadmap_stage text NOT NULL DEFAULT 'new_idea';
ALTER TABLE public.support_tickets ADD COLUMN IF NOT EXISTS user_sentiment_rating integer;
DO $$ BEGIN
  ALTER TABLE public.support_tickets
    ADD CONSTRAINT support_tickets_category_check
    CHECK (category IN ('bug', 'payment_issue', 'score_dispute', 'suggestion', 'product_question')) NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE public.support_tickets
    ADD CONSTRAINT support_tickets_roadmap_stage_check
    CHECK (roadmap_stage IN ('new_idea', 'under_review', 'building_next', 'shipped')) NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Executive Developer Insights feature flags: live toggles with no redeploy.
ALTER TABLE public.system_feature_flags ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE ON TABLE public.system_feature_flags TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.system_feature_flags TO service_role;
DROP POLICY IF EXISTS inzutrust_feature_flags_all ON public.system_feature_flags;
CREATE POLICY inzutrust_feature_flags_all ON public.system_feature_flags
  FOR ALL TO anon, authenticated USING (true) WITH CHECK (true);
INSERT INTO public.system_feature_flags (flag_key, label, description, is_enabled, updated_at)
VALUES
  ('phone_only_signup', 'Phone-only signup', 'Allow new tenants to start with phone OTP before full NIDA onboarding.', false, now()),
  ('ussd_gatouche_menu', 'USSD *801*909# Gatouche menu', 'Expose the USSD Gatouche trust check menu on Africa''s Talking callback.', true, now()),
  ('bank_integrity_portal', 'Bank Integrity Portal', 'Show the bank verification & integrity certificate portal to partner accounts.', true, now()),
  ('require_strict_nida', 'Require strict NIDA verification', 'Reject registration until the national ID passes strict eKYC verification.', false, now())
ON CONFLICT (flag_key) DO NOTHING;
