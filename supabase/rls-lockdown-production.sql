-- INZUTRUST LTD — STRICT PRODUCTION ROW LEVEL SECURITY LOCKDOWN
-- PREREQUISITE: SUPABASE_SERVICE_ROLE_KEY must be set in the Next.js SERVER environment
-- (e.g. .env.local / hosting secret, NEVER prefixed with NEXT_PUBLIC_).
-- Once this script runs, browsers using the anon key can no longer read or write
-- protected tables directly: all access goes through /api/* route handlers which
-- verify HMAC session tokens and enforce role, ownership and consent PIN rules.
--
-- To apply in Supabase SQL Editor, run each section explicitly.

-- 1. Remove broad anon-all policies from earlier development scripts.
DO $$
DECLARE
  pol record;
BEGIN
  FOR pol IN
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
      AND policyname IN ('inzutrust_anon_all', 'inzutrust_server_bridge')
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I', pol.policyname, pol.schemaname, pol.tablename);
  END LOOP;
END $$;

-- 2. All 11 server-managed store tables: service_role ONLY.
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
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon, authenticated', t);
    EXECUTE format('GRANT ALL ON TABLE public.%I TO service_role', t);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS inzutrust_service_all ON public.%I', t);
    EXECUTE format('CREATE POLICY inzutrust_service_all ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true)', t);
  END LOOP;
END $$;

-- 3. Core public tables: only service_role can read/write.
--    Browser clients use apiFetch (HMAC Bearer tokens) for all account data.
DO $$
DECLARE
  t text;
  tables text[] := ARRAY[
    'users', 'trust_scores', 'payments', 'properties', 'units', 'leases',
    'tenant_invitations', 'passport_checks', 'bank_integrity_checks', 'support_tickets',
    'system_feature_flags'
  ];
BEGIN
  FOREACH t IN ARRAY tables LOOP
    EXECUTE format('REVOKE ALL ON TABLE public.%I FROM anon, authenticated', t);
    EXECUTE format('GRANT ALL ON TABLE public.%I TO service_role', t);
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('DROP POLICY IF EXISTS inzutrust_anon_all ON public.%I', t);
    EXECUTE format('CREATE POLICY inzutrust_service_all ON public.%I FOR ALL TO service_role USING (true) WITH CHECK (true)', t);
  END LOOP;
END $$;

-- 4. Reference data (institutions directory): read-only for public.
GRANT SELECT ON TABLE public.financial_institutions TO anon, authenticated;
ALTER TABLE public.financial_institutions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS inzutrust_anon_all ON public.financial_institutions;
CREATE POLICY inzutrust_public_read_institutions ON public.financial_institutions
  FOR SELECT TO anon, authenticated USING (true);
