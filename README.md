# Akenmed Healthcare — Vercel deployment edition

This is the **separate Vercel edition** of the rebuilt Akenmed Healthcare website. It preserves the corporate pages, four supplied product artworks, customer registration, staff/admin workspaces, product catalogue, enquiries, manual purchase-request workflow, email OTP, role permissions, audit history, and encrypted backup features.

## Architecture: Vercel frontend + persistent backend

This is deliberately a **hybrid deployment**, not a claim that the SQLite backend runs inside Vercel Functions:

```text
Visitor's browser
       │ HTTPS (one website origin)
       ▼
Vercel static site + CDN
  ├── HTML, CSS, JavaScript and product artwork
  ├── /api/*   ───────────┐
  └── /media/* ──────────┤ external-origin proxy
                         ▼
             api.your-domain.example (HTTPS)
             Hostinger VPS / Linux VPS
               ├── Node.js application
               ├── SQLite database on persistent volume
               ├── uploaded product images
               ├── encrypted backup archive storage
               ├── Resend email OTP/notifications
               └── optional MSG91 SMS fallback
```

**Why the backend remains on a VPS:** the original application uses `node:sqlite`, a long-running Node.js process, local media files, and scheduled encrypted backups. Vercel's deployment filesystem and function lifecycle are not a replacement for the persistent volume and scheduled worker this application expects. The Vercel frontend proxies API and media requests to the VPS under the same browser origin. Vercel's routing configuration attaches a secret origin header, and the backend rejects requests that do not carry the correct secret.

The browser continues to call same-origin paths such as `/api/products`; session cookies are issued for the Vercel website origin. Do not point the browser directly at the backend hostname.

## What is included

- `public/` — the complete website frontend and product image assets published by Vercel.
- `vercel.json` — static output, clean URLs, `/product/:slug` page routing, secure headers, `/api/*` and `/media/*` proxy routes.
- `backend/` — the full persistent Node.js + SQLite service and Docker/Caddy deployment.
- `docs/VERCEL-DEPLOYMENT.md` — the full two-part deployment procedure.
- `docs/ARCHITECTURE.md`, `docs/WEBSITE-MAP.md`, `docs/API-MAP.md` and `docs/FILE-STRUCTURE.md` — project maps and technical documentation.

## Deployment order

1. Choose the final Vercel production website domain, for example `https://akenmed-healthcare.vercel.app` or your custom domain.
2. Deploy the backend folder to a Linux VPS on a separate API hostname such as `https://api.your-domain.in`.
3. Configure the same random `VERCEL_ORIGIN_SECRET` in the backend `.env` and Vercel's `ORIGIN_SECRET` environment variable. Configure the backend `APP_ORIGIN` to the exact Vercel website origin.
4. Deploy this repository's root folder to Vercel. Set Vercel's `BACKEND_ORIGIN` to the backend API origin.
5. Test public pages, `/api/health`, customer registration, email verification, staff OTP, role access, enquiries, product upload, media delivery, backup creation and restore on staging.

Read [`docs/VERCEL-DEPLOYMENT.md`](docs/VERCEL-DEPLOYMENT.md) before deploying. It includes exact environment-variable names and commands.

## Important: repository root layout

After extracting the Vercel ZIP, upload the contents directly to the GitHub repository root. The correct layout has `vercel.json`, `package.json`, `public/`, and `backend/` at the same level. Do not leave them nested under an extra `akenmed-healthcare-vercel/` directory unless you also set Vercel Root Directory to that exact folder.

## Vercel project settings

The supplied `vercel.json` configures the project for the **Other** framework, skips the build command, and publishes `public/`. In Vercel Project Settings, use the repository root as Root Directory. Do not set the Root Directory to `backend` or `public`.

Vercel production environment variables:

- `BACKEND_ORIGIN` — e.g. `https://api.your-domain.in` (origin only; no `/api` suffix).
- `ORIGIN_SECRET` — the same long random secret configured as `VERCEL_ORIGIN_SECRET` in backend `.env`.

Keep `ORIGIN_SECRET` private. Do not place either variable in frontend JavaScript, HTML or a committed file. Set both for the Production environment. Preview deployments require a matching staging backend whose `APP_ORIGIN` is that preview's exact origin; production backend origin checks intentionally reject arbitrary preview origins.

## Feature and compliance boundaries

The site is a **corporate catalogue, account, enquiry and manually reviewed purchase-request portal**. It does not perform online medicine checkout, accept payment, validate prescriptions, or dispatch medicines. Payment enablement is intentionally blocked in the backend. Do not bypass the guard by adding a frontend switch; a compliant payment flow needs legal and product eligibility review plus written payment-provider approval and a separately implemented, verified checkout/webhook workflow.

The four product records are seeded from the provided artwork and marked unverified. Validate names, ingredients, dosage forms, pack sizes, classifications, approvals, labels and claims against current approved company documents before publishing. Legal and privacy pages are starter templates and must be approved/completed by Akenmed before forms and customer onboarding are enabled.

## Testing

Run the Vercel config/structure checks from this project root:

```bash
npm test
npm run check
```

Run the backend integration and security tests:

```bash
cd backend
npm test
```

The checks are local code and integration tests. They do not prove that your live DNS, Vercel project settings, Hostinger firewall, TLS, Resend sender, MSG91 template, provider account, off-site backup or restore procedure is correct. Verify those on staging before public production traffic.

## Current limitations

- The backend is not hosted by Vercel; a persistent VPS is required for this build.
- The live SQLite file is not whole-file encrypted. Selected sensitive fields and backup archives are AES-256-GCM encrypted. Enable VPS disk/volume encryption and maintain an off-site encrypted backup copy.
- Payment, online checkout, prescription upload and fulfilment are disabled/not implemented.
- No service can be guaranteed immune to attack or downtime. Keep Vercel, VPS, DNS, Resend and MSG91 accounts protected with MFA and maintain patching, monitoring and tested restores.

## Initial product catalogue

The first database initialization/migration creates the four supplied products (A-sure D3, Hemeken-XT, Esoken-40 and Esoken-D) in the `Medicines` category. The public catalogue opens with Medicines selected. Admin → Products defaults new records to Medicines, while still allowing an administrator to enter another category. Existing databases are migrated once without deleting the persistent database or uploaded media. For an update, deploy the new `public/` files to Vercel **and** rebuild the included backend on the existing VPS volume; never run `docker compose down -v` during this update.

## Navigation access links

- **Admin login** is shown in the slim top bar and opens `/admin` (the administrator/staff workspace sign-in screen).
- **Make an enquiry** in the main navigation opens a menu with Send an enquiry, Customer login (`/account`), and Staff login (`/staff`).
- On phones, open the main navigation with the menu icon; the same Make an enquiry menu is available inside it.

This is a navigation-only update. Authentication routes, password handling, OTP verification, user registration and role-based authorisation remain unchanged.
