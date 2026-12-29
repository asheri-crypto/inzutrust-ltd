-- INZUTRUST LTD — Live Supabase access grants & Row Level Security
-- Run this in the Supabase SQL Editor for project labgqabcsxffkbpotwjx.
-- The browser client authenticates with the publishable anon key, so the
-- anon role needs table privileges and explicit RLS policies on public tables.

GRANT USAGE ON SCHEMA public TO anon;

GRANT SELECT, INSERT, UPDATE ON TABLE public.users TO anon;
GRANT SELECT, INSERT, UPDATE ON TABLE public.trust_scores TO anon;
GRANT SELECT, INSERT, UPDATE ON TABLE public.properties TO anon;
GRANT SELECT, INSERT, UPDATE ON TABLE public.units TO anon;
GRANT SELECT, INSERT, UPDATE ON TABLE public.leases TO anon;
GRANT SELECT, INSERT, UPDATE ON TABLE public.payments TO anon;
GRANT SELECT, INSERT, UPDATE ON TABLE public.tenant_invitations TO anon;
GRANT SELECT, INSERT ON TABLE public.passport_checks TO anon;
GRANT SELECT ON TABLE public.financial_institutions TO anon;
GRANT SELECT, INSERT ON TABLE public.bank_integrity_checks TO anon;
GRANT SELECT, INSERT, UPDATE ON TABLE public.support_tickets TO anon;
GRANT SELECT, INSERT, UPDATE ON TABLE public.system_feature_flags TO anon;

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trust_scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.properties ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.units ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tenant_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.passport_checks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financial_institutions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bank_integrity_checks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_feature_flags ENABLE ROW LEVEL SECURITY;

-- Idempotent policy creation helpers
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'users', 'trust_scores', 'properties', 'units', 'leases', 'payments',
    'tenant_invitations', 'passport_checks', 'financial_institutions',
    'bank_integrity_checks', 'support_tickets', 'system_feature_flags'
  ] LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'inzutrust_anon_all', t);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR ALL TO anon USING (true) WITH CHECK (true)',
      'inzutrust_anon_all', t
    );
  END LOOP;
END $$;
