# Product Requirements Document (PRD)

- **Project:** Nitya Jewellery — Mobile-First E-Commerce & Bridal Rental PWA
- **Client:** Nitya Jewellery, Dehugaon, Pune, Maharashtra (`@nitya_jwllery15`)
- **Developer:** Solo Full-Stack Engineer
- **Target Timeline:** December 2026 – February 2027
- **Architecture Theme:** _"₹0-Until-Growth Architecture"_ (₹0/month recurring cloud cost until customer volume justifies paid tiers; ~₹550–₹950/year for the `.in` domain only)

---

## 1. Problem Statement & Business Context

Nitya Jewellery is a local imitation and bridal jewelry shop in Dehugaon, Pune. Currently, the owner manages product inquiries, bridal set rentals, payment confirmations, and local deliveries manually through Instagram DMs, WhatsApp messages, and phone calls.

- **Current Scale:** 20–50 visitors/day (~1–5 concurrent requests at peak).
- **Operating Budget:** ₹100–₹500/month maximum. Standard e-commerce SaaS subscriptions (₹2,000–₹4,000/month) and payment gateway fees (~2.36% per order) are unaffordable at early volume.
- **Core Goal:** Replace manual DM chaos with a fast, mobile-first Progressive Web App (PWA) for shoppers and an installable mobile Admin Dashboard for the shop owner—while keeping recurring infrastructure costs at **₹0/month** until the shop scales.

---

## 2. User Roles & Access Boundaries

| Role                                 | Access Path                                                         | Authentication                                                           | Capabilities & Boundaries                                                                                                                                                                                                          |
| ------------------------------------ | ------------------------------------------------------------------- | ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Guest Shopper**                    | Public Storefront (`/`, `/products/...`, `/checkout`, `/track/...`) | None required (Phone-keyed guest records + private order tracking token) | Browses catalog, watches homepage bridal reels, checks 5 km rental eligibility, places prepaid buy orders or rental quote requests, tracks orders, and submits verified reviews.                                                   |
| **Shop Owner (`SHOP_ADMIN`)**        | `/admin/*` (Installable Android PWA)                                | Email/Phone + Password (`jose` HttpOnly session cookie)                  | Manages categories, products, homepage reels, UPI ID/QR, shipping rates, rental radius, verifies 12-digit UTRs, sets negotiated rental prices & deposits, copies Porter dispatch blocks, and settles post-rental damage/late fees. |
| **Developer (`SUPERADMIN`)**         | `/superadmin/*`                                                     | Email/Phone + Password (`jose` HttpOnly session cookie)                  | Configures Dehugaon shop GPS coordinates, Pune PIN code prefixes, resets `SHOP_ADMIN` passwords, and toggles order-pause or maintenance switches.                                                                                  |
| **Recruiter Sandbox (`DEMO_ADMIN`)** | Separate Demo URL (`*.pages.dev`)                                   | 1-Click Demo Login button (when `DEMO_MODE=true`)                        | Explores all `/admin` screens and seeded orders safely; blocked from editing `upi_id`, staff passwords, or deleting core seed data.                                                                                                |

---

## 3. Fixed Shop & Operational Rules

1. **Catalog Scope (Jewelry Only):** V1 sells and rents **imitation and bridal jewelry only** (no cosmetics).
2. **Dynamic Categories:** Pre-seeded with popular Indian imitation jewelry categories (_Bridal Sets, Necklaces & Chokers, Bangles & Kadas, Earrings & Jhumkas, Nath & Mangalsutra, Maang Tikka & Hair Accessories_). `SHOP_ADMIN` can create, rename, reorder, or hide categories at any time.
3. **Product Listings & Descriptions (No Rigid SKU Matrix):** Each product has 5–6 compressed photos and a flexible free-text **Description** field where the shop owner writes available bangle/ring sizes (e.g., `2.4, 2.6, 2.8`), polish finish, weight, and styling notes.
4. **Strict Payment & Return Policy:** **"No Cash on Delivery (COD) / No Returns."** Every sale order is 100% prepaid via UPI (GPay / PhonePe).
5. **Flat Shipping Tiers:** **₹50 within Pune** (auto-detected via Pune PIN code prefixes) and **₹150 outside Pune** (editable by `SHOP_ADMIN` in settings).
6. **Bridal Rental Rules (5 km Radius + Negotiated Pricing):**

- Only items flagged as rentable can be requested for rent.
- Shopper must be within **5 km** of Dehugaon (checked via Browser Geolocation + Haversine formula, with Pune PIN prefix fallback if GPS is denied).
- **Negotiated Quote Workflow:** Because bridal rental pricing varies by event duration and set combination, shoppers select a **custom date range** (`start_date` to `end_date`) and submit a Rental Request with **₹0 due upfront**. After submission, the screen confirms: _"Your rental request has been sent. The shop owner will call or WhatsApp you shortly to confirm availability and finalize the rental price and security deposit."_
- Once finalized by phone/WhatsApp, `SHOP_ADMIN` enters the agreed **Rental Fee** and **Refundable Security Deposit** on the order and confirms the quote—unlocking the Dynamic UPI QR code on the shopper's `/track/[token]` page.
- **Post-Rental Return & Damage Settlement:** When jewelry is returned, `SHOP_ADMIN` records any `late_fee` or `damage_fee` and settles the net deposit refund (`Security Deposit - Late Fee - Damage Fee`).

---

## 4. Functional Requirements

### M1. Public Storefront & Media Showcase

- **FR-1.1:** Homepage displays a curated **Hero & Trending Reels** carousel (5–10 short vertical MP4 videos managed by `SHOP_ADMIN`) alongside featured categories and bestsellers.
- **FR-1.2:** Product listing pages support filtering by Category, Availability (`In Stock` / `Sold Out`), and Mode (`Buy` / `Rent Available`), plus search by title.
- **FR-1.3:** Product detail pages display up to 5–6 zoomable photos, price, stock count, free-text description (sizes/details), rental badge (if rentable), and verified customer reviews. (No videos on product detail pages to preserve bandwidth.)

### M2. Guest Cart & Prepaid Sale Checkout

- **FR-2.1:** Shoppers add sale items to a persistent cart drawer and proceed to guest checkout without creating an account.
- **FR-2.2:** Checkout validates `Full Name`, `10-digit Indian Phone Number`, `Full Address`, and `6-digit Pincode` via Zod, and automatically applies ₹50 (Pune) or ₹150 (Outside Pune) shipping.
- **FR-2.3:** Submitting the order creates or updates a `customers` record keyed by normalized 10-digit phone number, locks product stock atomically, and displays a **Dynamic UPI QR Code** (rendered as a static image with exact amount + Order Number—never a clickable `upi://` browser intent) plus the shop's UPI ID for manual copy.
- **FR-2.4:** Shopper submits their **12-digit UPI UTR reference number** (and optional payment screenshot) on the order screen, plus a 1-click **"Send Screenshot on WhatsApp"** button pre-filled with order details.

### M3. Bridal Rental Request & Quote Settlement

- **FR-3.1:** Tapping **"Request for Rent"** on a rentable product triggers the 5 km Dehugaon distance check. If > 5 km, renting is blocked with a clear notice explaining the local 5 km pickup/delivery rule (while keeping the "Buy Now" option active).
- **FR-3.2:** Eligible shoppers pick `start_date` and `end_date`, enter their contact/address details, and submit a Rental Request. The system flags overlapping confirmed rentals on those dates so the owner sees conflicts immediately.
- **FR-3.3:** `SHOP_ADMIN` reviews the request, enters the negotiated `rental_fee` and `security_deposit`, and moves the order to `QUOTE_CONFIRMED`.
- **FR-3.4:** The shopper opens `/track/[token]` (or taps the WhatsApp link sent by the owner), sees the confirmed rental + deposit breakdown, scans the Dynamic UPI QR, and submits their 12-digit UTR.

### M4. Order Tracking, WhatsApp & In-App Notifications

- **FR-4.1:** Every order gets an unguessable `/track/[token]` URL and can also be looked up via `Order Number + 10-Digit Phone`.
- **FR-4.2:** The tracking page displays a step-by-step visual timeline (`Order Placed` → `UTR Submitted` → `Payment Verified` → `Packed` → `Shipped` → `Delivered`, plus Rental Return & Deposit Settlement status) and an in-app activity log.
- **FR-4.3:** `/admin` includes an **In-App Notification Bell** alerting the owner to new orders, submitted UTRs, new rental requests, and rentals due back today.
- **FR-4.4:** Every order card in `/admin` includes a 1-tap **"Send Status on WhatsApp"** button (`wa.me/91...`) pre-filled with the customer's status update and live `/track/[token]` link.

### M5. Admin Catalog, Inventory & Porter Dispatch

- **FR-5.1:** `SHOP_ADMIN` creates/edits products, compresses 5–6 images in the browser, and uploads directly to Cloudflare R2.
- **FR-5.2:** `SHOP_ADMIN` verifies submitted UTRs/screenshots in 1 click (`Mark Payment Verified`), or rejects invalid/unreceived payments (`Reject Payment` — restoring stock if cancelled).
- **FR-5.3:** For Pune deliveries, `/admin` provides a **1-Click "Copy Porter Dispatch"** button that formats Pickup Address, Customer Name, Phone, Drop Address, Google Maps pin link, and Order ID for pasting into the consumer Porter app, plus an input to save the Porter tracking link.

### M6. Verified Reviews & Social Proof

- **FR-6.1:** Once an order reaches `DELIVERED` or `RETURN_COMPLETED`, `/track/[token]` unlocks a **"Rate & Review"** form (1–5 stars, optional 5–500 char text, optional 1 customer photo) for each purchased/rented item.
- **FR-6.2:** Product pages also include a **"Bought this? Write a Verified Review"** modal unlocked by verifying `Order Number + 10-Digit Phone` against a completed order containing that product (limited to 1 review per order item).
- **FR-6.3:** Public reviews mask customer names (`First Name + Last Initial`, e.g., `Priya K.`). `SHOP_ADMIN` can also post curated Instagram customer photos with an `Instagram Feature` badge and hide abusive reviews.

---

## 5. Non-Functional Requirements (NFRs)

- **Performance:** Fast initial page loads on budget Android devices over 4G; product photos compressed to WebP (< 200 KB each); zero client-side video transcoding; zero heavy animation libraries.
- **Reliability & Cost:** Must operate inside Cloudflare Pages/Workers Free, Cloudflare R2 Free (10 GB / ₹0 egress), and Neon PostgreSQL Free (1 GB / 100 CU-hours) with zero surprise bills.
- **Data Integrity:** Stock deductions and order creation must run inside ACID database transactions with row-level locking (`FOR UPDATE`) so concurrent buyers cannot oversell a single-piece item.
- **Security:** Admin routes protected by `HttpOnly`, `Secure`, `SameSite=Lax` signed JWT session cookies (`jose`) and Web Crypto PBKDF2 password hashing. Customer UPI screenshots stored in a private R2 bucket accessible only via short-lived signed URLs.

---

## 6. Explicit V1 Cuts (Out of Scope)

To protect the solo 1–1.5 month timeline and ₹0-Until-Growth budget, the following are explicitly excluded from V1:

- **No SMS OTP Verification:** Avoids ₹5,900/year TRAI DLT registration and per-SMS fees.
- **No Payment Gateway Integration (Razorpay / Cashfree):** Avoids ~2.36% transaction fees and heavy business KYC.
- **No Google Maps Paid APIs or Porter Enterprise API:** Replaced by Browser GPS + Haversine math, Pune PIN prefix matching, and the 1-click Porter copy helper.
- **No Product-Page Videos or Multi-Variant SKU Tables:** Videos live only on the Homepage/Trending section (5–10 total); variants are handled via the free-text product description.

---
