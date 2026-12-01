# Kalyana Kuri Ledger

Minimal, mobile-first web application for recording, tracking, and auditing Kerala marriage and family function gift transactions (`kalyana kuri`) digitized from physical notebooks.

## Tech Stack
- **Framework:** Next.js 16+ (App Router, TypeScript strict mode)
- **Styling:** Tailwind CSS v4 + Shadcn/UI primitives + Lucide icons
- **Database:** MongoDB with Mongoose (`sanitizeFilter: true`, `strict: 'throw'`)
- **Validation:** Zod (`z.strictObject`)

## Setup
1. Copy `.env.example` to `.env.local` and configure:
   - `MONGODB_URI`
   - `WORKSPACE_KEY` (high-entropy secret for `/access/<WORKSPACE_KEY>`)
   - `QUICK_UNLOCK_PIN` (6-digit numeric PIN)
2. Install & run:
   ```bash
   npm install
   npm run dev
   ```
