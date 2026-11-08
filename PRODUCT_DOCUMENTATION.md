# PaySync POS — Complete Product & Technical Architecture Documentation

## 1. Executive Summary
**PaySync POS** is an enterprise-grade, multi-country, offline-first Retail Point of Sale (POS), Payment Reconciliation, and AI Copilot Operating System purpose-built for African and global retail merchants (Nigeria 🇳🇬, Kenya 🇰🇪, Ghana 🇬🇭, and Global 🌐).

It eliminates the three biggest operational headaches in emerging-market retail:
1. **Fake Bank Transfer Alerts & Unverified Debits:** Replaces manual SMS/screenshot checks with cryptographic real-time webhooks and a **Strict Webhook Print Lock** (receipts cannot print until payment is verified by the switch).
2. **POS Terminal Keypad Errors:** Pushes exact invoice amounts directly to physical POS terminals (**Moniepoint**, **OPay**, **Squad by GTCO**) via Serial Number (`SN`) binding, or triggers direct mobile money prompts (**Safaricom M-Pesa STK Push**, **MTN MoMo**, **Telecel Cash**).
3. **Opaque Net Settlement & Margin Erosion:** Automatically deducts gateway tariffs (e.g., 0.5% capped at ₦1,000, CBN ₦50 stamp duty, Daraja tariffs), tracks Cost of Goods Sold (COGS), and monitors supplier inflation via the **PaySync AI Copilot**.

---

## 2. Portal Separation & Routing Architecture

PaySync enforces a strict split between the **Public Marketing Portal** and the **Protected SaaS Application Portal**:

| Route Path | Portal / Module | Purpose & Access Control |
| :--- | :--- | :--- |
| `/` | **Public Marketing Portal** | Hero section, "3 Retail Headaches Solved", Feature matrix, Transparent SaaS Pricing (`Starter`, `Growth`, `Enterprise`), Testimonials, and Free Trial onboarding. |
| `/app/login` | **Authentication Portal** | Merchant & Staff login with Role-Based Demo Switcher (`Owner`, `Supervisor`, `Cashier`). |
| `/app/signup` | **Merchant Onboarding** | Self-service tenant registration with store name, CAC/RC details, and branch setup. |
| `/app/forgot-password` | **Account Recovery** | OTP & email/phone credential recovery flow. |
| `/app/dashboard` | **Protected SaaS App Shell** | Houses the core operational modules (`Cashier POS`, `Inventory`, `Bookkeeping`, `Owner Dashboard`, `SaaS Billing`, `AI Copilot`, `Super Admin`). |
| `/app/dashboard/settings/regional-setup` | **Module 14: Regional Setup Wizard** | Standalone 3-step setup wizard for **Nigeria**, **Kenya**, and **Ghana** payment rails & POS terminal binding. |
| `/app/dashboard/settings/hardware-payments` | **Module 9: Payment Rails & Hardware Hub** | Deep technical webhook inspector, HMAC-SHA512/RSA replay simulator, and multi-adapter toggle registry. |

---

## 3. Core Functional Modules (Modules 1 – 14)

### Module 1 & 2: Authentication, RBAC & Supervisor PIN Security Shield
- **3-Tier Role Hierarchy:**
  - **Cashier:** Access to Cashier POS, Barcode Scanner, and Transfer Listener Drawer. Restricted from voiding carts, deleting line items, overriding prices, or viewing Owner P&L without authorization.
  - **Supervisor / Store Manager:** Assigned a 4-digit security PIN (e.g., `4321`) to authorize high-risk cashier actions in real time.
  - **Merchant Owner:** Full executive access to multi-branch analytics, staff RBAC management, regional gateway setup, and net settlement ledgers.
- **Immutable Security Audit Log:** Every supervisor PIN override (`cart_void`, `item_deletion`, `price_override`, `custom_discount`) is recorded with a masked PIN, timestamp, branch, cashier name, and financial exposure.

### Module 3: Cashier POS, Anti-Fake Alert Shield & Multi-Mode Barcode Scanner (Module 11)
- **Zero-Latency Barcode Engine (`src/utils/barcodeLogic.ts`):**
  - Supports physical USB/Bluetooth HID laser scanners (auto-focused input) and a built-in **Camera Barcode Scanner Modal** (`html5-qrcode` / viewfinder with laser alignment).
  - Includes **Continuous Fast-Scan Mode** for high-volume checkout queues and an **Instant "Barcode Not Found" Quick-Add Modal** to register unknown items on the fly.
  - Built-in **EAN-13 Barcode Generator** (`615` Nigerian GS1 prefix + check digit calculator) and printable thermal barcode sticker sheet.
- **Multi-Unit Retail & Wholesale Pricing:** Instant toggle between **Single Retail Unit** and **Wholesale Carton** pricing with automatic stock deduction ratios.
- **Background NIBSS / NIP Transfer Listener Drawer:** Captures incoming bank transfers in real time with voice announcements (*Web Speech API*) and one-click linking to active receipts.

### Module 4: Multi-Currency & Regional PaymentAdapter Engine
- **Dynamic Country Profiles (`src/utils/paymentAdapters.ts`):**
  - 🇳🇬 **Nigeria (`NGN ₦`):** FIRS VAT (7.5%), Moniepoint POS, OPay POS, Squad by GTCO POS, Squad GTBank Virtual Account, NIBSS Instant Transfer, Cash.
  - 🇰🇪 **Kenya (`KES KSh`):** KRA VAT (16.0%), Safaricom M-Pesa STK Push (Daraja 2.0), Airtel Money Kenya, PesaLink Bank Switch, Cash.
  - 🇬🇭 **Ghana (`GHS GH₵`):** GRA VAT (15.0%), MTN MoMo Ghana, Telecel Cash, GhIPSS Instant Pay, Cash.
  - 🌐 **Global (`USD $`):** Sales Tax (8.25%), Stripe Smart Card Gateway, Instant ACH / FedNow Wire, Cash.
- **Smart Split-Payment Engine:** Allows customers to split a single checkout across multiple payment rails (e.g., partial Cash + partial Bank Transfer or M-Pesa) with live remaining balance tracking.

### Module 5: Inventory, GRN Restocking & Supplier Credit Ledger
- **Goods Received Note (GRN) Workflow:** Restock inventory from registered depots, automatically recalculate weighted cost prices, and track partial or credit payments owed to suppliers.
- **Inter-Branch Stock Transfers:** Move stock between branches (e.g., *Ikeja Supermarket*, *Alaba Wholesale Depot*, *Uyo Branch*) with full transfer audit numbers.
- **Bulk CSV Onboarding:** Drag-and-drop CSV parser with row-by-row validation and error flagging.

### Module 6: Automated Bookkeeping, Expense Tracker & Net P&L Statement
- **Real-Time Income Statement:**
  $$\text{Net Profit} = \text{Gross Revenue} - \text{COGS} - \text{POS Gateway Fees} - \text{Operating Expenses}$$
- **Nigerian & Regional OPEX Categories:** Track generator diesel, NEPA/EKEDC utility tokens, staff wages, LAWMA/security levies, and packaging directly against Cash Drawer, Moniepoint MFB, or OPay Merchant balances.
- **Customer Credit (Debtors) Book:** Track VIP/wholesale credit sales, due dates, and partial repayments.

### Module 7 & 8: The PaySync AI Copilot Suite (4 Intelligent Agents)
1. **Agent 1 — WhatsApp "CFO" & Natural Language Query Agent:** Conversational assistant supporting English and Nigerian Pidgin queries on net profit, top cashiers, and branch comparisons.
2. **Agent 2 — Inflation & Margin Sentinel Agent:** Monitors wholesale restock cost hikes against shelf prices. Triggers a **Margin Compression Alert** when gross margin drops below the target threshold (e.g., 15%) with a **"One-Click Update Shelf Price"** action.
3. **Agent 3 — Cashier Fraud & Anomaly Detection Sentinel:** Background analytical engine detecting high post-cash void frequencies, unassociated physical cash drawer openings, and 14-day rolling shift shortage deviations.
4. **Agent 4 — Customer Retention & Loyalty Agent:** Identifies regular shoppers at risk of churn based on purchase cycles and dispatches automated WhatsApp 5% loyalty discount offers.

### Module 9, 10 & 14: Fintech Gateways, Hardware Binding & Enterprise Scale
- **Unified Nigerian Fintech Gateway (`src/utils/fintechGateway.ts`):**
  - **Moniepoint (Monnify):** Collections API & POS Terminal Push (`monnify-signature` HMAC-SHA512).
  - **OPay Business:** Mobile Transfer Listener & OPay Smart POS Push (`opay-rsa-signature` RSA-SHA256).
  - **Squad (by GTCO):** Direct GTBank (`058`) clearing switch & Squad S1 Android POS Push (`x-squad-signature` HMAC-SHA512).
- **Dedicated Regional Payment & Hardware Setup Wizard (`/app/dashboard/settings/regional-setup`):**
  - Step-by-step country card selector (🇳🇬 Nigeria, 🇰🇪 Kenya, 🇬🇭 Ghana), dynamic credential forms, physical POS terminal SN binding table, live sandbox connection verification, and state locking.
- **Asynchronous Webhook Queue & Idempotency Engine (`src/utils/enterpriseScaleLogic.ts`):**
  - Sub-50ms `200 OK` ingestion response, strict idempotency enforcement on `session_id` and `rrn` (blocks duplicate replay attacks with `409 Conflict`), and forged signature rejection (`401 Unauthorized`).
- **Offline-First Resiliency (Dexie.js / IndexedDB):**
  - Local product catalog caching and offline order queuing (`src/db/offlineDb.ts`) with deterministic SHA-like order hashes and automatic cloud reconciliation upon network restoration.

---

## 4. Verification & Testing Suite
All core financial, cryptographic, barcode, AI sentinel, and regional setup calculations are decoupled into pure TypeScript modules in `src/utils/` and verified by **57 automated unit tests** (`npx tsx --test src/utils/*.test.ts`):
- `src/utils/reconciliation.test.ts` — Cart totals, VAT, POS fee caps, net settlement, and split payments.
- `src/utils/paymentAdapters.test.ts` — Multi-currency formatting (`NGN`, `KES`, `GHS`, `USD`), regional VAT, and M-Pesa STK Push initiation.
- `src/utils/fintechGateway.test.ts` — Moniepoint, OPay, and Squad by GTCO dynamic NUBAN generation, terminal push locking, and webhook verification.
- `src/utils/paymentRailsLogic.test.ts` — HMAC-SHA512 / RSA signature verification and replay protection.
- `src/utils/enterpriseScaleLogic.test.ts` — Sub-50ms webhook queue ingestion, tenant isolation, and offline sync hashing.
- `src/utils/barcodeLogic.test.ts` — GS1 EAN-13 check-digit calculation, SKU matching, and CSV bulk parsing.
- `src/utils/aiCopilotLogic.test.ts` — Margin compression math, anomaly detection, and predictive restock velocity.
- `src/utils/billingAndSecurity.test.ts` — Supervisor PIN validation, audit log masking, and SaaS subscription renewal math.
- `src/utils/regionalSetupLogic.test.ts` — Module 14 regional setup validation and sandbox handshake simulation for Nigeria, Kenya, and Ghana.
