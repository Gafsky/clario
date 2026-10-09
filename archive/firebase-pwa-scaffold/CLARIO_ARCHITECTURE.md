# Clario — Architecture Document
**Company:** SAAD AI AUTOMATION
**Version:** 1.0 (MVP Architecture)

---

## 1. Tech Stack Summary

| Layer | Choice | Why |
|---|---|---|
| Frontend | React + Vite + Tailwind CSS | Fast dev, huge ecosystem, matches Firebase docs |
| App type | Progressive Web App (PWA) | Installable, offline-first, buildable with only VS Code + Chrome |
| Backend | Firebase Cloud Functions (Node.js) | Serverless, auto-scales, holds secrets safely |
| Database | Cloud Firestore | Real-time, offline persistence built-in, scales well |
| Auth | Firebase Authentication | Email/phone + OTP, roles via custom claims |
| File storage | Firebase Storage | Receipts, attachments (future) |
| AI | Gemini API (called only from Cloud Functions, never client) | Cost-effective, never exposes key |
| Payments | Paystack (primary), Stripe (added later) | Nigeria-first, global-ready |
| Notifications | Firebase Cloud Messaging (FCM) | Push notifications |
| App security | Firebase App Check | Blocks bots/scripts from hitting your backend |
| Hosting | Firebase Hosting | Free tier, CDN-backed, scales automatically |

---

## 2. Project Folder Structure

```
clario/
├── apps/
│   └── web/                          # The PWA (React + Vite)
│       ├── public/
│       │   ├── manifest.json         # PWA manifest (icons, name, theme color)
│       │   └── icons/
│       ├── src/
│       │   ├── app/                  # App shell, routing, providers
│       │   │   ├── App.tsx
│       │   │   ├── router.tsx
│       │   │   └── providers/        # Auth, Business, Theme context providers
│       │   ├── features/             # One folder per feature (screen area)
│       │   │   ├── auth/             # Sign up, login, OTP verification
│       │   │   ├── onboarding/       # AI-guided business setup
│       │   │   ├── dashboard/        # Health score, alerts, charts
│       │   │   ├── sales/            # Sales / Job entries + history
│       │   │   ├── inventory/        # Products, stock, thresholds
│       │   │   ├── debts/            # Receivables & payables
│       │   │   ├── expenses/         # Fixed/variable expense logging
│       │   │   ├── goals/            # Goal setting + progress tracking
│       │   │   ├── chat/             # Unified AI chat (Clario)
│       │   │   ├── reports/          # In-app + PDF export reports
│       │   │   ├── team/             # Invite/manage staff, roles
│       │   │   ├── settings/         # Business settings, subscription, data export/delete
│       │   │   └── auditLog/         # Change history view
│       │   ├── components/           # Shared/reusable UI components
│       │   ├── lib/
│       │   │   ├── firebase.ts       # Firebase client init (public config only)
│       │   │   ├── offlineSync.ts    # Delta-sync engine
│       │   │   └── i18n/             # Translation setup (English now, extensible)
│       │   ├── hooks/
│       │   └── styles/
│       ├── vite.config.ts
│       └── package.json
│
├── functions/                        # Firebase Cloud Functions (backend/secrets live here)
│   ├── src/
│   │   ├── ai/
│   │   │   ├── router.ts             # Routes chat message to correct "AI module" logic
│   │   │   ├── businessAI.ts
│   │   │   ├── analyticsAI.ts
│   │   │   ├── forecastAI.ts
│   │   │   ├── operationsAI.ts
│   │   │   ├── strategyAI.ts
│   │   │   ├── reportGenerator.ts
│   │   │   └── geminiClient.ts       # Only place the Gemini key is used
│   │   ├── healthScore/
│   │   │   └── calculateScore.ts     # Deterministic formula
│   │   ├── payments/
│   │   │   ├── paystackWebhook.ts
│   │   │   └── subscriptionManager.ts
│   │   ├── auth/
│   │   │   └── otp.ts                # Dynamic 4-digit OTP generation/verification
│   │   ├── notifications/
│   │   │   └── sendAlert.ts          # FCM push sender
│   │   └── triggers/                 # Firestore-triggered functions
│   │       ├── onSaleCreated.ts      # Updates health score, checks low stock
│   │       └── onDebtDue.ts          # Schedules due-date alerts
│   └── package.json
│
├── firestore.rules                   # Security rules (role-based access)
├── firestore.indexes.json
├── storage.rules
└── firebase.json
```

---

## 3. Firestore Data Model

Firestore is NoSQL — data is organized in **collections** of **documents**. Design below is built so common reads are cheap (important for cost + speed at scale) and every write is scoped to a business.

```
businesses/{businessId}
  - name, type (retail/wholesale/manufacturing/service/food), currency, createdAt
  - subscriptionTier: "basic" | "pro" | "enterprise"
  - trialEndsAt, subscriptionStatus

  members/{userId}                    # sub-collection: who has access to this business
    - role: "owner" | "manager" | "staff"
    - invitedAt, joinedAt

  products/{productId}                # skipped entirely for service-type businesses
    - name, quantity, lowStockThreshold, costPrice, sellPrice
    - updatedAt, updatedBy

  sales/{saleId}                      # also used for "Job/Service" entries
    - type: "sale" | "job"
    - itemName / serviceName, quantity, amount, customerName (optional)
    - createdAt, createdBy, syncStatus

  expenses/{expenseId}
    - amount, category, type: "fixed" | "variable"
    - createdAt, createdBy

  debts/{debtId}
    - direction: "receivable" | "payable"
    - counterpartyName, amount, dueDate, status: "unpaid" | "paid"
    - createdAt, createdBy

  goals/{goalId}
    - description, targetMetric, targetValue, durationMonths
    - progress, createdAt

  alerts/{alertId}
    - severity: "critical" | "warning" | "info"
    - sourceModule, message, read: boolean
    - createdAt

  auditLog/{logId}
    - actorId, actorName, action, field, oldValue, newValue
    - timestamp

  chatHistory/{messageId}
    - sender: "user" | "clario"
    - text, routedModule, createdAt

users/{userId}
  - name, email, phone, defaultBusinessId
  - businesses: [businessId1, businessId2, ...]   # for multi-business support
```

**Key design decisions baked in:**
- Every business-scoped collection lives *under* `businesses/{businessId}` — this makes security rules simple (one rule: "can this user read this business?") and queries naturally scoped/cheap.
- `sales` documents store **deltas** (e.g., `quantityChange: -2`) for inventory-linked entries, not absolute values — this is what makes offline conflict-free sync actually work (explained in Section 5).
- `auditLog` is append-only — never edited, only added to — which makes it a trustworthy record and doubles as the conflict-safety net.

---

## 4. Security Rules (role enforcement, conceptual)

Actual `firestore.rules` file (simplified to show the logic):

```
match /businesses/{businessId} {
  allow read: if isMember(businessId);

  match /products/{productId} {
    allow read: if isMember(businessId);
    allow write: if isMember(businessId) && hasRole(businessId, ["owner", "manager", "staff"]);
  }

  match /settings/{doc} {
    allow write: if hasRole(businessId, ["owner"]);   // only owner can change billing/settings
  }

  match /auditLog/{logId} {
    allow read: if hasRole(businessId, ["owner", "manager"]);
    allow write: if false;   // only Cloud Functions can write audit logs — never the client directly
  }
}

function isMember(businessId) {
  return exists(/databases/$(database)/documents/businesses/$(businessId)/members/$(request.auth.uid));
}

function hasRole(businessId, allowedRoles) {
  return get(/databases/$(database)/documents/businesses/$(businessId)/members/$(request.auth.uid)).data.role in allowedRoles;
}
```

This means: even if someone tampers with the app's frontend code, the **database itself** refuses any request that doesn't match their real role — security enforced at the source of truth, not just hidden in the UI.

---

## 5. Offline Delta-Sync Mechanism

1. While offline, every action (sale, expense, stock change) is written to **local storage** (via Firestore's built-in offline persistence) as a **delta** — e.g., `{ productId: "abc", quantityChange: -2 }`, not `{ quantity: 8 }`.
2. When the device reconnects, Firestore syncs each queued delta to the server.
3. A Cloud Function trigger (`onSaleCreated`) applies the delta atomically to the real stock count using a Firestore **transaction** — so even if two staff sold the same product offline simultaneously, both deltas apply correctly, in any order, with no data loss.
4. Every applied change writes an `auditLog` entry automatically — so the owner can always see exactly what happened and when.
5. For the rare *absolute* edits (e.g., correcting a stock count after a physical audit), last-write-wins by timestamp — logged clearly as a "correction" in the audit trail, distinct from normal sales.

---

## 6. What You'll Install (VS Code + Chrome only, no Xcode/Android Studio needed for MVP)

- **Node.js** (LTS version) — JavaScript runtime, required for everything
- **Firebase CLI** (`npm install -g firebase-tools`) — deploy functions, rules, hosting
- **VS Code extensions:** ESLint, Prettier, Tailwind CSS IntelliSense, Firebase (optional)
- **Git** — version control (you'll want this from day one)
- A **Firebase project** (created free on console.firebase.google.com)
- A **Gemini API key** (from Google AI Studio, free tier)
- A **Paystack account** (test mode keys to start)

*(Note: you mentioned Xcode/Android Studio — genuinely not needed for the PWA MVP. Only relevant later if/when we wrap the app with Capacitor for native App Store/Play Store distribution — I'll flag clearly when that point comes.)*

---

## 7. Cost & Scale Notes

- Firebase + Cloud Functions scale automatically — no manual server provisioning.
- Firestore reads are the main cost driver at scale — the data model above (business-scoped sub-collections, delta-based writes) keeps queries small and cheap.
- Gemini is only called from the AI chat and report generation — not for every sale/expense log (those are pure deterministic code) — keeping AI cost proportional to actual conversational usage, not raw data volume.
- Firebase Hosting is CDN-backed by default, so app load speed stays fast globally without extra configuration.
