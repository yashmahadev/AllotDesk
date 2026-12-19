# AllotDesk

Multi-account and UPI ID tracker for Indian Mainboard & SME IPOs with date-wise lifecycle tracking, UPI mandate & blocked capital monitoring, live GMP sync, and listing gain P&L ledger.

## Features

- **Date-wise Lifecycle Timeline:** Track Open, Close, Allotment, Refund, and Listing dates across all active and upcoming IPOs.
- **Live IPO Board & GMP Sync:** Automatically fetches live Indian IPO schedules and Grey Market Premium (GMP) data from InvestorGain via `/api/live-ipo-gmp` (with direct browser API fallback for static hosting). Supports adding and editing custom IPOs.
- **Multi-Account & UPI Master:** Manage multiple Demat accounts and linked UPI handles with per-UPI capital limits, blocked capital tracking, and one-click bulk mandate approval.
- **Applications Matrix & Batch Apply:** Apply across multiple Demat accounts at once, update statuses (`MANDATE_PENDING`, `MANDATE_APPROVED`, `ALLOTTED`, `NOT_ALLOTTED_REFUND_PENDING`, `REFUNDED`, `LISTED_HOLDING`, `LISTED_SOLD`), and monitor hit rate and net P&L.
- **Cloud Sync + Offline Fallback:** Google Sign-In with Firebase Authentication and real-time Cloud Firestore synchronization per user. Automatically falls back to `localStorage` when signed out.
- **Import & Export:** Export your applications ledger to CSV or download/restore full workspace backups as JSON.
- **Light & Dark Mode:** Clean responsive interface with persistent theme preference.

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons, Motion
- **Backend (Optional Proxy):** Express + `tsx` serving `/api/live-ipo-gmp` with caching
- **Auth & Database:** Firebase Authentication (Google Sign-In) & Cloud Firestore
- **Security Rules Validation:** `@firebase/eslint-plugin-security-rules`

## Project Structure

```text
├── src/
│   ├── components/
│   │   ├── AccountsAndUpiView.tsx     # Demat accounts & UPI master management
│   │   ├── AddEditIpoModal.tsx        # Add/edit custom IPO modal
│   │   ├── ApplicationsMatrixView.tsx # Cross-account applications ledger
│   │   ├── BatchApplyModal.tsx        # Multi-account batch application modal
│   │   ├── ErrorBoundary.tsx          # React error boundary
│   │   ├── IpoBoardView.tsx           # Live IPO board & GMP table
│   │   ├── IpoPhaseStepper.tsx        # IPO lifecycle stepper indicator
│   │   └── TimelineView.tsx           # Date-wise lifecycle view
│   ├── data/seedData.ts               # Date helpers & clean initial state
│   ├── types/ipo.ts                   # Shared TypeScript interfaces
│   ├── utils/
│   │   ├── ipoCalculations.ts         # Capital, mandate & P&L calculations
│   │   └── liveInvestorGain.ts        # Live GMP fetcher with static fallback
│   ├── firebase.ts                    # Firebase init, Auth, CRUD & sync helpers
│   ├── App.tsx                        # Main application shell & state
│   ├── main.tsx                       # App entrypoint
│   └── index.css                      # Tailwind CSS & typography tokens
├── server.ts                          # Express server & InvestorGain GMP proxy
├── firestore.rules                    # Hardened Firestore security rules
├── firebase-blueprint.json            # Firestore data schema blueprint
└── firebase-applet-config.json        # Firebase web client configuration
```

## Local Development

### Prerequisites

- Node.js 20+ (or Bun)
- A Firebase project with **Google Authentication** and **Cloud Firestore** enabled

### Steps

1. **Install dependencies:**

   ```bash
   npm install
   ```

2. **Configure environment variables:**

   Copy `.env.example` to `.env` if needed:

   ```bash
   cp .env.example .env
   ```

3. **Run the development server (with Express live GMP proxy):**

   ```bash
   npm run dev
   ```

   Open `http://localhost:3000`.

4. **Type-check and build:**

   ```bash
   npm run lint
   npm run build
   ```

5. **Lint Firestore security rules:**

   ```bash
   npx eslint firestore.rules
   ```

## Free Public Hosting (Internal Use)

Because live GMP fetching falls back directly to the browser when `/api/live-ipo-gmp` is unavailable, you can host the built static app (`dist/`) for free on:

- **Vercel:** Connect this GitHub repo → Build command: `npm run build` → Output directory: `dist`.
- **Netlify:** Connect this GitHub repo → Build command: `npm run build` → Publish directory: `dist`.
- **Firebase Hosting (Spark Free Plan):** Deploy the `dist/` directory using the Firebase CLI.

### Important Post-Deploy Step

After deploying to any custom or hosting domain, add that domain in:

**Firebase Console → Authentication → Settings → Authorized domains**

This ensures Google Sign-In works smoothly on your live URL.

## Data & Security Notes

- Every user's workspace is strictly isolated under `/users/{userId}` and enforced by `firestore.rules` (email verification + strict owner checks + schema validation).
- **Do not commit real secrets** (`.env` files are already ignored in `.gitignore`).
- Always review and test `firestore.rules` before sharing the app broadly.

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Express + Vite dev server on port 3000 |
| `npm run build` | Build production frontend bundle to `dist/` |
| `npm run preview` | Preview the built frontend locally |
| `npm run lint` | Run TypeScript type checking (`tsc --noEmit`) |
| `npx eslint firestore.rules` | Lint Firestore security rules |
