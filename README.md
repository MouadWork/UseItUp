# UseItUp

**Don't waste it. Use it before it's gone.**

UseItUp is a food-waste prevention web app built for **GenHacks 2026**. It keeps track of the food in your fridge and pantry, tells you what to eat first and why, reminds you before dates pass, and shows how much food and money you've saved.

- **Frontend:** React 19 + TypeScript, Vite, Tailwind CSS, Recharts, ZXing barcode scanning
- **Backend:** Python 3 + FastAPI. **All business logic lives here**: the Eat First priority engine, reminders and savings calculations
- **Data & auth:** Firebase Authentication and Cloud Firestore

---

## Contents

1. [The problem](#the-problem)
2. [Features](#features)
3. [How it works](#how-it-works)
4. [Architecture](#architecture)
5. [Tech stack](#tech-stack)
6. [Project structure](#project-structure)
7. [Getting started](#getting-started)
8. [Firebase setup](#firebase-setup)
9. [Environment variables](#environment-variables)
10. [Running the app](#running-the-app)
11. [Deployment (Firebase Hosting + Cloud Run)](#deployment-firebase-hosting--cloud-run)
    - [Alternative: Vercel + Render (previous plan, kept as a fallback)](#deployment-vercel--render)
12. [Testing](#testing)
13. [Security](#security)
14. [API reference](#api-reference)
15. [Demo walkthrough](#demo-walkthrough)
16. [Screenshots](#screenshots)
17. [Limitations and future improvements](#limitations-and-future-improvements)

---

## The problem

Households throw away food because they forget what they have, forget the dates, buy things they already own, and don't know what to eat first. UseItUp keeps one simple inventory, ranks it by urgency, reminds you in time, and shows your impact.

## Features

| Feature | What it does |
|---|---|
| **Accounts** | Email/password sign-up and sign-in (Firebase Authentication), protected pages, a profile per user. Every user only ever sees their own data. |
| **Inventory** | Add, edit and delete food; search; filter by category, status (in date / expired / eaten / wasted) and priority; mark items as eaten or wasted, with confirmation. |
| **Eat First** | A Python priority engine ranks every item and explains why ("The use-by date is tomorrow."). Expired food is **never** recommended. Use-by and best-before dates are worded differently. |
| **Reminders** | In-app notifications for food due today, tomorrow or within 3 days. No duplicates, a read/unread state, and an unread badge in the navigation. |
| **Dashboard** | Greeting, key numbers, Eat First, "past its date" warning, coming up this week, recently added, and an impact snapshot. |
| **Impact** | Weekly and 30-day charts of food eaten vs. wasted and money saved vs. wasted, the all-time waste rate, and a transparent breakdown of how savings are counted. All amounts are labelled as **estimates**. |
| **Barcode scanning** | Scan with the phone or laptop camera (or type the code). The product is looked up on **Open Food Facts** and fills in the name, category and photo, never overwriting what you typed. Dates and prices are always entered by you. |
| **Settings** | Name, time zone (decides what "today" is) and display currency (USD by default; 29 currencies). Changing currency **only changes the label**: there's no conversion and no exchange rates. |

Responsive from 390 px phones to large desktops: a bottom navigation bar with a central **+** button on phones and tablets, and a sidebar on laptops and desktops.

## How it works

### Eat First priority (Python: `backend/app/services/priority_service.py`)

Days remaining are calculated in the **user's own time zone**.

| Condition | Priority |
|---|---|
| No expiration date | Unknown (never invented) |
| Date has passed | Expired: "needs a decision", never in Eat First |
| Today or tomorrow | Critical |
| In 2–3 days | High |
| In 4–7 days | Normal |
| More than 7 days | Low |

Eat First shows the Critical and High items, most urgent first (ties: use-by before best-before, then name). Expired use-by items say "Do not eat"; expired best-before items say UseItUp doesn't recommend eating them. No text ever claims that food is "safe".

### Savings (Python: `backend/app/services/analytics_service.py`)

- An item counts as **saved** only if it was marked eaten **on or before** its date (in the user's time zone).
- Only prices the user entered are used. Items without a price are counted but **never given a money value**.
- Items eaten late, or without a date, are not counted. Adding food never counts as saving.
- Wasted value = the prices of items marked wasted.
- Money is calculated with `Decimal` and rounded to the currency's minor unit (2 for USD, 0 for JPY, 3 for TND).

### Reminders (Python: `backend/app/services/notification_service.py`)

Created when the dashboard or notifications are opened (no background jobs needed). Each reminder has a fixed ID, `{food}_{kind}_{date}`, so it can only exist once. Reminders are removed when the item is eaten, wasted, deleted or re-dated.

## Architecture

```mermaid
flowchart LR
  subgraph Browser["Browser: React + TypeScript"]
    UI["Pages and components"]
    AUTH["Firebase Auth SDK (auth only)"]
  end
  UI -- "sign up / sign in" --> AUTH
  AUTH <--> FA["Firebase Authentication"]
  UI -- "/api/* + Bearer ID token" --> API["FastAPI backend: Python business logic"]
  API -- "verify ID token" --> FA
  API -- "Admin SDK" --> FS[("Cloud Firestore")]
  API -- "barcode lookup" --> OFF["Open Food Facts"]
  UI -. "direct access denied by rules: 403" .-> FS
```

- The browser only uses Firebase **Authentication**. The Firestore SDK isn't even installed in the frontend.
- Every API request carries the user's Firebase ID token. The backend verifies it, and the verified user ID is the only thing used to find that user's data, which lives under `users/{uid}/...`.
- `firestore.rules` denies all direct client access. Only the backend (Admin SDK) reads and writes Firestore.
- In development, Vite proxies `/api` to FastAPI, so there's no CORS setup, and phones on the same network work too.

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 19, TypeScript 7 (strict), Vite 8, Tailwind CSS 4, React Router 7, Recharts 3, lucide-react, @zxing/browser |
| Auth (client) | `@firebase/app` + `@firebase/auth` (Authentication only) |
| Backend | Python 3.11+ (developed on 3.13), FastAPI, Pydantic 2, Uvicorn, firebase-admin, httpx |
| Data | Cloud Firestore, Firebase Authentication |
| Product data | Open Food Facts API (through the backend) |
| Tests | Pytest (backend), playwright-core browser E2E against the real stack |

## Project structure

```
UseItUp/
├── backend/
│   ├── app/
│   │   ├── main.py              FastAPI app
│   │   ├── config.py            settings from backend/.env
│   │   ├── firebase.py          lazy Firebase Admin initialisation
│   │   ├── security.py          ID-token verification
│   │   ├── dependencies.py      auth + per-request context
│   │   ├── routers/             users, foods, dashboard, notifications, products, meta
│   │   ├── services/            priority, analytics, notifications, foods, users, product lookup
│   │   ├── repositories/        Firestore + in-memory implementations
│   │   ├── models/ schemas/     domain models and request/response schemas
│   │   └── utils/               dates (time zones), currencies
│   ├── scripts/                 Firebase smoke test, E2E cleanup and seeding helpers
│   ├── tests/                   237 Pytest tests (no Firebase needed)
│   ├── Dockerfile               Cloud Run container (app/ + requirements only)
│   ├── .dockerignore / .gcloudignore   keep .env and keys out of builds and uploads
│   ├── requirements.txt / requirements-dev.txt
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── auth/                AuthProvider, route guards, login/register UI
│   │   ├── components/          ui/, layout/, food/, dashboard/, impact/
│   │   ├── features/scanner/    camera barcode scanner (lazy-loaded)
│   │   ├── lib/                 API client, endpoints, formatting, time zones
│   │   ├── notifications/       unread-count provider
│   │   └── pages/               one file per page (all lazy-loaded)
│   ├── e2e/                     browser end-to-end suites + `npm run e2e` runner
│   └── .env.example
├── firebase.json                Firestore rules + Hosting (SPA routing, /api/** → Cloud Run, headers)
├── firestore.rules · .firebaserc
└── README.md
```

## Getting started

### Prerequisites

| Tool | Version |
|---|---|
| Python | 3.11 or newer (tested with 3.13.2) |
| Node.js | 22.12 or newer (tested with 22.14) |
| A Firebase project | Authentication (Email/Password) and Cloud Firestore |
| Chrome, Edge or Chromium | Only for the E2E tests |

### Install

```bash
git clone https://github.com/MouadWork/UseItUp.git
cd UseItUp

# Backend
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate    macOS/Linux: source .venv/bin/activate
pip install -r requirements-dev.txt
cd ..

# Frontend
cd frontend
npm ci
cd ..
```

## Firebase setup

1. **Create a project** at <https://console.firebase.google.com> (Google Analytics isn't needed).
2. **Authentication** → Get started → Sign-in method → enable **Email/Password**.
3. **Firestore Database** → Create database → production mode → pick a location near you.
4. **Security rules:** publish the rules from [`firestore.rules`](firestore.rules) (deny all direct client access). Either paste them in the console, or run `firebase deploy --only firestore:rules` with the Firebase CLI.
5. **Web app config** (for the frontend): Project settings → General → Your apps → **`</>` Web** → register an app and copy the `firebaseConfig` values into `frontend/.env`.
6. **Service-account key** (for the backend): Project settings → Service accounts → **Generate new private key**. Save it as `backend/serviceAccountKey.json`.

> ⚠️ The service-account key gives full admin access to your project. Never commit it, never share it, and never put it in the frontend. If it leaks, delete it in Google Cloud Console → IAM → Service accounts → Keys. It's git-ignored by default.

## Environment variables

Copy the examples and fill them in. Real `.env` files are git-ignored.

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

**`backend/.env`**

| Variable | Example | Purpose |
|---|---|---|
| `FIREBASE_CREDENTIALS_PATH` | `serviceAccountKey.json` | Path to the service-account key (relative to `backend/`) |
| `FIREBASE_PROJECT_ID` | `your-project-id` | Your Firebase project ID |
| `CORS_ORIGINS` | `http://localhost:5173,https://localhost:5173` | Allowed browser origins (only needed without the Vite proxy) |
| `OPEN_FOOD_FACTS_URL` | `https://world.openfoodfacts.org` | Product lookup service |
| `OPEN_FOOD_FACTS_TIMEOUT_SECONDS` | `6` | Lookup timeout |

**`frontend/.env`**: Firebase **Web App** config. These values identify the project and aren't secret, but they stay out of git.

| Variable | Example |
|---|---|
| `VITE_FIREBASE_API_KEY` | from `firebaseConfig.apiKey` |
| `VITE_FIREBASE_AUTH_DOMAIN` | `your-project-id.firebaseapp.com` |
| `VITE_FIREBASE_PROJECT_ID` | `your-project-id` |
| `VITE_FIREBASE_STORAGE_BUCKET` | `your-project-id.firebasestorage.app` |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | from `firebaseConfig` |
| `VITE_FIREBASE_APP_ID` | from `firebaseConfig` |
| `VITE_API_BASE_URL` | *(empty)*: same origin; Vite proxies `/api` to the backend |

If a required frontend value is missing, the app shows a "Configuration needed" screen that lists the missing variable names.

## Running the app

Open two terminals:

```bash
# 1) Backend: http://127.0.0.1:8000  (interactive API docs at /docs)
cd backend
.venv\Scripts\python -m uvicorn app.main:app --reload      # Windows
# .venv/bin/python -m uvicorn app.main:app --reload        # macOS/Linux

# 2) Frontend: http://localhost:5173
cd frontend
npm run dev
```

Production build: `npm run build` (type check + Vite build into `frontend/dist`).

### Phone testing with the camera (HTTPS mode)

Browsers only allow the camera on secure (HTTPS) pages. For a phone on the same Wi-Fi:

```bash
cd frontend
npm run dev:https
```

Vite serves `https://<your-computer's-IP>:5173` with a self-signed certificate. Open the **Network** address it prints on your phone, accept the certificate warning (expected in development), sign in, then go to **Add food → Scan**. API calls still go through the proxy to the backend on your computer.

## Deployment (Firebase Hosting + Cloud Run)

This is the recommended production setup. Everything runs in your existing Firebase / Google Cloud project.

```
Phone ──HTTPS──► Firebase Hosting  https://<PROJECT_ID>.web.app
                   ├─ pages and /assets ──► the built React app (frontend/dist)
                   └─ /api/** ──rewrite──► Cloud Run service "useitup-api" (europe-west1, FastAPI)
                                             ├─ Firestore + ID-token verification via the
                                             │  service's own identity (no key file in the cloud)
                                             └─ Open Food Facts
```

- **Same origin:** the browser calls `/api/...` on the Hosting domain, exactly as in local development. `VITE_API_BASE_URL` stays **empty**, CORS isn't involved, and the camera works because the site is HTTPS.
- **No service-account key in the cloud:** on Cloud Run, when `FIREBASE_CREDENTIALS_PATH` isn't set, the backend uses **Application Default Credentials**, the Cloud Run service's own identity (see `backend/app/firebase.py`). Give that identity only the **Cloud Datastore User** role.
- **No caching of private data:** every `/api` response, including errors, carries `Cache-Control: no-store`, so Hosting's CDN never stores it.

### Billing (read first)

Cloud Run, and Hosting rewrites to Cloud Run, require the **Blaze (pay-as-you-go)** plan, which links a Google Cloud **billing account** (a payment card) to the project.
- Blaze still includes the free monthly allowances (Cloud Run requests and CPU time, Cloud Build minutes, a little Artifact Registry storage, Hosting storage and transfer, Firestore quotas). Check Google's pricing pages for the current figures.
- A demo-sized app normally costs **$0 to a few cents** a month, mostly container-image storage. Delete old images in Artifact Registry after a few deploys.
- Create a **budget alert** (Cloud Console → Billing → Budgets & alerts, e.g. $5). A budget only **alerts**; it doesn't stop charges. The real cap is Cloud Run's `--max-instances`.

### One-time setup

1. Firebase Console → upgrade the project to **Blaze**, then create the budget alert.
2. Install the [Google Cloud CLI](https://cloud.google.com/sdk/docs/install), then:
   ```bash
   gcloud auth login
   gcloud config set project <PROJECT_ID>
   gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com
   # Least-privilege identity for the API (Firestore access only)
   gcloud iam service-accounts create useitup-api --display-name "UseItUp API (Cloud Run)"
   gcloud projects add-iam-policy-binding <PROJECT_ID> \
     --member "serviceAccount:useitup-api@<PROJECT_ID>.iam.gserviceaccount.com" \
     --role roles/datastore.user
   ```
3. Firebase CLI: `firebase login` with the project owner's account. `.firebaserc` already points at the project.

### Deploy the backend (Cloud Run)

```bash
gcloud run deploy useitup-api --source backend --region europe-west1 \
  --service-account useitup-api@<PROJECT_ID>.iam.gserviceaccount.com \
  --allow-unauthenticated \
  --min-instances 0 --max-instances 2 --concurrency 40 \
  --cpu 1 --memory 512Mi --timeout 60 \
  --set-env-vars "^;^ENVIRONMENT=production;FIREBASE_PROJECT_ID=<PROJECT_ID>;CORS_ORIGINS=https://<PROJECT_ID>.web.app,https://<PROJECT_ID>.firebaseapp.com"
```

- `--source backend` builds `backend/Dockerfile` with Cloud Build. `backend/.gcloudignore` makes sure `.env` and service-account keys are **never uploaded**, and the image only contains `requirements.txt` and `app/`.
- `--allow-unauthenticated` is needed so Firebase Hosting can reach the service. Every data endpoint still requires a valid Firebase ID token.
- **Cost protections:** `--min-instances 0` (nothing runs while idle), `--max-instances 2` (caps a traffic spike), small instances, a 60-second timeout.
- Don't set `FIREBASE_CREDENTIALS_PATH` on Cloud Run.

### Deploy the frontend (Firebase Hosting)

```bash
firebase deploy --only hosting
```

`firebase.json` builds the frontend first (`npm --prefix frontend run build`, using your local `frontend/.env` with `VITE_API_BASE_URL` **empty**), uploads `frontend/dist`, and routes:
- `/api/**` → Cloud Run `useitup-api` in `europe-west1`.
- Any path without a file extension → `index.html`, so deep links like `/inventory/abc` work. A missing file under `/assets/` returns a real 404.
- Hashed assets are cached for a year. Security headers are applied, including `Permissions-Policy` that allows the camera on this site only.

`<PROJECT_ID>.web.app` and `<PROJECT_ID>.firebaseapp.com` are Firebase Auth authorized domains by default. Check them under Authentication → Settings.

### After deploying

- `https://<PROJECT_ID>.web.app/api/health` → `{"status":"ok"}`
- Browser suites against the live site: `E2E_BASE_URL=https://<PROJECT_ID>.web.app npm run e2e` (from `frontend/`; needs the local `.env` files for test-account cleanup).

## Deployment (Vercel + Render)

> **Previous plan, kept as a fallback** until the Firebase Hosting + Cloud Run deployment is verified. Use one setup or the other, not both.

The frontend is a static site on **Vercel**. The FastAPI backend runs on **Render**. Both use your existing Firebase project.

```
Browser ──HTTPS──► Vercel (React build)
   └──HTTPS + Firebase ID token──► Render (FastAPI) ──► Firestore / Firebase Auth, Open Food Facts
```

The frontend calls the backend **directly** (`VITE_API_BASE_URL`). The backend only accepts browser requests from the origins listed in `CORS_ORIGINS`. Deploy the backend first, because the frontend needs its URL.

### 1. Backend on Render

New → **Web Service** → connect the GitHub repository, then set:

| Setting | Value |
|---|---|
| Root Directory | `backend` |
| Runtime | Python |
| Build Command | `pip install -r requirements.txt` |
| Start Command | `uvicorn app.main:app --host 0.0.0.0 --port $PORT` |
| Health Check Path | `/api/health` |
| Instance type | Free |

**Environment variables**

| Key | Value |
|---|---|
| `PYTHON_VERSION` | `3.13.2` |
| `ENVIRONMENT` | `production` |
| `FIREBASE_PROJECT_ID` | `your-project-id` |
| `FIREBASE_CREDENTIALS_PATH` | `/etc/secrets/serviceAccountKey.json` |
| `CORS_ORIGINS` | `https://<your-vercel-project>.vercel.app` (fill in after step 2) |

**Secret file:** Environment → Secret Files → add a file named `serviceAccountKey.json` and paste the contents of your service-account key. Render mounts it at `/etc/secrets/serviceAccountKey.json`. It's never stored in GitHub.

When it's live, `https://<your-render-service>.onrender.com/api/health` returns `{"status":"ok"}`.

### 2. Frontend on Vercel

Add New → **Project** → import the GitHub repository and set **Root Directory** to `frontend`. Build settings come from [`frontend/vercel.json`](frontend/vercel.json):
- Vite build into `dist`.
- Every route is rewritten to `index.html`, so links like `/inventory/abc` survive a refresh.
- Long-term caching for hashed assets.
- Security headers, including `Permissions-Policy` that allows the **camera** only on this site.

**Environment variables** (Production): the six `VITE_FIREBASE_*` values from your Firebase Web App config, plus:

| Key | Value |
|---|---|
| `VITE_API_BASE_URL` | `https://<your-render-service>.onrender.com` (no trailing slash) |

`VITE_*` values are built into the JavaScript bundle. That's expected for the Firebase Web App config, which is public by design. Never put server secrets in `VITE_*` variables.

### 3. Connect them

1. On Render, set `CORS_ORIGINS` to your exact Vercel URL, e.g. `https://<your-vercel-project>.vercel.app`. Render redeploys automatically.
2. In the Firebase Console → Authentication → Settings → **Authorized domains**, add `<your-vercel-project>.vercel.app`.

### Notes

- **Cold starts:** Render's free plan sleeps after about 15 minutes without traffic. The first request afterwards can take 30–60 seconds while it wakes. The app keeps showing its loading state, and offers Retry if a request fails. Before a demo, open `/api/health` once to wake it.
- **Preview deployments:** Vercel preview URLs aren't in `CORS_ORIGINS`, so they can't call the API. Only the production domain can.

## Testing

| What | Command | Needs Firebase? |
|---|---|---|
| Backend unit + API tests (237) | `cd backend && .venv\Scripts\python -m pytest` | No (in-memory fakes) |
| Real Firebase smoke test (21 checks) | `cd backend && .venv\Scripts\python scripts\firebase_smoke_test.py` | Yes |
| Frontend type check | `cd frontend && npm run typecheck` | No |
| Production build | `cd frontend && npm run build` | No |
| **Browser end-to-end suites** | `cd frontend && npm run e2e` | Yes |

### End-to-end tests (`npm run e2e`)

The E2E suites drive a real browser against the real backend, the Firebase project in your `.env` files, and live Open Food Facts lookups.

- **Browser:** uses your installed Chrome/Edge through `playwright-core` (no browser download). Set `CHROME_PATH` if it isn't found.
- **Servers:** if `http://localhost:5173/api/health` doesn't answer, the runner starts the backend and Vite itself and stops them afterwards.
- **Temporary accounts:** each suite creates accounts named `e2e-<runId>-<name>@example.com`. After every suite, pass or fail, `backend/scripts/e2e_cleanup.py` deletes exactly those accounts and their Firestore data.
- **Run selected suites:** `npm run e2e -- auth scan`
- **Screenshots:** saved to `frontend/e2e/artifacts/` (git-ignored).

| Suite | Covers |
|---|---|
| `auth` | Route protection, registration (name + time zone saved), sign-in, sign-out, friendly errors, token refresh, no sign-out on 5xx/network errors, sign-out on a persistent 401 |
| `inventory` | Validation (client + server), add/edit/delete, list order = API, search and filters, Eat First, consume/waste with confirmations, error/retry, isolation between two users |
| `dashboard` | Every number matches `/api/dashboard/summary`, reminders (no duplicates, read state, unread badge, mark all), savings updates, isolation |
| `impact` | Week and month views and charts match `/api/dashboard/impact`, missing prices, empty and error states, mobile overflow, isolation |
| `profile` | Settings persistence, only changed fields sent, currency label without conversion, validation, unsaved-changes prompt, isolation |
| `name-repair` | Name restored if sign-up is interrupted |
| `scan` | Real camera pipeline (a generated EAN-13 video as a fake camera), Open Food Facts prefill without overwriting, unknown and partial products, permission denied, no camera, busy, insecure origin, manual entry |
| `responsive` | Every page at 390 / 768 / 1024 / 1440 px: no horizontal overflow and the right navigation |

## Security

- **Authentication:** Firebase ID tokens are verified by the backend on every request. On a 401 the client refreshes the token once, and signs out only if the session is really invalid (never because of network or server errors).
- **Isolation:** data lives under `users/{uid}`, and the UID comes only from the verified token. Another user's IDs return 404 (no leak that they exist). This is covered by the API tests and both browser suites.
- **Firestore rules:** all direct client access is denied. The smoke test confirms **403** for direct reads, even for a signed-in user's own data.
- **Validation:** Pydantic rejects unknown fields, so clients can't set `status`, owner IDs or timestamps.
- **No caching of private data:** every `/api` response, errors included, is sent with `Cache-Control: no-store`.
- **Production credentials:** on Cloud Run the backend uses the service's own identity (Application Default Credentials). No service-account key file is deployed, and the container image only contains `requirements.txt` and `app/`.
- **Secrets:** `.env`, service-account keys, `*.pem` / `*.key` / `*.crt` and the dev HTTPS certificate are all git-ignored.
- **Dependencies:** no known vulnerabilities at the time of the final check (`npm audit` and `pip-audit`).

## API reference

Interactive docs: `http://127.0.0.1:8000/docs`. Everything except `/api/health` and `/api/currencies` requires `Authorization: Bearer <Firebase ID token>`.

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health` | Health check |
| GET | `/api/currencies` | Supported currencies |
| GET / PATCH | `/api/users/me` | Profile (created on first call) / update name, time zone, currency |
| GET / POST | `/api/foods` | List (`q`, `category`, `status`, `priority`) / create |
| GET / PATCH / DELETE | `/api/foods/{id}` | Read / partial update / delete |
| POST | `/api/foods/{id}/consume` · `/waste` | Mark as eaten / wasted (final) |
| GET | `/api/dashboard/summary` | Dashboard data, Eat First, savings, unread count |
| GET | `/api/dashboard/impact?period=week\|month` | Charts, totals and breakdown |
| GET | `/api/notifications` · PATCH `/api/notifications/{id}/read` | Reminders |
| GET | `/api/products/barcode/{code}` | Open Food Facts lookup (6–14 digits) |

Errors always look like `{"error": {"code": "...", "message": "...", "details": [...]}}`.

## Demo walkthrough

1. **Sign up.** Your name and your browser's time zone are saved to your profile.
2. **Add food.** Scan or type a barcode (e.g. `3017620422003`) to fill in the product, then add the date and price from the pack.
3. **Eat First.** The dashboard ranks your food and explains each item's urgency.
4. **Reminders.** The bell shows reminders for food due today, tomorrow or within 3 days.
5. **Eat something.** Tap **Ate it** on an Eat First item.
6. **Impact.** The estimated money saved, the charts and the waste rate update straight away.

## Screenshots

*Taken from a temporary test account created by the E2E suites; the data is test data.*

| Dashboard (desktop) | Inventory (desktop) |
|---|---|
| ![Dashboard](docs/screenshots/dashboard-desktop.png) | ![Inventory](docs/screenshots/inventory-desktop.png) |

| Impact (desktop) | Dashboard (phone) | Add food with barcode (phone) |
|---|---|---|
| ![Impact](docs/screenshots/impact-desktop.png) | ![Dashboard on a phone](docs/screenshots/dashboard-phone.png) | ![Barcode lookup on a phone](docs/screenshots/add-food-scan-phone.png) |

## Limitations and future improvements

**Current limitations**
- Reminders are in-app only (no push or email notifications).
- Consuming part of an item isn't supported; eaten and wasted apply to the whole item.
- Savings use the prices you enter; there's no currency conversion by design.
- The sign-in email can't be changed in the app.
- Open Food Facts doesn't provide expiration dates or prices, so they're always entered by hand.

**Ideas for later**
- Push or email reminders, and a scheduled reminder job.
- Partial consumption and quantity tracking.
- Shared household inventories.
- Recipe suggestions based on Eat First items.
- Deployment (Firebase Hosting + Cloud Run) and a CI pipeline running Pytest and the E2E suites.

---

Built for GenHacks 2026.
