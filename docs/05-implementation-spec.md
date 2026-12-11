# Technical Design Doc & Implementation Spec — Nitya Jewellery

## 1. Bottom-Up Slice Implementation Workflow

Build every vertical slice in strict **bottom-up** order across these six layers:

1. **Database Layer (`src/db/schema.ts`):** Define tables, columns, enums, indexes, and `CHECK` constraints.
2. **Validation Contract (`src/lib/validations/*.ts`):** Write Zod schemas defining exact inputs and error messages.
3. **Pure Business Logic (`src/lib/domain/*.ts`):** Write pure TypeScript functions (math, state transitions, price/date calculations) with zero database or React imports for fast unit testing.
4. **Data Access & Transactions (`src/db/queries/*.ts`):** Write Drizzle queries and `db.transaction()` blocks (`SELECT ... FOR UPDATE` row locks).
5. **Server Actions & Route Handlers (`src/actions/*.ts`):** Enforce auth/role guards, validate input with Zod, run transactions/domain logic, and call `revalidatePath()`.
6. **UI & Tests (`src/app/...` + `tests/...`):** Build mobile-first React Server/Client components, write Vitest unit tests for Layer 3, and run manual or Playwright verification before merging.

> **Task Tracking Habit:** Maintain a single `docs/TASKS.md` file with checkboxes (`- [ ]`) organized by the 7 slices below. Update it as each slice completes.

---

## 2. Git Branching & Commit Workflow

Use trunk-based feature branching so `main` stays clean and deployable to both `nityajewellery.in` and the demo sandbox:

- **`main` branch:** Protected working code only. Never push broken experiments directly to `main`.
- **Short-lived feature branches:**
  - `chore/project-setup`
  - `feat/db-schema-and-seed`
  - `feat/staff-auth`
  - `feat/catalog-and-r2-media`
  - `feat/sale-checkout-upi`
  - `feat/rental-5km-booking`
  - `feat/admin-ops-and-reviews`
  - `test/e2e-and-deploy`
- **Conventional Commits (small, atomic commits):**
  - `chore(setup): initialize nextjs, drizzle, and opennext cloudflare config`
  - `feat(db): define 13 tables and enums in drizzle schema`
  - `feat(geo): add haversine distance and pune pincode shipping helpers`
  - `test(geo): add vitest boundary tests for 5km rental radius`
- **Merge rhythm:** Finish slice → run `npm run typecheck && npm test` → merge branch into `main` → delete branch.

---

## 3. Repository Folder Structure (`nitya-jewellery/`)

```text
nitya-jewellery/
├── docs/
│   ├── 01-prd.md
│   ├── 02-adr.md
│   ├── 03-system-and-db.md
│   ├── 04-testing-and-ops.md
│   ├── 05-implementation-spec.md      # This Technical Design Doc & Spec
│   ├── TASKS.md                       # Slice-by-slice personal checklist
│   └── diagrams/                      # .mmd, .dbml, .svg, .png files
├── drizzle/                           # Auto-generated SQL migrations (`drizzle-kit generate`)
├── public/
│   └── icons/                         # PWA app icons (192x192, 512x512)
├── src/
│   ├── app/
│   │   ├── (storefront)/              # Public shopper pages (header/cart/footer layout)
│   │   │   ├── page.tsx               # Homepage (Hero slider, Featured, Trending Reels)
│   │   │   ├── catalog/page.tsx       # Filterable & searchable jewelry catalog
│   │   │   ├── product/[slug]/page.tsx# Product details, Buy / 5km Rent drawer, Reviews
│   │   │   ├── checkout/page.tsx      # Guest checkout form
│   │   │   └── track/
│   │   │       ├── page.tsx           # Order ID + Phone lookup form
│   │   │       └── [token]/page.tsx   # Private order timeline, UPI QR, UTR submit, Review
│   │   ├── (admin)/                   # Protected owner & developer routes
│   │   │   ├── login/page.tsx         # Staff login + 1-Click Demo button (if DEMO_MODE)
│   │   │   ├── admin/                 # SHOP_ADMIN & DEMO_ADMIN dashboard
│   │   │   └── superadmin/            # SUPERADMIN geo, PIN, staff & maintenance console
│   │   ├── api/
│   │   │   └── health/route.ts        # GET /api/health (`SELECT 1` for Better Stack)
│   │   ├── manifest.ts                # PWA web manifest
│   │   └── layout.tsx                 # Root layout (fonts, theme, toast provider)
│   ├── actions/                       # Next.js Server Actions (auth, orders, products, settings)
│   ├── components/
│   │   ├── ui/                        # shadcn/ui primitives (button, drawer, dialog, badge)
│   │   ├── storefront/                # ProductCard, CartDrawer, UpiQrCard, ReelCarousel
│   │   └── admin/                     # OrderStatusControls, PorterCopyButton, MediaUploader
│   ├── db/
│   │   ├── index.ts                   # Neon HTTP + short-lived WebSocket Pool helpers
│   │   ├── schema.ts                  # 13 tables & 7 enums
│   │   └── seed.ts                    # Idempotent seed script (categories, settings, demo data)
│   ├── lib/
│   │   ├── auth/                      # jose JWT sign/verify, Web Crypto PBKDF2, role guards
│   │   ├── domain/                    # Pure business logic (geo.ts, pricing.ts, rental.ts, state-machines.ts)
│   │   ├── r2/                        # S3-compatible presigned PUT & GET URL generators (Backblaze B2)
│   │   ├── upi/                       # Dynamic UPI URI & QR code generator
│   │   ├── validations/               # Zod schemas for every form and Server Action
│   │   ├── porter.ts                  # 1-click Porter dispatch clipboard formatter
│   │   └── whatsapp.ts                # wa.me pre-filled URL builders
│   └── middleware.ts                  # Edge auth guard for /admin/* and /superadmin/*
├── tests/
│   ├── unit/                          # Vitest tests for src/lib/domain/* and validations
│   └── e2e/                           # Playwright end-to-end user flows
├── drizzle.config.ts
├── open-next.config.ts
├── wrangler.jsonc
└── package.json
```

---

## 4. Day-0 Setup Checklist (`chore/project-setup`)

1. **Scaffold Next.js + TypeScript + Tailwind:**
   ```bash
   npx create-next-app@latest nitya-jewellery --typescript --tailwind --eslint --app --src-dir --import-alias "@/*"
   cd nitya-jewellery
   git checkout -b chore/project-setup
   ```

2. **Initialize shadcn/ui (`ui.shadcn.com/create` preset):**
   ```bash
   npx shadcn@latest init
   ```

3. **Install Production & Dev Dependencies:**
   ```bash
   npm i drizzle-orm @neondatabase/serverless zod jose @aws-sdk/client-s3 @aws-sdk/s3-request-presigner browser-image-compression qrcode
   npm i -D @types/node@^24 drizzle-kit tsx dotenv @types/qrcode @opennextjs/cloudflare wrangler vitest @playwright/test
   ```
   *(Note: Ensure `wrangler.jsonc` includes `"compatibility_flags": ["nodejs_compat"]` so `@opennextjs/cloudflare` supports Node APIs on Cloudflare Workers.)*

4. **Configure `.env.local` (and add `.env.local` to `.gitignore`):**
   - `DATABASE_URL` (Neon Postgres `-pooler` connection string)
   - `JWT_SECRET` (random 32+ char secret via `openssl rand -hex 32`)
   - `S3_ENDPOINT`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` (Backblaze B2 S3-compatible credentials)
   - `S3_PUBLIC_BUCKET_NAME`, `S3_PUBLIC_BASE_URL`, `S3_PRIVATE_BUCKET_NAME`
   - `NEXT_PUBLIC_DEMO_MODE="false"`

5. **Add NPM Scripts in `package.json`:**
   - `"typecheck": "tsc --noEmit"`
   - `"db:generate": "drizzle-kit generate"`
   - `"db:migrate": "drizzle-kit migrate"`
   - `"db:push": "drizzle-kit push"`
   - `"db:seed": "tsx src/db/seed.ts"`
   - `"test": "vitest run"`
   - `"preview": "opennextjs-cloudflare build && opennextjs-cloudflare preview"`

---

## 5. 7-Slice Implementation Roadmap (Overview)

| Slice | Branch Name | What You Build End-to-End |
| :--- | :--- | :--- |
| **Slice 1** | `feat/db-schema-and-seed` | `schema.ts` (13 tables), initial migration, `seed.ts` (categories, `store_settings`, `SUPERADMIN`), and `GET /api/health`. |
| **Slice 2** | `feat/staff-auth` | PBKDF2 hashing, `jose` HttpOnly cookies, `middleware.ts`, `/login` (with `DEMO_ADMIN` gate), and `/superadmin` settings. |
| **Slice 3** | `feat/catalog-and-r2-media` | S3-compatible presigned PUT URLs, client WebP compression, Admin Product CRUD, Storefront Homepage, Catalog filters, and Product Detail page. |
| **Slice 4** | `feat/sale-checkout-upi` | Cart drawer, Pune PIN shipping math, `FOR UPDATE` checkout transaction, Dynamic UPI QR, `/track/[token]`, and 12-digit UTR flow. |
| **Slice 5** | `feat/rental-5km-booking` | Haversine 5 km check, date-overlap availability query, Rental Quote request, Admin quote pricing, and return deposit settlement. |
| **Slice 6** | `feat/admin-ops-and-reviews` | Admin notification bell, 1-click Porter dispatch copy, WhatsApp `wa.me` status links, and Verified Purchase/Rental reviews. |
| **Slice 7** | `test/e2e-and-deploy` | Vitest unit suites, Playwright E2E tests, Sentry setup, Better Stack monitor, and dual Cloudflare deployments (Prod + Demo). |

---

## 6. Detailed Slice Specifications & Interface Contracts

### Slice 1: Database Foundation, Seeding & Health Check
- **Git Branch:** `feat/db-schema-and-seed`
- **Goal:** Translate the audited 13-table ERD into Drizzle, push the initial SQL migration to Neon, populate baseline shop data via an idempotent seed script, and expose `GET /api/health`.

#### Files & Function Contracts

| File Path | What You Write | Inputs → Outputs (Contract) |
| :--- | :--- | :--- |
| `drizzle.config.ts` | Drizzle Kit configuration pointing to `src/db/schema.ts` and `./drizzle`. | Reads `process.env.DATABASE_URL` (`dialect: "postgresql"`). |
| `src/db/schema.ts` | All 7 `pgEnum` and 13 `pgTable` definitions (`_paise` integers, `_snapshot` columns, FKs, indexes, `CHECK` constraints). | Exports every enum, table, and inferred `$inferSelect` / `$inferInsert` TypeScript types. |
| `src/db/index.ts` | Neon HTTP client (`neon-http`) for stateless reads + short-lived WebSocket `Pool` (`neon-serverless`) helper `withTransaction`. | Exports `db` and `withTransaction(fn)` (closes pool via `await pool.end()` in `finally` for Cloudflare Workers safety). |
| `src/db/seed.ts` | Idempotent startup script run via `npm run db:seed`. | Reads env vars → inserts singleton `store_settings` (`id = 1`), 8 Indian jewelry categories, initial `SUPERADMIN` & `SHOP_ADMIN` users (plus sample products/orders when `NEXT_PUBLIC_DEMO_MODE === "true"`). |
| `src/app/api/health/route.ts` | Lightweight uptime endpoint for Better Stack. | `GET(req: Request)` → runs `SELECT 1` on `db` → returns `200 { status: "ok", timestamp }` or `503 { status: "error" }`. |

#### Edge Cases & Verification
- **Composite Indexes & Table Checks:** Add `check("stock_non_negative", sql`${table.stockQuantity} >= 0`)` and composite index `(category_id, is_active)` on `products`; `check("end_date_gte_start", sql`${table.endDate} >= ${table.startDate}`)` and composite index `(product_id, start_date, end_date)` on `rental_bookings`; and `check("singleton_id", sql`${table.id} = 1`)` on `store_settings`.
- **Idempotent Seeding:** Use `.onConflictDoNothing()` or `.onConflictDoUpdate()` on every insert in `seed.ts`.
- **Verification:** Run `npm run db:generate`, inspect the generated `.sql` file in `drizzle/`, run `npm run db:migrate && npm run db:seed`, and confirm `GET http://localhost:3000/api/health` returns `200 OK`.

---

### Slice 2: Edge-Safe Staff Auth, Role Guards & Superadmin Console
- **Git Branch:** `feat/staff-auth`
- **Goal:** Build zero-dependency PBKDF2 password hashing, `jose` HttpOnly cookie sessions, edge route protection, environment-gated `DEMO_ADMIN` login, and `/superadmin` configuration.

#### Files & Function Contracts

| File Path | Function / Component | Inputs → Outputs (Contract) |
| :--- | :--- | :--- |
| `src/lib/validations/auth.ts` | `loginSchema`, `superadminSettingsSchema`, `resetPasswordSchema` | Zod schemas validating email/10-digit phone, 8+ char password, Dehugaon `lat/lng`, radius `1–25 km`, and shipping paise `>= 0`. |
| `src/lib/auth/password.ts` | `hashPassword(plain)`<br>`verifyPassword(plain, stored)` | `plain` → `Promise<string>` (`"saltHex:hashHex"` via Web Crypto `crypto.subtle` PBKDF2-SHA256, 100k iterations).<br>`(plain, stored)` → `Promise<boolean>` (constant-time byte comparison). |
| `src/lib/auth/session.ts` | `signSession(payload)`<br>`verifySession(token)`<br>`setSessionCookie(token)`<br>`clearSessionCookie()` | `SessionPayload = { sub: string; role: "SHOP_ADMIN" \| "SUPERADMIN" \| "DEMO_ADMIN"; name: string }`. Uses `jose` (`HS256`, 7-day expiry) in an `HttpOnly; Secure; SameSite=Lax` cookie. |
| `src/lib/auth/guards.ts` | `getCurrentSession()`<br>`requireShopAdmin()`<br>`requireSuperAdmin()` | Reads cookie → verifies JWT → `requireShopAdmin()` allows `SHOP_ADMIN \| SUPERADMIN \| DEMO_ADMIN`; `requireSuperAdmin()` allows only `SUPERADMIN`. |
| `src/middleware.ts` | Edge route guard | Intercepts `/admin/:path*` and `/superadmin/:path*` → verifies `jose` JWT cookie → redirects unauthenticated users to `/login` and blocks non-`SUPERADMIN` users from `/superadmin`. |
| `src/actions/auth.ts` | `loginAction(formData)`<br>`loginAsDemoAction()`<br>`logoutAction()` | Validates credentials against `staff_users` (`is_active === true`). `loginAsDemoAction()` issues `DEMO_ADMIN` cookie only when `process.env.NEXT_PUBLIC_DEMO_MODE === "true"`. |
| `src/actions/superadmin.ts` | `updateStoreInfraAction(input)`<br>`resetShopAdminPasswordAction(input)` | Calls `requireSuperAdmin()` → inside `withTransaction()`, updates `store_settings` and writes old/new values to `settings_audit_logs`. |
| `src/app/(admin)/login/page.tsx` & `superadmin/page.tsx` | Login & Developer Console UI | Mobile-friendly login form + conditional **"1-Click Demo Admin Login"** button when `NEXT_PUBLIC_DEMO_MODE === "true"`. |

#### Edge Cases & Unit Test Specs (`tests/unit/auth.test.ts`)
- **Workers 10 ms CPU Budget:** Use standard Web Crypto `globalThis.crypto.subtle` rather than Node `crypto.scryptSync` or `bcryptjs`.
- **Defense-in-Depth Auth:** Every Server Action in `src/actions/*` must call `requireShopAdmin()` or `requireSuperAdmin()` on line 1.
- **Vitest Specs:**
  1. `hashPassword` produces unique salts for identical passwords; `verifyPassword` returns `true` for the right password and `false` for a wrong password.
  2. `verifySession` returns the exact payload for a valid token and `null` for a tampered signature or expired token.

---

### Slice 3: Direct S3/B2 Media Pipeline, Admin Catalog CRUD & Storefront
- **Git Branch:** `feat/catalog-and-r2-media`
- **Goal:** Enable direct browser-to-object-storage presigned `PUT` uploads (with client WebP compression), build Admin Product/Category/Reel management, and launch the public Storefront.

#### Files & Function Contracts

| File Path | Function / Component | Inputs → Outputs (Contract) |
| :--- | :--- | :--- |
| `src/lib/r2/client.ts` | `s3Client` | Singleton `S3Client` configured with `S3_ENDPOINT` (`https://s3.<region>.backblazeb2.com`) and `S3_REGION`. |
| `src/lib/r2/presign.ts` | `generatePresignedUpload(input)`<br>`generatePresignedViewUrl(key, ttl)` | Input: `{ bucket: "public" \| "private", folder: string, fileName: string, contentType: string, byteSize: number }` → Output: `{ uploadUrl: string, objectKey: string }` (5-min expiry). |
| `src/lib/validations/catalog.ts` | `presignRequestSchema`, `productUpsertSchema`, `categorySchema`, `heroReelSchema` | Enforces allowed MIME types (`image/webp`, `image/jpeg`, `image/png`, `video/mp4`), size caps (`<= 5 MB` images, `<= 20 MB` videos), and `sale_price >= 0`. |
| `src/actions/media.ts` | `requestMediaUploadUrlAction(input)` | Checks session role (`SHOP_ADMIN` for public catalog/reels; guest/order check for private UPI proofs) → validates Zod → calls `generatePresignedUpload`. |
| `src/actions/catalog.ts` | `createOrUpdateProductAction(input)`<br>`toggleProductStatusAction(id, field)`<br>`deleteProductAction(id)`<br>`upsertCategoryAction(input)`<br>`upsertHeroReelAction(input)` | Calls `requireShopAdmin()`. If `session.role === "DEMO_ADMIN"`, blocks deleting seed products (`id <= 10`) with a clear error message. |
| `src/db/queries/catalog.ts` | `getHomepageData()`<br>`getFilteredCatalog(filters)`<br>`getProductBySlug(slug)` | Queries active categories, active hero reels, featured products, and filtered catalog items (`categorySlug`, `search`, `rentableOnly`, `sort`) joined with primary image (`sort_order = 1`). |
| `src/components/admin/MediaUploader.tsx` | Client upload component | Compresses selected photos in-browser via `browser-image-compression` (`maxWidthOrHeight: 1600`, `fileType: "image/webp"`) → calls `requestMediaUploadUrlAction` → `fetch(uploadUrl, { method: "PUT", body: file })` → returns `objectKey`. |
| `src/app/(admin)/admin/products/*` | Admin Catalog Manager | Mobile-first product list, add/edit form (title, category dropdown, free-text description for sizes/finish, price in ₹ converted to paise, stock qty, `is_rentable`, `is_featured`, `is_active`, max 6 images). |
| `src/app/(storefront)/*` | Public Storefront Pages | `page.tsx` (Emerald & Gold theme, Hero Banner Carousel, Featured Grid, Trending 9:16 Reels strip), `catalog/page.tsx` (search + category chips + sort), `product/[slug]/page.tsx` (gallery, description, Buy/Rent action bar, verified reviews). |

#### Edge Cases & Unit Test Specs (`tests/unit/catalog.test.ts`)
- **Rupees vs. Paise Conversion:** Accept Rupees (`₹250`) in UI forms, multiply by `100` (`25000`) before saving to `INTEGER` paise columns, and render via a single `formatINR(paise: number)` helper.
- **Slug Collisions & 4G Video:** Append a random 4-char suffix (`-a9f2`) if a generated slug already exists; render `r2_thumbnail_object_key` as `<video poster="...">` with `preload="none"` on homepage reels.
- **Vitest Specs:**
  1. `presignRequestSchema` accepts `image/webp` under 5 MB and `video/mp4` under 20 MB, and rejects `.svg`, `.exe`, or a 25 MB video.
  2. `formatINR(25050)` formats cleanly to `"₹250.50"` and `formatINR(150000)` to `"₹1,500"`.

---

### Slice 4: Sale Checkout, Concurrency Locking, Dynamic UPI QR & Tracking
- **Git Branch:** `feat/sale-checkout-upi`
- **Goal:** Build the persistent shopping cart, atomic `SELECT ... FOR UPDATE` checkout transaction, Dynamic UPI QR generator, unguessable `/track/[token]` timeline, and 12-digit UTR submission flow.

#### Files & Function Contracts

| File Path | Function / Component | Inputs → Outputs (Contract) |
| :--- | :--- | :--- |
| `src/lib/validations/checkout.ts` | `phoneSchema`, `pincodeSchema`, `saleCheckoutSchema`, `utrSubmitSchema`, `orderLookupSchema` | Normalizes 10-digit Indian phone numbers (strips `+91`, leading `0`, spaces), validates 6-digit PINs, validates exact 12-digit numeric `upi_utr` (`/^\d{12}$/`), and validates `human_readable_order_number` + `phone` lookup. |
| `src/lib/domain/pricing.ts` | `calculateShippingPaise(pincode, settings)`<br>`calculateOrderTotals(items, shippingPaise)` | `(pincode, settings)` → `number` (`pune_shipping_fee` if PIN starts with `411`/`412`, else `outside_pune_shipping_fee`).<br>`(items, shippingPaise)` → `{ subtotal, shippingFee, totalPayable }`. |
| `src/lib/domain/state-machines.ts` | `canTransitionOrder(type, fromStatus, toStatus)`<br>`getNextAllowedStatuses(type, currentStatus)` | Pure transition map enforcing legal `SALE` and `RENTAL` state jumps so invalid status changes are rejected. |
| `src/lib/upi/qr.ts` | `buildUpiUri(params)`<br>`generateUpiQrDataUrl(params)` | Input: `{ upiId, payeeName, amountPaise, orderNumber }` → builds `upi://pay?pa=...&pn=...&am=...&tn=...&cu=INR` and returns a base64 PNG data URL using `qrcode`. |
| `src/db/queries/orders.ts` | `createSaleOrderTx(input)`<br>`transitionSaleOrderTx(orderId, nextStatus, meta)`<br>`getOrderByToken(token)`<br>`lookupOrderByNumberAndPhone(orderNumber, phone)` | `createSaleOrderTx`: Inside `withTransaction()`, checks `store_settings.orders_paused === false`, locks `products` sorted by `id ASC FOR UPDATE`, verifies `stock_quantity >= qty`, decrements stock, upserts `customers` by `phone`, inserts `orders` + `order_items` with `_snapshot` fields, and inserts `NEW_SALE_ORDER` (plus `LOW_STOCK` if remaining stock `<= 1`) into `admin_notifications`. |
| `src/actions/orders.ts` | `placeSaleOrderAction(input)`<br>`submitUpiProofAction(token, input)`<br>`adminUpdateOrderStatusAction(orderId, nextStatus, meta)` | Public checkout & UTR actions validate Zod + catch Postgres `23505` duplicate UTR errors; admin transition action calls `requireShopAdmin()` and restores `stock_quantity` when moving to `CANCELLED` from a stock-held state. |
| `src/components/storefront/CartDrawer.tsx` & `UpiQrCard.tsx` | Client Cart & Payment UI | `localStorage`-synced cart drawer; `UpiQrCard` renders the static Dynamic QR image (as an `<img>`, not a clickable link) with copyable UPI ID and exact ₹ total. |
| `src/app/(storefront)/checkout/page.tsx` & `track/[token]/page.tsx` | Checkout & Private Order Tracker | `/checkout` saves returned `tracking_token` to `localStorage` ("My Orders"); `/track/[token]` displays the live visual timeline, UPI QR card, 12-digit UTR + optional private screenshot form, and "Send Screenshot on WhatsApp" button. |

#### Edge Cases & Unit Test Specs (`tests/unit/sale-checkout.test.ts`)
- **Deadlock Prevention & Duplicate UTR:** Sort product IDs ascending (`ORDER BY id ASC FOR UPDATE`) before locking in `createSaleOrderTx`; catch Postgres `23505` on `orders.upi_utr`; restore `stock_quantity` only once when cancelling from `AWAITING_PAYMENT`, `UTR_SUBMITTED`, or `PAYMENT_REJECTED`.
- **Vitest Specs:**
  1. `calculateShippingPaise` returns Pune fee for `411001` and `412101`, and outside-Pune fee for `400001`.
  2. `canTransitionOrder("SALE", "AWAITING_PAYMENT", "SHIPPED")` returns `false`, while `"UTR_SUBMITTED" -> "VERIFIED_PAID"` and `"PAYMENT_REJECTED" -> "UTR_SUBMITTED"` return `true`.
  3. `utrSubmitSchema` accepts `"434289104512"` and rejects 11-digit, 13-digit, or alphanumeric strings.

---

### Slice 5: 5 km Bridal Rental Booking, Overlap Checks & Deposit Settlement
- **Git Branch:** `feat/rental-5km-booking`
- **Goal:** Implement the Dehugaon 5 km Haversine eligibility check, date-range availability engine, negotiated rental quoting, and return inspection deposit settlement.

#### Files & Function Contracts

| File Path | Function / Component | Inputs → Outputs (Contract) |
| :--- | :--- | :--- |
| `src/lib/domain/geo.ts` | `calculateHaversineKm(lat1, lng1, lat2, lng2)`<br>`checkRentalEligibility(input, settings)` | `calculateHaversineKm` → `number` (rounded to 2 decimals).<br>`checkRentalEligibility({ lat?, lng?, pincode? }, settings)` → `{ eligible: boolean, distanceKm: number \| null, method: "GPS" \| "PIN_FALLBACK", reason?: string }` (checks `distanceKm <= max_rental_radius_km`, or falls back to local Dehugaon/PCMC PIN check). |
| `src/lib/domain/rental.ts` | `doDateRangesOverlap(aStart, aEnd, bStart, bEnd)`<br>`calculateNetDepositRefund(deposit, lateFee, damageFee)` | Overlap check: `aStart <= bEnd && aEnd >= bStart` (inclusive calendar dates).<br>Refund math: `Math.max(0, deposit - lateFee - damageFee)`. |
| `src/lib/validations/rental.ts` | `rentalQuoteRequestSchema`, `adminConfirmQuoteSchema`, `adminSettleReturnSchema` | Validates `end_date >= start_date`, `start_date >= today`, non-negative `negotiated_rental_fee`, `security_deposit`, `late_fee`, and `damage_fee`. |
| `src/db/queries/rentals.ts` | `getAvailableRentalCount(productId, startDate, endDate)`<br>`createRentalQuoteTx(input)`<br>`confirmRentalQuoteTx(orderId, quoteData)`<br>`settleRentalReturnTx(orderId, settlementData)` | `getAvailableRentalCount`: Counts `rental_bookings` overlapping `[startDate, endDate]` whose parent `orders.order_status` is in `QUOTE_CONFIRMED`, `UTR_SUBMITTED`, `VERIFIED_PAID`, `DISPATCHED_OR_PICKED_UP`, `ACTIVE_RENTAL`, or `RETURNED_PENDING_INSPECTION`, then subtracts from `products.stock_quantity`. |
| `src/actions/rentals.ts` | `requestRentalQuoteAction(input)`<br>`adminConfirmRentalQuoteAction(orderId, input)`<br>`adminSettleRentalReturnAction(orderId, input)` | `requestRentalQuoteAction`: Creates `orders` (`order_type: "RENTAL"`, `order_status: "QUOTE_REQUESTED"`, totals `0`) + `rental_bookings` (`deposit_status: "PENDING"`) + `NEW_RENTAL_QUOTE` notification.<br>`adminConfirmRentalQuoteAction`: Locks `products` `FOR UPDATE`, re-verifies date availability, sets `negotiated_rental_fee` + `security_deposit`, updates `orders.total_payable`, and moves to `QUOTE_CONFIRMED`. |
| `src/components/storefront/RentalBookingDrawer.tsx` & `src/app/(admin)/admin/rentals/page.tsx` | Rental UI & Admin Quote/Return Console | Storefront drawer runs `navigator.geolocation` (with PIN fallback), date picker, and shows earliest return date if `availableCount === 0`; Admin screen lets owner set rental fee + deposit and settle returns with late/damage deductions. |

#### Edge Cases & Unit Test Specs (`tests/unit/geo-and-rental.test.ts`)
- **Soft Quote vs. Hard Date-Lock:** Unpaid `QUOTE_REQUESTED` inquiries do not block calendar dates; dates lock only when `SHOP_ADMIN` moves the booking to `QUOTE_CONFIRMED` inside a `FOR UPDATE` transaction.
- **Deposit Status Auto-Derivation:** Derive `deposit_status` from `deposit_refunded`: `=== security_deposit` → `REFUNDED`; `=== 0` → `FORFEITED`; otherwise → `PARTIALLY_REFUNDED`.
- **Vitest Specs:**
  1. `calculateHaversineKm` between Dehugaon (`18.7186, 73.7676`) and a point `4.8 km` away returns `<= 5.0` (`eligible: true`), while a point `5.3 km` away returns `> 5.0` (`eligible: false`).
  2. `doDateRangesOverlap` returns `true` when two bookings touch on the same end/start date (`Dec 12–14` and `Dec 14–16`).
  3. `calculateNetDepositRefund(200000, 50000, 200000)` clamps at `0`.

---

### Slice 6: Admin Ops, WhatsApp Helpers, Porter Dispatch & Reviews
- **Git Branch:** `feat/admin-ops-and-reviews`
- **Goal:** Complete the shop owner's daily Android PWA dashboard, 1-click Porter dispatch formatter, `wa.me` WhatsApp status links, store settings editor, and Verified Purchase/Rental reviews.

#### Files & Function Contracts

| File Path | Function / Component | Inputs → Outputs (Contract) |
| :--- | :--- | :--- |
| `src/lib/whatsapp.ts` | `buildShopperPaymentWaUrl(order, shopWhatsapp)`<br>`buildAdminStatusWaUrl(order, trackUrl)` | Encodes pre-filled `https://wa.me/91<phone>?text=...` URLs for shopper screenshot sharing and 1-tap owner status/quote/tracking updates. |
| `src/lib/porter.ts` | `formatPorterDispatchBlock(order, settings)` | Returns formatted multi-line clipboard string (`Pickup`, `Drop`, `Customer Phone`, `Items`, `Prepaid - No COD`, and Google Maps query link) for pasting into the Porter app. |
| `src/actions/reviews.ts` | `submitVerifiedReviewAction(token, orderItemId, input)`<br>`adminCreateInstagramReviewAction(input)`<br>`adminReplyOrToggleReviewAction(reviewId, input)` | `submitVerifiedReviewAction`: Verifies `orders.tracking_token === token`, `order_status` is `DELIVERED` or `RETURN_COMPLETED`, and `order_item_id` belongs to that order; inserts into `reviews` (`UNIQUE` on `order_item_id`). |
| `src/actions/admin-settings.ts` | `updateShopOperationsSettingsAction(input)` | Calls `requireShopAdmin()`. If `session.role === "DEMO_ADMIN"`, blocks edits to `shop_upi_id`, `whatsapp_number`, and `inquiry_phone` while allowing non-sensitive toggles; logs every change to `settings_audit_logs`. |
| `src/actions/notifications.ts` | `getUnreadNotifications()`<br>`markNotificationReadAction(id \| "all")` | Also checks on dashboard load if any `ACTIVE_RENTAL` has `end_date === today` without an existing `RENTAL_DUE_TODAY` alert and inserts it idempotently. |
| `src/app/(admin)/admin/*` & `src/app/manifest.ts` | Complete Admin PWA & Manifest | `/admin` (KPI cards + Notification Bell), `/admin/orders` (status controls, private screenshot viewer via 5-min signed URL, `PorterCopyButton`, `WhatsAppStatusButton`), `/admin/reviews`, `/admin/settings`, plus `manifest.ts` (`display: "standalone"`, Emerald theme color). |

#### Edge Cases
- **Private Screenshot Security:** Generate a fresh 5-minute presigned `GET` URL on the server only inside `/admin/orders/[id]` after `requireShopAdmin()` succeeds—never expose a public URL for `orders.private_r2_screenshot_key`.
- **Verified Review Integrity:** Derive `reviewer_display_name` from `orders.customer_name_snapshot` masked to first name + last initial (e.g., `"Priya S."`) on the server.

---

### Slice 7: Playwright E2E Suite, Observability & Dual Cloudflare Deploy
- **Git Branch:** `test/e2e-and-deploy`
- **Goal:** Verify critical user journeys end-to-end with Playwright, configure Sentry + Better Stack monitoring, update `/docs` with final implementation decisions, and deploy both the live shop and isolated demo sandbox to Cloudflare.

#### Files & Deployment Targets

| File / Target | What You Configure & Verify |
| :--- | :--- |
| `tests/e2e/sale-flow.spec.ts` | End-to-end test: Browse catalog → add item to cart → checkout with Pune PIN (`₹50` shipping) → verify Dynamic UPI QR renders → submit 12-digit UTR → log in as `SHOP_ADMIN` → verify payment & mark `DELIVERED` → submit verified review. |
| `tests/e2e/rental-flow.spec.ts` | End-to-end test: Mock geolocation outside 5 km (`blocked`) → mock geolocation inside 5 km (`unlocked`) → request bridal rental dates → admin confirms quote fee + deposit → verify overlapping date booking is blocked. |
| `sentry.client.config.ts` & `sentry.server.config.ts` | Configure Sentry Free with a `beforeSend` hook that scrubs `customer_phone`, `shipping_address`, and `upi_utr` from error payloads. |
| `wrangler.jsonc` & `open-next.config.ts` | Configure `@opennextjs/cloudflare` with `"compatibility_flags": ["nodejs_compat"]` and test locally via `npm run preview`. |
| **Docs Sync Pass (`docs/*`)** | Sync `docs/02-adr.md` (ADR-03 Backblaze B2 10 GB Free), `docs/03-system-and-db.md`, and `docs/04-testing-and-ops.md` with final implementation details. |
| **Environment 1: Production (`nityajewellery.in`)** | Cloudflare Workers/Pages project connected to `main` with `NEXT_PUBLIC_DEMO_MODE="false"`, Neon `nitya-prod` DB, and `nitya-prod` Backblaze B2 buckets; register `https://nityajewellery.in/api/health` on Better Stack (3-minute interval). |
| **Environment 2: Demo Sandbox (`nitya-jewellery-demo.pages.dev`)** | Second Cloudflare Workers/Pages project connected to `main` with `NEXT_PUBLIC_DEMO_MODE="true"`, Neon `nitya-demo` DB (seeded via `db:seed`), and `nitya-demo` Backblaze B2 buckets. |