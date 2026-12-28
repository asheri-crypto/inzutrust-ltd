# INZUTRUST LTD — Production Rental Trust Infrastructure

Verified rental identity, rent receipts, deposit escrow tracking and platform fee transparency for Kigali tenants, property owners and lending partners. Built with Next.js 15 and **live Supabase only** — no demo personas, mock records or offline fallbacks.

## Deployment

1. Set environment variables for your Supabase project:

   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://<your-project>.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=<publishable-key>
   ```

2. Run [`supabase/policies.sql`](supabase/policies.sql) in the Supabase SQL Editor to grant the `anon` role access and enable row-level security policies on all public tables.

3. Install, build and start:

   ```bash
   npm install
   npm run build
   npm run start
   ```

## Authentication

- **Log in by phone**: `/kyc?mode=login` looks up the caller's real `users` row in Supabase by their `+250` phone number (e.g. the seeded owner `+250 788 900 909`) and stores the session in `localStorage`.
- **Register**: `/kyc?mode=register` creates a real `users` row with full name, `+250` phone, 16-digit National ID, optional RDB TIN and Law N° 058/2021 privacy consent. New owners receive a unique `OWN-RW-XXXX` invite code; new tenants receive a `70 / 100 (Bronze — New Tenant)` baseline and a unique 6-digit `passport_code` in `trust_scores`.

## Production Features

- Live grace-period and due-date countdown computed from the active lease's `due_day_of_month` and `grace_period_days`.
- One-click WhatsApp (`https://wa.me/?text=...`) and SMS (`sms:?body=...`) sharing for the owner invite link and tenant consent code, pre-filled in the selected language (KINY / ENG / FRE / KISW).
- Security deposit (caution) escrow and refund tracker on `/checklist` and `/owner`, updating the owner reliability badge automatically.
- Itemized platform fee and revenue ledger on `/owner/reports` and `/tenant/receipts` (2,000 RWF rent verification, 1,000 RWF tenant screening, 3,000 RWF bank integrity check) with downloadable QR-verified PDF statements.
- Clean, actionable empty states on every page when a new account has zero Supabase records.

Compliant with Rwanda's Law N° 058/2021 on the Protection of Personal Data.
