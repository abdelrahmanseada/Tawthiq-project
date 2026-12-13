# Tawthiq — Employee Identity & QR Verification Platform

Tawthiq is a full-stack workforce identity, ID card printing, and real-time QR verification platform. Administrators manage employees individually or through bulk spreadsheet imports, issue tamper-resistant CR80 ID cards with vector QR codes, and let anyone verify an employee's current status instantly by scanning the card with a standard smartphone camera.

---

## Key Capabilities

### Public QR Verification
- **Instant phone-camera verification** at `/v/{token}` — no mobile app or login required.
- **Live status resolution** against company, employee, and card records (`Valid`, `Expired`, `Cancelled`, or `Not valid`).
- **Privacy-preserving responses**: invalid, revoked, suspended, and terminated states never expose sensitive employee details or internal reasons publicly; internal reasons are recorded exclusively for administrators in the scan log.
- **Problem reporting**: visitors can submit an issue report directly from a verification page.
- **Hardened delivery**: `no-store` caching, `noindex` headers, Content Security Policy nonces, progressive rate limiting, and HMAC-hashed visitor IP addresses.

### ID Card Design & Print Production
- **Single-source CR80 layout engine** (`85.6 × 54 mm`) shared between the live browser preview and PDF renderer.
- **Multiple print-ready export formats**:
  - **Card printer (CR80)**: exact `85.6 × 54 mm` front and back pages.
  - **Print shop (3 mm bleed)**: `91.6 × 60 mm` with bleed and crop marks.
  - **A4 duplex sheet**: 8 cards per page with crop marks and mirrored backs.
  - **ZIP archive**: individual front/back PDFs per employee.
  - **Watermarked test print**: layout verification with a `TEST` watermark before setting a production verification domain.
- **Vector QR codes** rendered cleanly at any print DPI, with optional employee photos (re-encoded and stripped of metadata) and automatic initials fallback.

### Workforce & Bulk Import Management
- **Employee lifecycle management**: create, edit, search, filter, soft-delete, restore, and change status (`Active`, `Suspended`, `Terminated`) with instant effect on live QR scans.
- **Guided 4-step Excel/CSV bulk import**:
  - Downloadable spreadsheet template with validation rules and instructions.
  - Pre-import validation preview with row-level error details and duplicate handling strategies (`Skip`, `Update`, `Fail`).
  - Background batch processing (BullMQ/Redis when enabled, or in-process fallback) with live progress polling and downloadable `.xlsx` error reports.
  - **Atomic batch rollback**: soft-deletes employees created by a batch, revokes issued cards, and restores pre-import snapshots of updated employees.
  - **Import history cleanup**: single delete, multi-select delete, and clear history with confirmation safeguards (`PENDING` preview discard warnings and rollback notices for completed batches) while keeping imported employees and cards intact.

### Administration, Analytics & Operations
- **Role-Based Access Control (RBAC)**: `Owner` (`SUPER_ADMIN`), `Admin` (`ADMIN`), and `Viewer` (`VIEWER`) enforced on every page, Server Action, and API route.
- **Dashboard & Analytics**: active employee/card KPIs, expiring-soon alerts, invalid scan monitoring, and 7-day / 30-day scan activity charts.
- **Scan Log & Audit Log**: filterable, exportable (CSV/Excel) trails for every verification scan and every administrative action.
- **Company Settings**: configure company identity, tagline, website, logo upload (with automatic dark-background detection), brand/card colours with WCAG contrast checks, contact details, public verification base URL, default card validity, idle session timeout, and scan-log retention window—complete with live card and verification page previews.
- **System Status**: built-in health checks for PostgreSQL, Redis/worker, storage capacity, HTTPS/verification URL readiness, 2FA enforcement, and latest backup age.

---

## Security & Architecture Highlights

- **Token & secret protection**: card verification tokens are looked up by SHA-256 hash (`token_hash`) and encrypted at rest with AES-256-GCM (`token_enc`) for on-demand PDF rendering; TOTP secrets are also AES-256-GCM encrypted.
- **Authentication & sessions**: Auth.js v5 backed by a server-side `UserSession` registry with configurable idle timeouts, forced initial password change, Argon2id password hashing, account lockout after repeated failures, and mandatory TOTP two-factor authentication with 10 single-use recovery codes.
- **Upload & input hardening**: magic-byte image verification and re-encoding via `sharp`, ZIP-slip/bomb safeguards, spreadsheet formula injection neutralization, Zod request validation, and origin verification.
- **Encrypted backups & retention**: full database (`pg_dump`) + file storage backups compressed and AES-256-GCM encrypted (`npm run backup` / `npm run restore`), plus scheduled purge of expired scan logs and rate-limit counters.

---

## Tech Stack

- **Framework**: Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS
- **Database & ORM**: PostgreSQL 16+, Prisma 6
- **Queue & Cache**: Redis 7 + BullMQ (optional background worker; in-process fallback supported)
- **Authentication**: NextAuth / Auth.js v5, Argon2id (`@node-rs/argon2`), `otplib`
- **Documents & Media**: `pdf-lib`, `qrcode`, `exceljs`, `sharp`, `adm-zip`, `mupdf`
- **Internationalization**: `next-intl` (English active build; RTL/Arabic assets retained for future enablement)
- **Testing**: Vitest (unit & integration), Playwright + `@axe-core/playwright` (E2E & accessibility)

---

## Getting Started (Local Development)

### Prerequisites
- **Node.js**: `>=22 <25` and **npm** `10.x`
- **PostgreSQL**: `16+`
- **Redis**: `7+` *(optional — required only if `BULLMQ_ENABLED=true`)*

### 1. Configure Environment
Copy the example environment file and replace every placeholder secret (`AUTH_SECRET`, `TOTP_ENCRYPTION_KEY`, `CARD_TOKEN_KEY`, `IP_HASH_SALT`, `MEDIA_SIGNING_SECRET`, `CRON_SECRET`, `BACKUP_PASSPHRASE`) and `DATABASE_URL`:

```bash
cp .env.example .env
```

E-mail is optional. Set `SMTP_HOST`, `SMTP_FROM`, and the matching `SMTP_PORT`/`SMTP_SECURE`/`SMTP_USER`/`SMTP_PASS` to enable password-reset links and security notices; leaving them empty keeps every e-mail feature disabled. Owners can confirm delivery with **Settings → Email delivery → Send test email**.

### 2. Install, Migrate, Seed & Run

```bash
npm ci
npx prisma migrate deploy
npm run db:seed
npm run db:demo   # Optional: populate sample employees and cards for local review
npm run dev
```

Open `http://localhost:3000` and sign in using the `SEED_SUPERADMIN_EMAIL` and `SEED_SUPERADMIN_PASSWORD` configured in your `.env` file. On first sign-in, you will be prompted to change the temporary password and enroll two-factor authentication (unless `REQUIRE_2FA=false` in development).

> `db:demo` is blocked in production environments. Run `npm run db:clear-demo` to remove only `DEMO-*` sample employees and their cards.

### Testing on a Phone (Local Network)
`npm run dev` binds to `0.0.0.0`. To scan QR codes from a phone on the same Wi-Fi network:
1. Find your machine's LAN IP and open `http://<LAN-IP>:3000` on your phone (allow Node.js on private networks if prompted by the OS firewall).
2. Set the **Public verification URL** in **Company settings** to `http://<LAN-IP>:3000` (or an HTTPS tunnel URL for HTTPS testing).
3. Use **Test print** while testing—never print production cards with temporary LAN or tunnel URLs.

---

## Docker & Production Deployment

### Local Docker Stack

```bash
cp .env.example .env
docker compose build
docker compose up -d postgres redis migrate
docker compose --profile seed run --rm seed
docker compose up -d app worker scheduler
```

The application will be available at `http://localhost:3000`. PostgreSQL, Redis, the Next.js app, the BullMQ import worker, and the daily retention scheduler run on an internal Docker network. The container entrypoint aligns `/app/storage` ownership and drops privileges to the non-root `node` user before starting the server.

### Production Deployment (Docker + Cloudflare Tunnel)
For VPS deployments using `docker-compose.prod.yml` behind a Cloudflare Tunnel (no exposed inbound database or app ports), see [`deploy/CLOUDFLARE.md`](deploy/CLOUDFLARE.md):

```bash
npm ci
npm run init-env:prod
docker compose -f docker-compose.prod.yml up -d --build
docker compose -f docker-compose.prod.yml run --rm migrate npx prisma migrate deploy
docker compose -f docker-compose.prod.yml --profile seed run --rm seed npm run db:seed
```

Key production safeguards:
- Verification URLs must use public `HTTPS` (port `443`); `localhost`, private IPs, and `.local` hosts are rejected.
- Set `TRUSTED_PROXY` to match your ingress (`cloudflare` for Cloudflare Tunnel, `proxy` for standard reverse proxies with `TRUSTED_PROXY_HOPS`, or `none`).
- Keep PostgreSQL and Redis bound only to the internal network.

---

## Backups & Data Retention

Create an encrypted backup archive (PostgreSQL dump + `storage/` + manifest, compressed and encrypted with `BACKUP_PASSPHRASE`):

```bash
npm run backup
```

Restore from an archive (test on a non-production environment first):

```powershell
# PowerShell
$env:RESTORE_CONFIRM="YES"; npm run restore -- backups/evs-YYYY-MM-DD.evsbak
```

```bash
# Bash
RESTORE_CONFIRM=YES npm run restore -- backups/evs-YYYY-MM-DD.evsbak
```

Run the retention cleanup manually (or schedule `GET /api/cron/retention` with `Authorization: Bearer <CRON_SECRET>`):

```bash
npm run retention
```

---

## Verification & Test Suite

```bash
npm run typecheck
npm run lint
npm run test:unit
npm run test:integration   # Requires TEST_DATABASE_URL pointing to a migrated PostgreSQL DB
npm run test:e2e           # Playwright E2E + axe accessibility checks
npm run build
```

---

## Project Structure

```text
app/
  (admin)/          Authenticated admin pages & Server Actions (dashboard, employees, cards, imports, logs, settings, admins, status)
  api/              Route handlers (auth, verification, media, card PDFs/ZIPs, exports, imports, health, cron)
  v/[token]/        Public QR verification & issue reporting pages
components/         Shared UI primitives, card preview, tables, and navigation shell
deploy/             Production reverse-proxy, Cloudflare Tunnel, and update guides
lib/
  auth/             Auth.js config, RBAC matrix, session registry, TOTP
  card/             CR80 layout engine (shared between web preview & PDF)
  excel/            Spreadsheet template generator, parser, validator, error reports
  pdf/              CR80, print-shop bleed, and A4 sheet PDF renderer
  security/         Password hashing, AES-256-GCM encryption, rate limiting
  services/         Domain services (employees, cards, imports, logs, dashboard, retention)
prisma/             PostgreSQL schema, migrations, and seed script
scripts/            Backup, restore, sample/demo generators, retention CLI, env bootstrap
tests/              Unit, integration, and Playwright E2E test suites
workers/            BullMQ background worker for bulk imports
```
