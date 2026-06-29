# RentLoop

A rental property management web app for landlords — track properties, tenants, rent payments, and expenses in one place.

**Live demo:** [rentloop-pi.vercel.app](https://rentloop-pi.vercel.app) — click **"Try Demo"** on the login page to explore with sample data, no signup required.

---

## What it does

- **Properties & tenants** — manage multiple properties, each with one or more tenants (e.g. multi-room houses, duplexes), each tenant tracked independently with their own rent, due day, and lease details.
- **Payment tracking** — record full, partial, or lump-sum payments and allocate them across specific months. Automatically calculates expected vs. collected amounts and flags overdue tenants.
- **Late fee automation** — optional, per-property. Configure a fixed amount or percentage-based late fee with a grace period; the app surfaces the applicable fee wherever a late payment is shown.
- **Annual summary reports** — a portfolio-wide view across all properties for any year, with per-property breakdowns, a month-by-month chart, and PDF export.
- **Expense tracking** — log property expenses and see net income (collected rent minus expenses) at a glance.
- **Document storage** — upload tenant ID proofs and lease documents, stored securely with signed, time-limited access URLs.
- **Data export** — download a full backup of your data as JSON at any time.
- **Account management** — display name, secure password change with re-authentication.
- **Demo mode** — a fully interactive, isolated sandbox account seeded with realistic sample data, automatically cleaned up after a few hours.

## Tech stack

- **Frontend:** React, Vite, TailwindCSS, React Router
- **Backend:** Supabase (PostgreSQL, Auth, Storage, Edge Functions) — no separate backend server; security is enforced entirely through Postgres Row Level Security policies
- **Other:** Recharts (charts), jsPDF (PDF export), Lucide (icons)
- **Hosting:** Vercel

## Running locally

```bash
git clone https://github.com/patw77/rentloop.git
cd rentloop
npm install
npm run dev
```

You'll need your own Supabase project — create one at [supabase.com](https://supabase.com), then update the URL and publishable key in `src/lib/supabase.js`. Run the SQL migrations under `supabase/` (or recreate the schema based on the table structure referenced throughout `src/hooks/`) to set up the database.

## Status

This is an actively developed personal project, built as a real tool for managing actual rental properties before evolving into something portfolio-ready. Not a commercial product — see [Privacy Policy](https://rentloop-pi.vercel.app/privacy) and [Terms of Use](https://rentloop-pi.vercel.app/terms) for details.

## Author

Built by [patw77](https://github.com/patw77).