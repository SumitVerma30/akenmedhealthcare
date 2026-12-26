# Vercel deployment guide — Akenmed Healthcare

**Deployment model:** Vercel serves the public frontend and proxies API/media traffic to the persistent Node.js backend on a Linux VPS. This is a hybrid deployment. It is the supported way to preserve the current SQLite, local image uploads and encrypted backup design without pretending those files are persistent inside Vercel Functions.

## 1. Decide the two hostnames

Choose:

- Website hostname: the Vercel production domain, for example `https://akenmed-healthcare.vercel.app` (or a custom domain assigned to the Vercel project).
- API hostname: a separate subdomain on a domain you control, for example `https://api.akenmedhealthcare.in`, pointing to the VPS.

The API hostname is not shown to visitors in the browser. The Vercel proxy keeps public API calls on the website origin, such as `https://akenmed-healthcare.vercel.app/api/products`.

Do not deploy the backend folder as the Vercel project root. The project root is the folder containing this `README.md`, `vercel.json`, `package.json`, `public/`, and `backend/`.

## 2. Prepare Vercel and choose the production website origin

1. Extract the ZIP. Its first-level contents should be `.gitignore`, `vercel.json`, `package.json`, `public/`, `backend/`, `docs/`, `scripts/` and `test/`. Push those contents directly to the repository root (not inside another nested folder) in a private or company-controlled GitHub repository. Do not add a backend `.env`, database, backup or customer data to Git.
2. In Vercel, choose **Add New → Project** and import the repository.
3. Name the project and establish its production domain. Use that exact HTTPS origin later in the backend `APP_ORIGIN` setting. A preview deployment has a different origin; production API access is intentionally strict.
4. In Project Settings → Build and Deployment, select **Other** as the Framework Preset. Root Directory must be `./`. The supplied `vercel.json` sets `framework: null`, disables the build command and publishes `public/`.
   The browser code remains ordinary static files under `public/assets/`; it is never imported or executed by Node.js. Product-detail slugs are mapped to the existing static `product.html` page, while `/api/*` and `/media/*` are the only paths sent to the VPS origin.
5. Add the environment variables listed in step 5 before the production deployment. For a 404 on every path, first check Vercel → Settings → Build and Deployment: Root Directory must be `./` (or the actual subfolder containing `vercel.json` if you intentionally kept a wrapper folder), and Output Directory must be `public`. You can create the project before the backend is live; API requests will return an origin/backend error until the backend is deployed.

Vercel references: [Static build configuration](https://vercel.com/docs/builds/configure-a-build), [project configuration](https://vercel.com/docs/project-configuration/vercel-json), [external-origin routing](https://vercel.com/docs/routing/rewrites).

## 3. Prepare the VPS and API DNS

Use a Linux VPS with SSH/root or sudo access and Docker Engine + Docker Compose plugin. This backend needs a persistent disk/volume for SQLite, image uploads and encrypted backup archives. A static/shared hosting plan is not suitable for the supplied Docker Compose setup.

At your DNS provider, create an `A` record for `api` (or your chosen API subdomain) pointing to the VPS IPv4 address. Add an `AAAA` record only if IPv6 is configured and reachable. Allow inbound TCP 80 and 443 in the VPS firewall; do not expose the app's internal port 3000 publicly.

Copy the **backend/** folder from this ZIP to a private folder on the VPS, for example `/opt/akenmed/backend`. The server's Caddyfile obtains HTTPS for `SITE_ADDRESS` and reverse-proxies to the app container.

## 4. Generate the shared origin secret and application secrets

Generate one long random origin secret on a trusted computer or the VPS:

```bash
openssl rand -hex 32
```

Copy the generated value securely. It is used twice:

- Backend `.env`: `VERCEL_ORIGIN_SECRET=<generated value>`
- Vercel Production environment: `ORIGIN_SECRET=<same generated value>`

The `vercel.json` proxy route sets `x-akenmed-origin-secret` using Vercel's environment-variable transform. The backend checks it using a timing-safe comparison and returns `403` to requests that bypass the Vercel proxy. Vercel's `set` transform replaces any visitor-supplied value, so visitors cannot choose the secret header themselves. The backend trusts `x-real-ip` only after this secret check; Vercel documents this header as the visitor's public IP. Do not put the secret in HTML, JavaScript, Git, a public issue or a chat message.

Generate a separate encryption key:

```bash
openssl rand -hex 32
```

Set it as `DATA_ENCRYPTION_KEY` in backend `.env`. Store a protected recovery copy outside the VPS and separately from encrypted backups. Do not rotate it without a documented data re-encryption migration.

Generate the initial administrator password hash from the backend folder:

```bash
npm run admin:hash
```

Use a unique password of at least 12 characters. Put only the generated scrypt hash in `ADMIN_PASSWORD_HASH`, never the plaintext password.

## 5. Configure backend `.env`

From `/opt/akenmed/backend`:

```bash
cp .env.example .env
chmod 600 .env
nano .env
```

Set every required field. Example structure (replace every placeholder):

```dotenv
NODE_ENV=production
PORT=3000
SITE_ADDRESS=api.your-domain.in
APP_ORIGIN=https://your-project.vercel.app
DATA_DIR=/data
TRUST_PROXY=true
DEV_OTP_MODE=false
VERCEL_ORIGIN_SECRET=<same value as Vercel ORIGIN_SECRET>
DATA_ENCRYPTION_KEY=<64 hex characters from openssl rand -hex 32>
ADMIN_EMAIL=your-admin@your-company-domain.in
ADMIN_PASSWORD_HASH=<scrypt hash generated by npm run admin:hash>
ADMIN_PHONE=
RESEND_API_KEY=<Resend API key>
EMAIL_FROM=Akenmed Healthcare <verified-sender@your-domain.in>
MSG91_AUTH_KEY=
MSG91_TEMPLATE_ID=
```

`APP_ORIGIN` is the exact website origin that visitors use, with `https://` and no trailing slash. If you change the Vercel production domain later, update this value and restart the backend. Do not set `APP_ORIGIN` to the API hostname.

Production startup checks require the origin secret, exact HTTPS `APP_ORIGIN`, encryption key, admin bootstrap credentials, and working Resend configuration. It fails closed when these required values are missing.

## 6. Configure Resend email OTP

Create a Resend account, verify the sending domain, and add the DNS records shown by Resend. Create an API key and set `RESEND_API_KEY` and `EMAIL_FROM` in backend `.env`. This is required for the first admin/staff OTP. Verify actual delivery to a company-controlled mailbox before opening the site to customers.

MSG91 is optional for admin SMS recovery. Configure `MSG91_AUTH_KEY` and `MSG91_TEMPLATE_ID`, verify the approved template and variables with MSG91, then enrol/test a phone inside Admin Settings. Do not rely on SMS fallback until it has been tested with your real provider account.

## 7. Start the backend

From `/opt/akenmed/backend`:

```bash
docker compose config
docker compose up -d --build
docker compose ps
docker compose logs -f app caddy
```

The Compose health check calls `/api/health` with the shared origin secret. Caddy should obtain a certificate for the API hostname when DNS resolves correctly and ports 80/443 are reachable.

Test the backend directly from the VPS (the secret is required):

```bash
curl -i \
  -H 'x-akenmed-origin-secret: <same shared secret>' \
  https://api.your-domain.in/api/health
```

Expected response: HTTP 200 and JSON like `{"status":"ok","database":"connected"}`. A request without the header should return HTTP 403. Do not add the secret to a public health monitoring URL; use a protected monitor or configure an internal check on the VPS.

## 8. Configure Vercel environment variables

In Vercel Project → Settings → Environment Variables, add these for **Production**:

| Name | Value |
|---|---|
| `BACKEND_ORIGIN` | `https://api.your-domain.in` — origin only, no `/api` suffix |
| `ORIGIN_SECRET` | The same random secret as backend `VERCEL_ORIGIN_SECRET` |

Do not expose these as `NEXT_PUBLIC_*` or `VITE_*` variables. They are server-side routing variables, not frontend configuration. Vercel uses them in the routing destination and request-header transform. If you change either value, redeploy the Vercel project.

The supplied `vercel.json` includes:

- `/api/*` → `BACKEND_ORIGIN/api/*`
- `/media/*` → `BACKEND_ORIGIN/media/*`
- a secret header transform on both paths
- `/product/:slug` → the product detail HTML page
- clean URLs and security headers

Vercel references: [Using environment variables in routes](https://vercel.com/docs/project-configuration/vercel-json#using-environment-variables-in-routes), [request headers](https://vercel.com/docs/headers/request-headers), [external-origin rewrites](https://vercel.com/docs/routing/rewrites).

## 9. Deploy the Vercel frontend

1. Open the imported Vercel project.
2. Confirm Root Directory is `./`, Framework Preset is **Other**, Build Command is empty/disabled, and Output Directory is `public`.
3. Redeploy Production after adding the two environment variables.
4. Check the deployment logs. There is no frontend bundling/build step; Vercel publishes the supplied static HTML, CSS, JS and images, plus the routing configuration.
5. Open the production URL and check the routes below.

Expected public paths:

- `/` — company homepage
- `/products` — product catalogue
- `/product/asure-d3` — product detail page
- `/account` — customer sign-in and registration
- `/staff` — authorised staff sign-in
- `/admin` — admin workspace
- `/api/health` — persistent backend health response
- `/api/products` — product list JSON

## Product catalogue: initial Medicines category

The initial database migration creates the four supplied launch products in a public `Medicines` category: A-sure D3, Hemeken-XT, Esoken-40 and Esoken-D. Existing databases created by earlier Akenmed builds are migrated once: these four launch records are moved into `Medicines`, their supplied artwork paths are repaired, and they are made visible in the public catalogue. The migration marker prevents it from overwriting later administrator edits. New products created from Admin → Products default to the `Medicines` category; the category field remains editable so administrators can add further categories.

When applying a catalogue update, update **both** deployment parts:

1. Deploy the updated repository root to Vercel so the product page and its assets are updated.
2. Deploy the included `backend/` folder to the existing VPS and rebuild the app with the same persistent Docker volume. Do not run `docker compose down -v`, delete the SQLite file, or replace the data volume. The one-time database migration runs automatically when the updated backend starts.
3. Check `https://YOUR-VERCEL-DOMAIN/api/products`; it should return four initial products, each with `category: "Medicines"`, and `categories` should include `Medicines`.

## 10. End-to-end staging checklist

Do not treat a successful static deployment as proof that the full platform is ready. Verify using test data and company-controlled email addresses:

1. All public pages, CSS, JavaScript, product images and clean URLs render.
2. `/api/health` returns HTTP 200 through the Vercel website domain.
3. `/api/health` on the backend API hostname without `x-akenmed-origin-secret` returns 403.
4. `/api/products` returns the four seeded product records.
5. Customer registration creates a record; email OTP verifies the account; password login and logout work.
6. Staff/admin sign-in completes password + email OTP; SMS fallback is tested only if configured.
7. Public staff registration is unavailable; only an admin can create or disable employee/admin accounts.
8. Employee permission grants and revocations take effect; employees cannot access unassigned areas.
9. Product uploads persist to the VPS volume and display through the Vercel `/media/*` route after app/container restart.
10. Enquiry submission, admin inbox, notification outbox and retry work with the real Resend sender.
11. Licence review, purchase-request workflow, audit log, retention cleanup and backup create/download/delete are verified.
12. Download an encrypted backup, make a separate off-site copy, and test restore into a separate empty environment using the original encryption key.
13. The payment API still reports disabled. Do not attempt real medicine payment/checkout in this release.

## 11. Preview deployments

The backend enforces one exact `APP_ORIGIN`. A Vercel preview deployment has a different domain, so browser state-changing requests will be rejected unless a separate staging backend is configured with that preview origin and its own secret. Do not weaken origin checking to allow every `*.vercel.app` hostname. Use the production domain only after the VPS backend has been verified, or create a dedicated staging VPS and Vercel Preview environment.

## 12. Troubleshooting

### Homepage works, but `/api/health` returns 500/502

- Check Vercel deployment logs and the backend's Caddy/app logs.
- Verify `BACKEND_ORIGIN` is an HTTPS origin with no path suffix.
- Verify `api` DNS points to the VPS and the API hostname certificate is valid.
- Check backend `.env` has the same `VERCEL_ORIGIN_SECRET` value as Vercel `ORIGIN_SECRET`.
- Check that Docker reports the app healthy and that the Compose health check includes the origin secret.

### API returns 403

The shared secret is missing/mismatched, or backend `APP_ORIGIN` does not exactly match the website origin for a state-changing request. Re-enter the secret on both platforms and redeploy/restart. Check for accidental spaces/newlines; do not print the secret in logs.

### Login works but the session is not retained

Confirm the website is served over HTTPS; ensure the proxy forwards `Set-Cookie` unchanged and browser requests use same-origin credentials (the supplied frontend already does this). Do not make frontend API calls directly to the API hostname.

### Images uploaded in Admin do not display

The static artwork lives in Vercel `public/assets`. Admin-uploaded images live in backend `/data/media`; the `/media/*` Vercel route must point to the same backend and secret-protected VPS storage volume.

### Admin OTP is not delivered

Check `RESEND_API_KEY`, verified sender/domain, DNS records and Resend event logs. Staff sign-in requires email OTP. If using SMS fallback, verify MSG91 credentials and the approved template.

## 13. Operations, backups and updates

- Keep the VPS Docker volumes persistent. Never remove `akenmed_data` during updates.
- The application creates encrypted local backups on its persistent VPS volume. Download/copy encrypted archives offsite and maintain a separate protected recovery copy of `DATA_ENCRYPTION_KEY`.
- Enable VPS disk encryption and provider snapshots. The live SQLite file is not whole-file encrypted; selected sensitive fields and backup archives are encrypted.
- Update the Vercel frontend via Git deployments. Update the backend separately with a pre-update backup and `docker compose up -d --build`.
- Monitor Vercel deployments, Vercel proxy logs, VPS disk space, Caddy certificates, Docker health, Resend delivery, backup age and restore readiness.
- Set MFA on Vercel, GitHub, DNS, VPS, Resend and MSG91 accounts.

## 14. Scope reminder

This release is a company website/catalogue/accounts/enquiry and manually reviewed purchase-request portal. Payment, online medicine checkout, prescription uploads, fulfilment, invoice/tax calculations, refunds and courier integrations are not implemented. Product-specific legal classification, licences, product labels, privacy wording and company details must be checked and approved before accepting real business activity.

## 11. If Vercel displays “This page does not exist” / `404: NOT_FOUND`

Use the unique deployment URL shown under Vercel → Deployments before testing a custom domain. Confirm the following:

- The repository root itself contains `vercel.json`, `package.json`, `public/` and `backend/` at the same level. The downloadable ZIP is flattened to make this easier.
- Vercel Project Settings → Build and Deployment → Root Directory is `./` (not `backend`, not `public`, and not a wrapper folder that does not exist in the repository).
- Framework Preset is **Other** and Output Directory is `public`.
- Open the deployment's **Resources** view and confirm that `index.html`, `products.html`, and the `assets/` directory were published.
- Test `https://YOUR-DEPLOYMENT.vercel.app/` first, then `/products`, `/staff`, `/admin` and `/api/health`.

The configuration includes explicit mappings for `/`, the public HTML pages, product detail paths and `/assets/*`. If every URL still returns `404: NOT_FOUND`, compare the unique deployment URL with the custom domain. Vercel documents that a missing resource can be caused by an incorrect root/output directory or a path that does not match an uploaded file, function or route. See <https://vercel.com/docs/errors/not_found>.
