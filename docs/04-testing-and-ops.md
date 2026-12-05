# Testing Matrix, Sandbox Isolation & Production Operations

- **Project:** Nitya Jewellery — E-Commerce & Bridal Rental PWA
- **Architecture Theme:** _"₹0-Until-Growth Architecture"_
- **Purpose:** Defines the automated test matrix (Vitest + Playwright), boundary edge cases, recruiter demo sandbox isolation (`DEMO_ADMIN`), production deployment runbook (Cloudflare + Neon + R2), monitoring setup (Better Stack + Sentry), and 3-day Client UAT handover plan.

---

## 1. Three-Layer Testing Strategy (Incremental Workflow)

Tests are written incrementally alongside each vertical slice rather than left for the end of the project:

1. **Layer 1 — Unit & Business-Logic Tests (Vitest — Written Immediately With Each Module):**

- Covers pure TypeScript domain functions: Haversine distance calculation, Pune PIN prefix shipping tiering, rental deposit/late/damage fee settlement math, date-overlap detection, phone normalization, reviewer name masking, and Zod validation schemas.

2. **Layer 2 — Security & Database Constraint Verification (Written With Backend Actions):**

- Verifies `jose` JWT tampering rejection, PBKDF2 password verification, role guard enforcement (`SHOP_ADMIN`, `SUPERADMIN`, `DEMO_ADMIN`), `UNIQUE` constraint enforcement (`upi_utr`, `order_item_id`), and atomic stock rollback on cancellation.

3. **Layer 3 — End-to-End Critical User Journeys (Playwright — Written Once Slices Connect):**

- Automates real browser tests across mobile viewport (`390×844`) for the core purchase, rental, and admin verification workflows.

---

## 2. Comprehensive Edge-Case & Unit Test Matrix (Vitest)

Every pure logic module must pass all boundary cases below before moving to the next vertical slice:

| Module                        | Test Case ID | Input / Scenario                                                                | Expected Outcome                                                                                      |
| ----------------------------- | ------------ | ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| **Geo & Rental Radius**       | `GEO-01`     | Customer GPS coordinates exactly `5.00 km` from Dehugaon                        | Rental eligibility returns `true` (`distance <= max_radius`).                                         |
|                               | `GEO-02`     | Customer GPS coordinates at `5.01 km` from Dehugaon                             | Rental eligibility returns `false`; UI blocks Rent and keeps Buy active.                              |
|                               | `GEO-03`     | Browser GPS denied (`PERMISSION_DENIED`), valid local Dehugaon/PCMC PIN entered | Falls back to allowed local PIN prefix check and unlocks rental request.                              |
|                               | `GEO-04`     | Browser GPS denied, outside-Pune PIN (`400001` Mumbai) entered                  | Blocks rental request with clear local 5 km policy message.                                           |
| **Shipping Tiering**          | `SHIP-01`    | Valid 6-digit Pune PIN starting with `411` or `412` (with whitespace)           | Trims whitespace and applies `pune_shipping_fee` (`₹50` / `5000` paise).                              |
|                               | `SHIP-02`    | Valid 6-digit non-Pune PIN (`422001` Nashik)                                    | Applies `outside_pune_shipping_fee` (`₹150` / `15000` paise).                                         |
|                               | `SHIP-03`    | Invalid PIN (`4110`, `abcdef`, `011001`)                                        | Rejected by Zod schema with field-level validation error.                                             |
| **Rental Deposit & Fee Math** | `RENT-01`    | Deposit `₹2,000`, `late_fee = ₹0`, `damage_fee = ₹0`                            | `deposit_refunded = ₹2,000`; status becomes `REFUNDED`.                                               |
|                               | `RENT-02`    | Deposit `₹2,000`, `late_fee = ₹300`, `damage_fee = ₹500`                        | `deposit_refunded = ₹1,200`; status becomes `PARTIALLY_REFUNDED`.                                     |
|                               | `RENT-03`    | Deposit `₹2,000`, `late_fee = ₹1,000`, `damage_fee = ₹1,500` (exceeds deposit)  | `deposit_refunded` clamps to `₹0` (never negative); status becomes `FORFEITED`.                       |
|                               | `RENT-04`    | `end_date` selected earlier than `start_date`                                   | Rejected by Zod and database `CHECK` constraint.                                                      |
| **Rental Date Overlap**       | `OVLP-01`    | Confirmed booking `Dec 10–12`; new request `Dec 13–15`                          | No overlap detected (back-to-back days allowed).                                                      |
|                               | `OVLP-02`    | Confirmed booking `Dec 10–12`; new request `Dec 12–14`                          | Overlap detected on `Dec 12`; flagged/blocked for single-piece items.                                 |
|                               | `OVLP-03`    | Unpaid `QUOTE_REQUESTED` on `Dec 10–12`; new request `Dec 10–12`                | Allowed to submit quote (dates hard-block only once a booking reaches `VERIFIED_PAID`).               |
| **Input & Privacy Helpers**   | `PRIV-01`    | Phone entered as `+91 98765-43210` or `09876543210`                             | Normalized cleanly to 10-digit `9876543210` before customer upsert.                                   |
|                               | `PRIV-02`    | UTR entered with 11 digits, 13 digits, or letters                               | Rejected by Zod 12-digit numeric UTR validator.                                                       |
|                               | `PRIV-03`    | Customer name `"Priya Kulkarni"` vs. single-word `"Priya"`                      | Public review masks to `"Priya K."` and `"Priya"` respectively (never exposes phone or full surname). |
| **Auth & Session Security**   | `AUTH-01`    | Tampered JWT payload or expired cookie timestamp                                | `getSession()` returns `null`; protected Server Action throws unauthorized error.                     |
|                               | `AUTH-02`    | Valid `SHOP_ADMIN` cookie accessing `/superadmin` action                        | `requireSuperAdmin()` rejects with `403 Forbidden`.                                                   |
|                               | `AUTH-03`    | Valid `DEMO_ADMIN` cookie attempting to update `upi_id` or staff password       | Blocked with explicit demo-mode read-only error message.                                              |

---

## 3. End-to-End Critical User Journeys (Playwright)

Automate these three browser journeys against a dedicated test database before production launch:

1. **E2E-01 — Prepaid Sale Checkout, Admin Verification & Verified Review:**

- Shopper browses catalog → opens product detail page → adds 1 item to cart → enters Pune address (`411038`) → verifies `₹50` shipping auto-applies → submits order → confirms stock decrements by 1 and Dynamic UPI QR image renders.
- Shopper submits a valid 12-digit UTR on `/track/[token]` → logs in as `SHOP_ADMIN` → verifies in-app notification appears → clicks **Mark Payment Verified** → moves order to `DELIVERED`.
- Shopper reloads `/track/[token]` → submits a 5-star review → confirms review appears on the public product page with masked name (`First Name + Last Initial`) and `Verified Purchase` badge.

2. **E2E-02 — Bridal Rental 5 km Gate, Negotiated Quote & Deposit Settlement:**

- Mock browser geolocation at `15 km` away → click **Request for Rent** → verify blocked message appears.
- Mock browser geolocation at `2 km` from Dehugaon → submit custom date range (`3 days`) → verify quote confirmation message (`₹0` due upfront).
- `SHOP_ADMIN` sets negotiated `rental_fee = ₹1,500` and `security_deposit = ₹3,000` → shopper pays on `/track/[token]` → `SHOP_ADMIN` verifies payment and later settles return with `damage_fee = ₹500`, confirming net refund `₹2,500`.

3. **E2E-03 — Security Guards & Stock Restoration on Cancellation:**

- Unauthenticated visitor visits `/admin/orders` → redirected to `/login`.
- `SHOP_ADMIN` cancels an unpaid `AWAITING_PAYMENT` order → verifies product `stock_qty` is restored atomically.

---

## 4. Dual-Environment Isolation (`nityajewellery.in` vs. Recruiter Demo Sandbox)

To protect the shop owner's live inventory and orders while giving recruiters and interviewers full hands-on access to both the storefront and `/admin`:

| Dimension                 | Production Store (`nityajewellery.in`)                 | Recruiter Demo Sandbox (`*.pages.dev`)                                                                                                                       |
| ------------------------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Git Branch & Codebase** | `main` branch (exact same Next.js codebase)            | `main` branch (zero duplicate `/demo` routes)                                                                                                                |
| **Database**              | Neon Project 1 (`nitya-prod`)                          | Neon Project 2 (`nitya-demo`, separate free project)                                                                                                         |
| **Media Buckets**         | R2 `nitya-media-prod` + `nitya-proofs-prod`            | R2 `nitya-media-demo` + `nitya-proofs-demo`                                                                                                                  |
| **Environment Flag**      | `NEXT_PUBLIC_DEMO_MODE=false`                          | `NEXT_PUBLIC_DEMO_MODE=true`                                                                                                                                 |
| **Admin Access**          | Email/Phone + Password only (`/login`)                 | Top sandbox banner with **1-Click Demo Admin Login** (`DEMO_ADMIN` role)                                                                                     |
| **Mutation Rules**        | Full read/write access for `SHOP_ADMIN` & `SUPERADMIN` | `DEMO_ADMIN` can test order state transitions, Porter copy, and deposit math; blocked from editing `upi_id`, staff passwords, or deleting seed catalog items |

**Seed Script (`seed.ts`) Requirements:**

- Idempotent script (`ON CONFLICT DO NOTHING`) that populates 6 Indian imitation jewelry categories, 12–15 sample products (mix of sale-only and rentable bridal sets), 3 sample homepage vertical reels, 4 sample orders across different states (`UTR_SUBMITTED`, `VERIFIED_PAID`, `QUOTE_REQUESTED`, `DELIVERED`), and 5 verified/Instagram reviews.

---

## 5. Production Deployment & Observability Runbook

### 5.1 Pre-Launch Infrastructure Checklist

1. **Domain & DNS:** Register `.in` domain (under shop owner's name/shop address for NIXI WHOIS compliance), point nameservers to Cloudflare Free DNS, and verify HTTPS/SSL certificate activation.
2. **Neon PostgreSQL:** Create `nitya-prod` database, run Drizzle migrations, create initial `SUPERADMIN` and `SHOP_ADMIN` accounts, and populate `store_settings` with Dehugaon GPS coordinates, Pune PIN prefixes (`411`, `412`), and the owner's verified UPI ID.
3. **Cloudflare R2:**

- Create public bucket (`nitya-media-prod`), attach custom subdomain `media.nityajewellery.in`, and configure CORS to allow `PUT` requests strictly from `[https://nityajewellery.in](https://nityajewellery.in)`.
- Create private bucket (`nitya-proofs-prod`) with public access disabled.

4. **Cloudflare Pages / Workers:** Deploy via `@opennextjs/cloudflare` with all required secrets (`DATABASE_URL`, `SESSION_SECRET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_ACCOUNT_ID`, `SENTRY_DSN`, `NEXT_PUBLIC_DEMO_MODE=false`).

### 5.2 Health Endpoint, Uptime & Error Monitoring

- **`GET /api/health` Contract:**
- Executes a lightweight `SELECT 1` query against Neon PostgreSQL.
- Returns `HTTP 200` (`{ status: "ok", timestamp }`) when database connectivity succeeds, or `HTTP 503` (`{ status: "degraded" }`) if the database is unreachable. Must never expose database URLs, stack traces, or internal metrics.

- **Better Stack Free (Uptime Alerts):** Configure an HTTP monitor pinging `[https://nityajewellery.in/api/health](https://nityajewellery.in/api/health)` every **3 minutes** with instant email alerts on non-200 responses.
- **Sentry Developer Free (Crash Reporting):** Wire Sentry client and server/Worker SDKs to capture unhandled exceptions with scrubbed PII (never log customer phone numbers, addresses, or session cookies in breadcrumbs).
- **Backup Hygiene:** Run a manual `pg_dump` backup to encrypted local storage before applying any production schema migration.

---

## 6. Three-Day Client UAT & Handover Plan

Before announcing the website on `@nitya_jwllery15`, run a structured **3-day User Acceptance Testing (UAT)** directly on the shop owner's Android smartphone:

- **Day 1 — Catalog & PWA Setup:** Install `/admin` to the owner's Android home screen; test creating 3 real products with camera photos (verifying in-browser WebP compression and R2 upload) and uploading 2 homepage bridal reels.
- **Day 2 — Live ₹1 End-to-End Order & Rental Test:** Place a real `₹1` test sale order from a separate phone, scan the Dynamic UPI QR with GPay/PhonePe, submit the 12-digit UTR, verify the in-app notification bell, test the **1-Click Copy Porter Dispatch** button into the Porter app, and test a 5 km bridal rental quote + deposit settlement.
- **Day 3 — Handover & Sign-Off:**
- Deliver a **1-page visual Owner Operations Guide** (covering: adding products, verifying UTRs, pricing rentals, Porter dispatch, and settling deposits).
- Obtain a **signed 1-page Work Completion & Handover Letter** on Nitya Jewellery letterhead for your portfolio proof archive.

---
