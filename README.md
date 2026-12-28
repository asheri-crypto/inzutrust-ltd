# INZUTRUST LTD — Production Rental Trust Infrastructure

Verified rental identity, rent receipts, security-deposit escrow tracking, consent-gated tenant screening, and bank rent-integrity certificates for Kigali tenants, property owners, and lending partners. Built with **Next.js 15 (App Router) + TypeScript + Tailwind CSS v4** on **live Supabase only** — no demo personas, mock payment successes, or offline fallbacks.

---

## Quick Start

1. **Environment variables**

   Copy `.env.example` to `.env.local` and fill in your Supabase project values:

   ```env
   NEXT_PUBLIC_SUPABASE_URL=https://<your-project>.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon-or-publishable-key>
   SUPABASE_SERVICE_ROLE_KEY=<service-role-key>     # recommended, server-only
   SESSION_SECRET=<openssl rand -hex 32>            # HMAC session + OTP/PIN pepper
   ```

2. **Database & RLS**

   The system **works immediately with zero SQL** via a `support_tickets` envelope store (`SYS:<tag>:<ref>` subjects, never shown in Help Desk).

   For a clean production database, run these in the Supabase SQL Editor (in order):

   - [`supabase/migration-production.sql`](supabase/migration-production.sql) — creates the 11 dedicated store tables (`escrow_records`, `platform_fee_entries`, `app_notifications`, `consent_grants`, `consent_audit_logs`, `trust_score_events`, `auth_otp_codes`, `account_credentials`, `verification_documents`, `invitation_terms`, `payment_records`), indexes them, and migrates any existing `SYS:*` envelopes out of Help Desk.
   - [`supabase/rls-lockdown-production.sql`](supabase/rls-lockdown-production.sql) — **apply once `SUPABASE_SERVICE_ROLE_KEY` is set on the server**. Revokes direct browser (`anon`/`authenticated`) access to users, scores, payments, leases, OTP, credential and consent tables so all traffic passes through authenticated `/api/*` handlers.

3. **Run**

   ```bash
   npm install
   npm run dev        # http://localhost:3000
   # or production:
   npm run build && npm run start
   ```

---

## Security & Authentication

- **Real OTP login**: `/kyc?mode=login` and `/kyc?mode=register` request a 6-digit SMS code (`/api/auth/request-otp`). Codes are stored only as **salted SHA-256 hashes** with a server pepper, expire in 5 minutes, are superseded on re-request, and have attempt + IP rate limits.
- **HMAC-signed sessions**: `/api/auth/verify-otp` returns a signed Bearer token (7-day expiry) stored in `localStorage`. Every protected API verifies the HMAC signature and loads the live `users` row. Bare phone login and unsigned sessions do not exist.
- **SMS delivery modes**:
  - Configured (`AT_*`, `TWILIO_*`, or `SMS_WEBHOOK_URL`): OTP is sent via SMS and never returned in the response.
  - Unconfigured (sandbox): the UI clearly labels sandbox mode and shows the test OTP code on screen for demonstration/testing.
- **Role guards**: Property Owner routes and APIs (`/owner`, `/owner/properties`, `/owner/reports`, `/lease-screening`, `/bank`, `/api/leases/create`, `/api/payments/confirm`, screening/bank checks) enforce `role_default === 'owner'`. Tenant-only actions (`/api/payments/request`, consent grants) enforce `role_default === 'tenant'`.
- **Tenant consent PIN**: screening and bank integrity checks require the applicant's **6-digit consent PIN** — either their master `passport_code` or an **expiring, revocable, usage-limited grant** generated in `/tenant/pay`. Optional phone cross-check prevents using one tenant's PIN for another. Brute-force attempts are rate-limited per account and IP. Every check writes a consent audit log.

---

## Honest Payment Lifecycle (No Fake Receipts)

`payments.status` in the live DB uses the real constraint values (`unpaid`, `partial`, `paid_late`, `paid_on_time`), while lifecycle metadata (`pending`, `verified`, `rejected`, `failed`) is tracked server-side:

1. **Tenant requests rent payment** (`/tenant/pay` → `/api/payments/request`):
   - If `MOMO_*` credentials exist: initiates a real **MTN MoMo Collection API** `requesttopay` and reconciles status against MTN (and `/api/webhooks/momo`) before verifying.
   - If `MOMO_*` are not configured: creates a `pending` request (`manual_confirmation`) with clear payment instructions. It is **never** marked verified automatically.
2. **Verification status is everywhere explicit**:
   - Pending: **PENDING LANDLORD CONFIRMATION** (`verified: false`, never counted toward Trust Score or landlord "collected" totals).
   - Landlord confirms (`/api/payments/confirm` with real MoMo/transaction reference): **PAYMENT VERIFIED**, receipt status flips to verified, fee ledger and Trust Score update.
   - Landlord rejects: **PAYMENT NOT CONFIRMED** with recorded reason.
3. **Public verification**: every PDF QR points to `${origin}/verify/<code>` (or scanned link):
   - `INZ-…` rent receipts (shows `PAYMENT VERIFIED`, `PENDING LANDLORD CONFIRMATION`, or `PAYMENT NOT CONFIRMED`)
   - `LS-…` digital leases (parties, property/unit, rent, signatures)
   - `PSP-…` screening reports
   - `BIC-…` bank integrity certificates
   - `RPT-…` rental portfolio reports
   - `FEE-…` platform fee statements
   - 6-digit passport code (score, tier, verified payment stats — **no raw NID or phone exposed**)
   Public lookup UI: [`/verify`](src/app/verify/page.tsx).

---

## Trust Score Scale (0–100, baseline 70)

- Every new account starts at **70 / 100** (`bronze` — Bronze / Silver at 80 / Gold at 90).
- Computed **strictly from verified rent payments** relative to each lease's `due_day_of_month` and `grace_period_days`:
  - On time (`days_late === 0`): **+5**
  - Late within grace: **+2**
  - Late past grace: penalty scaled by days past grace
  - Clamped to **0–100**.
- **Screenings, bank checks, and simply being scored give `0` points** — preventing score farming via colluding landlords. `trust_scores.tier` is stored lowercase (`bronze`, `silver`, `gold`) to satisfy the live DB constraint.

---

## Features

- **Owners** (`/owner`): KPIs (verified collections vs pending requests), pending payment confirm/reject with transaction ref, property & unit creation, full lease creation form, secure invite links (`/invite/<token>`) with full lease terms.
- **Properties** (`/owner/properties`): properties and units by district/category/type.
- **Reports** (`/owner/reports`): verified-only collections, overdue tracking, downloadable QR-verified `RPT-` PDF, fee ledger.
- **Lease Screening** (`/lease-screening`): PIN-gated `PSP-` screening PDFs, masked National ID by default with explicit reveal toggle, scoped history, fee statement.
- **Bank Integrity** (`/bank`): institution directory or custom institution, PIN-gated `BIC-` certificates, masked NID toggle, history, fee statement. Public link on landing points to `/verify`.
- **Tenants** (`/tenant`, `/tenant/score`, `/tenant/pay`, `/tenant/receipts`):
  - Live due-date/grace countdown, verified Trust Score breakdown and `passport_code` rotation.
  - Rent payment requests with honest pending/verified/rejected badges and receipts PDF.
  - **Consent Manager**: create/revoke expiring PIN grants, view audit log of who accessed their data and when.
  - Receipts list and fee ledger.
- **Lease & Escrow** (`/checklist`): review & sign digital lease PDF, verify QR link, and security deposit escrow tracker (escrow state is custody-tracked record-keeping, not a licensed pooled bank account). Tenants can only request `"Pending Move-Out Inspection"`; only the landlord can record refunds.
- **Settings & Help Desk** (`/settings`): profile, language (KINY / ENG / FRE / KISW), theme, Help Desk tickets (`score_dispute`, `payment_issue`, `bug` — scoped to `user_id = activeUser.id` and excluding `SYS:*` envelopes). Fee transparency is in `FeeLedgerPanel`, never mixed into Help Desk tickets.
- **Notifications** (`/notifications` + header bell): scoped per-user notifications with unread badge and mark-all-read.

---

## External Integrations — What Is Real vs. Format-Checked

| Integration | When env keys present | When absent (default) |
|---|---|---|
| **MTN MoMo Collection** | Real Collection API `requesttopay` + live status reconciliation | Landlord-confirmation flow (clearly labeled pending) |
| **SMS OTP** (Africa's Talking / Twilio / webhook) | Real SMS delivery of 6-digit OTP | Labeled sandbox OTP displayed in UI |
| **NIDA eKYC** (`NIDA_API_URL` / `NIDA_API_KEY`) | Live eKYC verification (unverified → rejected at registration) | 16-digit structure/birth-year validation; `kyc_status` stays `pending` |
| **RRA/RDB TIN** (`RRA_TIN_API_URL` / `RDB_TIN_API_URL`) | Live TIN status check | Format check (6–14 digits / 9-digit TIN) |
| **Database RLS** | With `SUPABASE_SERVICE_ROLE_KEY` + lockdown SQL: API-only access | App-level HMAC auth on `/api/*`; do not rely on anon RLS for secrets |

---

## Demo Account on the Live Project

- **Landlord (Patrick Niyonzima)**: phone `+250 788 900 909`, `owner_invite_code` `OWN-RW-909`, master consent PIN `481920` (use `+250788900909` and follow the OTP prompt on `/kyc?mode=login`; in sandbox mode the OTP code appears on screen).

Compliant with Rwanda's Law N° 058/2021 on the Protection of Personal Data (explicit consent, data minimization, masked NIDs, consent audit trail, and right to revoke consent).
