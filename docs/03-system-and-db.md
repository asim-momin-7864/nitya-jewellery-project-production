# System Architecture, Security Blueprint & Database Specification

- **Project:** Nitya Jewellery — E-Commerce & Bridal Rental PWA
- **Architecture Theme:** _"₹0-Until-Growth Architecture"_
- **How to Use This Document:** This specification defines the system boundaries, security controls, state machines, and relational data requirements **without SQL or Drizzle code**. Read this document to draw your own **HLD**, **LLD**, and **Entity-Relationship Diagram (ERD)** on Excalidraw and dbdiagram.io / DrawDB before writing `schema.ts`.

---

## 1. High-Level Design (HLD) Blueprint

Nitya Jewellery is structured as a **Serverless Modular Monolith** deployed at the edge, separating compute, relational state, and binary media storage so each layer stays inside permanent free-tier quotas.

### 1.1 System Components & Responsibilities

| Component                     | Technology / Service                                  | Core Responsibility                                                                                                                                                                                        |
| ----------------------------- | ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Customer Mobile PWA**       | Next.js App Router + Tailwind + shadcn/ui             | Server-rendered catalog for fast 4G loading, homepage video reel showcase, cart drawer, Browser GPS 5 km check, guest checkout, Dynamic UPI QR display, and `/track/[token]` timeline.                     |
| **Staff Admin PWA**           | Next.js App Router (`/admin` & `/superadmin`)         | Installable Android home-screen app for managing catalog, verifying 12-digit UTRs, pricing bridal rental quotes, copying Porter dispatch blocks, settling deposit deductions, and updating store settings. |
| **Application Server & Edge** | Cloudflare Pages / Workers (`@opennextjs/cloudflare`) | Executes Server Components, Server Actions, input validation (Zod), `jose` session verification, Haversine distance math, and presigned R2 URL generation within a 10 ms CPU budget per request.           |
| **Primary Relational Store**  | Neon PostgreSQL + Drizzle ORM                         | Stores normalized business records (`staff_users`, `products`, `customers`, `orders`, `rental_bookings`, `reviews`, `store_settings`) with ACID transactions and row-level locking (`FOR UPDATE`).         |
| **Public Media Bucket**       | Cloudflare R2 (`media.nityajewellery.in`)             | Serves compressed product WebP photos (5–6 per item) and 5–10 homepage vertical MP4 reels via Cloudflare's edge CDN at ₹0 egress cost.                                                                     |
| **Private Proof Bucket**      | Cloudflare R2 (Private Bucket)                        | Stores customer-uploaded UPI payment screenshots. Blocked from public internet access; readable only by authenticated admins via short-lived signed GET URLs.                                              |
| **Zero-Cost External Flows**  | WhatsApp (`wa.me`) + Consumer Porter App              | Pre-filled click-to-chat URLs for customer screenshot sharing and admin status updates; clipboard dispatch formatter for manual Porter booking.                                                            |
| **Observability**             | Better Stack + Sentry Free                            | Better Stack pings `GET /api/health` every 3 minutes to verify site + Neon DB uptime; Sentry captures runtime frontend and Worker exceptions.                                                              |

### 1.2 Key End-to-End Request Flows

1. **Direct Media Upload Flow (Bypassing Serverless Payload Limits):**

- Admin selects photos (compressed in-browser to WebP) or a short hero MP4 reel → Next.js Server Action validates file MIME type and size, then requests a short-lived **Presigned PUT URL** from Cloudflare R2 → Browser uploads binary bytes **directly to R2** (never passing through Cloudflare Workers) → Browser sends the resulting R2 object key to a Server Action to save in Neon PostgreSQL.

2. **Prepaid Sale Checkout Flow:**

- Guest submits checkout form → Server Action validates inputs via Zod, recalculates prices from Neon DB, computes shipping from PIN prefix, opens a Postgres transaction, locks product rows (`FOR UPDATE`), decrements stock, upserts `customers` by normalized 10-digit phone, creates `orders` + `order_items` + `admin_notifications`, and returns `tracking_token` → UI renders static Dynamic UPI QR image.

3. **Bridal Rental Quote-to-Payment Flow:**

- Shopper passes 5 km Dehugaon check → submits date range + contact info (`QUOTE_REQUESTED`, ₹0 due) → Owner negotiates via phone/WhatsApp and enters `rental_fee` + `security_deposit` (`QUOTE_CONFIRMED`) → Shopper opens `/track/[token]`, scans Dynamic UPI QR for `(rental_fee + security_deposit)`, and submits 12-digit UTR.

> **Your HLD Diagram Task (`docs/diagrams/01-hld-architecture.png` & `.svg`):**
> Draw the components in Section 1.1 and connect them with labeled arrows showing: _(a)_ HTTPS page/action requests, _(b)_ SQL over serverless driver to Neon, _(c)_ Presigned PUT/GET URLs vs. direct browser upload to R2 Public/Private buckets, _(d)_ `wa.me` / Porter handoff, and _(e)_ Better Stack / Sentry monitoring. Export at **3x PNG (white background)** + **SVG**.

---

## 2. Low-Level Design (LLD) — State Machines & Concurrency Rules

### 2.1 Sale Order State Machine

Every `SALE` order must follow strict directional state transitions enforced on the server:

- `AWAITING_PAYMENT` _(Initial state upon order creation; stock is reserved/decremented)_
- → `UTR_SUBMITTED` _(Customer submits 12-digit UTR and/or screenshot)_
- → `CANCELLED` _(Customer abandons or Admin cancels unpaid order → **atomically restores product stock**)_

- `UTR_SUBMITTED`
- → `VERIFIED_PAID` _(Admin confirms credit in bank/UPI app)_
- → `PAYMENT_REJECTED` _(Invalid/unreceived UTR; customer can re-submit corrected UTR on `/track/[token]`)_
- → `CANCELLED` _(Admin cancels fraudulent/abandoned order → **atomically restores product stock**)_

- `VERIFIED_PAID` → `PACKED` → `SHIPPED` _(Admin attaches Porter/courier tracking URL)_ → `DELIVERED` _(Unlocks verified item review)_

### 2.2 Bridal Rental State Machine

Every `RENTAL` order uses a two-stage flow (Quote Negotiation → Prepaid Deposit + Rent):

- `QUOTE_REQUESTED` _(Shopper submits custom `start_date` to `end_date`; ₹0 paid; stock not yet locked)_
- → `QUOTE_CONFIRMED` _(Admin confirms availability, sets negotiated `rental_fee` and `security_deposit`)_
- → `QUOTE_REJECTED` _(Dates unavailable or outside service terms)_

- `QUOTE_CONFIRMED`
- → `UTR_SUBMITTED` _(Shopper pays `rental_fee + security_deposit` via Dynamic UPI QR and submits UTR)_
- → `CANCELLED` _(Shopper declines quote)_

- `UTR_SUBMITTED`
- → `VERIFIED_PAID` _(Admin verifies payment; dates are now hard-blocked against overlapping bookings)_
- → `PAYMENT_REJECTED` _(Admin flags invalid UTR for re-submission)_

- `VERIFIED_PAID` → `DISPATCHED_OR_PICKED_UP` → `ACTIVE_RENTAL` → `RETURNED_PENDING_INSPECTION` → `RETURN_COMPLETED` _(Admin records `late_fee`, `damage_fee`, `return_notes`, and settles net deposit refund; unlocks verified review)_

### 2.3 Hard Business Logic & Concurrency Rules

1. **Atomic Stock Deduction (`SELECT ... FOR UPDATE`):**

- Inside the checkout transaction, lock all target `products` rows in deterministic ID order before checking `stock_qty >= requested_qty`. If any item lacks sufficient stock, roll back the entire transaction immediately so partial orders never occur.

2. **Rental Date-Overlap Check:**

- Before confirming a rental quote (`QUOTE_CONFIRMED`) or marking it paid (`VERIFIED_PAID`), query existing confirmed/active rentals for that `product_id` where `existing.start_date <= requested.end_date AND existing.end_date >= requested.start_date`. Warn the admin if a conflict exists (and block double-confirmation if the item has `stock_qty = 1`).

3. **Immutable Order Snapshots:**

- Copy `product_title`, `unit_price`, and `shipping_fee` into `order_items` and `orders` at creation time. Later price or shipping edits in `/admin` must never alter past orders.

4. **Distance & Shipping Calculation:**

- **Shipping:** Normalize 6-digit PIN code; if it starts with configured Pune prefixes (`411`, `412`), apply `pune_shipping_fee` (`₹50`); otherwise apply `outside_pune_shipping_fee` (`₹150`).
- **Rental Radius:** Compute great-circle distance in kilometers between Dehugaon coordinates (`shop_lat`, `shop_lng`) and browser GPS coordinates using the **Haversine formula**. Unlock rental request only if `distance_km <= max_rental_radius_km` (`5 km`). If GPS permission is denied, fall back to checking whether the customer's PIN prefix is in the allowed local Dehugaon/PCMC PIN list.

> **Your LLD Diagram Task (`docs/diagrams/02-lld-order-rent-states.png` & `.svg`):**
> Draw the two state machines (Sale Flow and Rental Flow) including the stock-restore and deposit-settlement transitions. Export at **3x PNG (white background)** + **SVG**.

---

## 3. End-to-End Web Security Architecture

| Threat Vector                       | Security Control & Implementation Rule                                                                                                                                                                                                     |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Staff Password Compromise**       | Hash passwords using native Web Crypto **`crypto.subtle` PBKDF2** (SHA-256, 100,000 iterations, 16-byte random salt) running in < 1 ms CPU on Cloudflare Workers. Compare hashes using constant-time byte comparison.                      |
| **Session Hijacking / XSS**         | Sign stateless `HS256` JWTs (`jose`) with a 256-bit `SESSION_SECRET` and store in a cookie with `HttpOnly=true`, `Secure=true`, `SameSite=Lax`, `Path=/`, and 7-day expiry.                                                                |
| **Unauthorized Admin Execution**    | Apply two layers: _(1)_ `middleware.ts` blocks unauthenticated requests to `/admin/*` and `/superadmin/*`; _(2)_ Every Server Action explicitly calls `requireShopAdmin()` or `requireSuperAdmin()` before reading or mutating Neon DB.    |
| **Demo Sandbox Tampering**          | When `DEMO_MODE=true`, 1-click Demo Login issues a `DEMO_ADMIN` role cookie. Server Actions block `DEMO_ADMIN` from modifying `upi_id`, `staff_users`, or deleting core seed data.                                                         |
| **Guest Order Enumeration (IDOR)**  | Never expose sequential order IDs in URLs. Generate a cryptographically random 32-character URL-safe `tracking_token` for `/track/[token]`. Manual order lookup requires matching **both** `order_number` AND normalized 10-digit `phone`. |
| **Customer PII Exposure**           | Public product pages and reviews never return phone numbers, full addresses, or full surnames—format reviewer names strictly as `First Name + Last Initial` (e.g., `Priya K.`).                                                            |
| **Client-Side Price Tampering**     | Checkout Server Actions accept only `{ productId, quantity }` from the client and fetch authoritative prices and shipping fees directly from Neon PostgreSQL inside the transaction.                                                       |
| **Duplicate / Fake UTR Replay**     | Enforce a database `UNIQUE` constraint on `upi_utr` (ignoring nulls) so one bank transaction reference cannot be submitted across multiple orders. Validate 12-digit numeric format via Zod.                                               |
| **Unrestricted R2 File Uploads**    | Generate short-lived (5-minute) presigned PUT URLs only after verifying role/order ownership, locking exact `Content-Type` (`image/webp`, `image/jpeg`, `image/png`, `video/mp4`) and max byte size (2 MB images, 25 MB hero reels).       |
| **Private Payment Screenshots**     | Store UPI screenshots in a **private R2 bucket** with no public domain. Generate 5-minute presigned GET URLs on demand only inside `requireShopAdmin()` actions.                                                                           |
| **Silent Payment Config Tampering** | Log every update to `store_settings` (especially `upi_id`, `upi_payee_name`, and shipping rates) into `settings_audit_logs` with `staff_user_id`, `old_value`, `new_value`, and timestamp.                                                 |
| **Brute Force & Form Spam**         | Enable Cloudflare WAF rate-limiting rules on `/login`, order creation, and order lookup routes, backed by strict server-side Zod schemas on every mutation.                                                                                |

---

## 4. Database Design Specification (SMS Blueprint — No Code)

Use the **Story → Model → Schema** workflow to design your ER diagram visually in **dbdiagram.io** or **DrawDB** before writing `schema.ts`. Store all monetary values in **integer paise** (e.g., `₹50.00` = `5000`) to avoid floating-point rounding bugs.

### 4.1 Core Entities, Attributes & Relationships

1. **`staff_users`** _(Admin & Developer accounts)_

- **Attributes:** Primary key ID, full name, unique email, unique 10-digit phone, PBKDF2 password hash, role (`SHOP_ADMIN` | `SUPERADMIN`), active status flag, timestamps.

2. **`store_settings`** _(Single configuration row)_

- **Attributes:** Singleton key (`id = 1`), shop name, inquiry phone, WhatsApp phone, shop timings text, Dehugaon latitude & longitude, max rental radius in km (default `5`), Pune PIN prefixes list, Pune shipping fee (paise), outside-Pune shipping fee (paise), active `upi_id`, `upi_payee_name`, fallback static UPI QR R2 key, `orders_paused` flag, updated timestamp.

3. **`settings_audit_logs`** _(1:N from `staff_users`)_

- **Attributes:** Primary key ID, foreign key to `staff_users`, setting field name, old value, new value, created timestamp.

4. **`categories`** _(Dynamic jewelry categories)_

- **Attributes:** Primary key ID, unique slug, display name, sort order, active flag, timestamps.

5. **`products`** _(N:1 to `categories`)_

- **Attributes:** Primary key ID, foreign key to `categories`, unique slug, title, free-text description (sizes, polish, weight, care notes), sale price (paise), stock quantity (integer, `>= 0`), `is_rentable` boolean, `is_featured` boolean, `is_active` boolean, timestamps.

6. **`product_images`** _(N:1 to `products` — max 5–6 per product)_

- **Attributes:** Primary key ID, foreign key to `products` (cascade delete), R2 public object key, alt text, sort order, created timestamp.

7. **`hero_reels`** _(Homepage & Trending vertical videos — 5–10 total)_

- **Attributes:** Primary key ID, optional foreign key to `products` (nullable, to link a reel to a featured bridal set), title/caption, R2 public video object key, R2 thumbnail object key, sort order, active flag, created timestamp.

8. **`customers`** _(Phone-keyed shopper records)_

- **Attributes:** Primary key ID, **unique** normalized 10-digit phone number, full name, latest saved address, latest saved 6-digit PIN code, optional PIN/password hash (nullable, for returning order history), timestamps.

9. **`orders`** _(N:1 to `customers`)_

- **Attributes:** Primary key ID, **unique** human-readable `order_number` (e.g., `NJ-2026-1001`), **unique** unguessable `tracking_token`, foreign key to `customers`, order type (`SALE` | `RENTAL`), status (covering Sale & Rental state machines), customer name/phone/address/PIN snapshot, subtotal (paise), shipping fee (paise), total payable (paise), **unique** nullable 12-digit `upi_utr`, private R2 screenshot key, payment verified timestamp, Porter/courier tracking URL, admin notes, timestamps.

10. **`order_items`** _(N:1 to `orders`, N:1 to `products`)_

- **Attributes:** Primary key ID, foreign key to `orders` (cascade delete), foreign key to `products` (restrict delete so historical orders stay intact), product title snapshot, unit price snapshot (paise), quantity (`>= 1`).

11. **`rental_bookings`** _(1:1 extension table for `RENTAL` orders)_

- **Attributes:** Primary key ID, **unique** foreign key to `orders` (enforces 1:1 relationship), foreign key to `products`, rental `start_date`, rental `end_date`, customer GPS latitude & longitude (nullable if PIN fallback used), calculated distance in km, negotiated `rental_fee` (paise), `security_deposit` (paise), deposit status (`PENDING` | `HELD` | `PARTIALLY_REFUNDED` | `REFUNDED` | `FORFEITED`), `late_fee` (paise, default `0`), `damage_fee` (paise, default `0`), `deposit_refunded` (paise, default `0`), return inspection notes, timestamps.

12. **`reviews`** _(Verified purchase/rental reviews & Instagram features)_

- **Attributes:** Primary key ID, foreign key to `products` (cascade delete), **unique** nullable foreign key to `order_items` (enforces max 1 review per purchased/rented item), source type (`VERIFIED_PURCHASE` | `VERIFIED_RENTAL` | `INSTAGRAM_FEATURE`), masked reviewer display name (e.g., `Priya K.`), star rating (`1` to `5`), optional comment text, optional R2 review photo key, optional admin reply, `is_visible` boolean (default `true`), created timestamp.

13. **`admin_notifications`** _(In-app notification bell feed)_

- **Attributes:** Primary key ID, optional foreign key to `orders`, notification type (`NEW_SALE_ORDER` | `UTR_SUBMITTED` | `NEW_RENTAL_QUOTE` | `RENTAL_DUE_TODAY`), title, message, `is_read` boolean (default `false`), created timestamp.

### 4.2 Mandatory Constraints & Indexes Checklist (Verify Before Writing `schema.ts`)

- **Unique Constraints:** `staff_users.email`, `staff_users.phone`, `categories.slug`, `products.slug`, `customers.phone`, `orders.order_number`, `orders.tracking_token`, `orders.upi_utr`, `rental_bookings.order_id`, and `reviews.order_item_id`.
- **Check Constraints:** `products.stock_qty >= 0`, `order_items.quantity >= 1`, `reviews.rating BETWEEN 1 AND 5`, and `rental_bookings.end_date >= rental_bookings.start_date`.
- **Performance Indexes:** Index `products(category_id, is_active)`, `orders(customer_id, created_at)`, `orders(status)`, `rental_bookings(product_id, start_date, end_date)`, `reviews(product_id, is_visible)`, and `admin_notifications(is_read, created_at)`.

> **Your ERD Design Task (`docs/diagrams/03-db-schema-erd.png` & `docs/diagrams/schema.dbml`):**
> Model all 13 tables above in dbdiagram.io or DrawDB, arrange them in a clean 3-column grid so text is readable on mobile phones, verify every `1:1` and `1:N` Crow's Foot line, and share your diagram here for review before coding `schema.ts`.

---
