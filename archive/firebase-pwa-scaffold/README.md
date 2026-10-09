# Clario — by SAAD AI AUTOMATION

An AI business operating system that tracks sales, inventory, debts, and cash flow —
and tells you what needs attention before it becomes a problem.

This folder is a ready-to-open VS Code project scaffold matching CLARIO_ARCHITECTURE.md.
Nothing here is fake — every config file is real and will run — but the feature screens
are stub placeholders for you (or me, in future sessions) to build out one by one.

## First-time setup

1. Open this whole `clario/` folder in VS Code (File → Open Folder).
2. Install Node.js LTS if you haven't: https://nodejs.org
3. Install the Firebase CLI globally:
   npm install -g firebase-tools
4. Log in to Firebase:
   firebase login
5. Create a free Firebase project at https://console.firebase.google.com
6. Install the web app dependencies:
   cd apps/web
   npm install
7. Copy the environment template and fill in your real Firebase project keys:
   cp .env.example .env
8. Run the app locally:
   npm run dev
9. In a separate terminal, install functions dependencies:
   cd ../../functions
   npm install

## Where things live

- `apps/web/` — the React + Vite + Tailwind PWA (what users see)
- `functions/` — Firebase Cloud Functions (backend, holds all secret API keys)
- `firestore.rules` — database security rules (role-based access)
- `firebase.json` — ties hosting, functions, and Firestore together
- `CLARIO_ARCHITECTURE.md` — full architecture explanation

## Do NOT commit secrets

`.env`, `.env.local`, and any real API keys are already excluded via `.gitignore`.
Never paste real keys directly into code — always load them from environment variables.
