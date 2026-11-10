/**
 * Pure business logic and data structures for PaySyncOS Master Landing Page & Knowledge Hub
 */

export interface TelemetryRail {
  id: string;
  name: string;
  uptime: string;
  latencyMs: number;
  status: 'ONLINE' | 'DEGRADED' | 'OPERATIONAL';
  region: 'NG' | 'KE' | 'GH' | 'PAN-AFRICA';
}

export const TELEMETRY_RAILS: TelemetryRail[] = [
  { id: 'nibss-monnify', name: 'NIBSS / MONNIFY', uptime: '99.9%', latencyMs: 180, status: 'OPERATIONAL', region: 'NG' },
  { id: 'opay-pos', name: 'OPAY POS PUSH', uptime: '99.95%', latencyMs: 210, status: 'ONLINE', region: 'NG' },
  { id: 'squad-gtco', name: 'SQUAD GTCO', uptime: '99.8%', latencyMs: 195, status: 'OPERATIONAL', region: 'NG' },
  { id: 'safaricom-mpesa', name: 'SAFARICOM M-PESA', uptime: '99.99%', latencyMs: 140, status: 'ONLINE', region: 'KE' },
  { id: 'mtn-momo', name: 'MTN MOMO', uptime: '99.9%', latencyMs: 230, status: 'ONLINE', region: 'GH' },
];

export interface TerminalSimulationResult {
  rrn: string;
  terminalId: string;
  terminalModel: string;
  amount: number;
  currency: string;
  hmacSignature: string;
  spokenText: string;
  timestamp: string;
  authCode: string;
  cardPanMasked: string;
  merchantName: string;
  branchName: string;
  latencyMs: number;
}

export function generateHMAC512Preview(input: string): string {
  // Deterministic hex preview generator for live developer simulator
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = (hash << 5) - hash + input.charCodeAt(i);
    hash |= 0;
  }
  const hexPart = Math.abs(hash).toString(16).padStart(8, '0');
  return `sha512_live_${hexPart}a9b2c3d4e5f67890123456789abcdef0123456789abcdef0123456789abcdef0`;
}

export function buildTerminalSimulation(amount: number = 28500, terminalId: string = 'MP-8839201'): TerminalSimulationResult {
  const rrn = `24${Date.now().toString().slice(-10)}`;
  const payloadString = `${terminalId}:${amount}:${rrn}`;
  const hmacSignature = generateHMAC512Preview(payloadString);

  return {
    rrn,
    terminalId,
    terminalModel: 'Moniepoint Smart POS Terminal #1',
    amount,
    currency: 'NGN',
    hmacSignature,
    spokenText: `Payment confirmed. ${amount.toLocaleString()} Naira received`,
    timestamp: new Date().toISOString(),
    authCode: `AUTH-${Math.floor(100000 + Math.random() * 900000)}`,
    cardPanMasked: '5399-41**-****-8821',
    merchantName: 'EKO MEGA SUPERMARKET LTD',
    branchName: 'Ikeja Flagship Store',
    latencyMs: 184,
  };
}

export type IndustryModeKey = 'retail' | 'qsr' | 'pharmacy';

export interface IndustryModeSpec {
  id: IndustryModeKey;
  label: string;
  tagline: string;
  badge: string;
  iconName: string;
  features: string[];
  metrics: { label: string; value: string; detail: string }[];
  previewHeadline: string;
  previewSubtext: string;
  sampleItems: { name: string; sku: string; price: number; stockOrBatch: string }[];
}

export const INDUSTRY_MODES: Record<IndustryModeKey, IndustryModeSpec> = {
  retail: {
    id: 'retail',
    label: 'Supermarket & Wholesale',
    tagline: 'High-speed checkout with laser barcode streaming & dynamic NUBAN bank transfer listeners.',
    badge: '🛒 HIGH-THROUGHPUT RETAIL',
    iconName: 'Store',
    previewHeadline: 'Carton-Level Inventory & Sub-Second Barcode Processing',
    previewSubtext: 'Built for busy Nigerian cashiers. Continuous fast-scan mode captures Indomie cartons and Milo tins with automated 7.5% FIRS VAT calculation.',
    features: [
      'Continuous barcode loop for scanning 20+ grocery items back-to-back',
      'Dynamic per-order NUBAN transfer listener with immediate audio chimes',
      'Carton vs. Single pack breakdown with automated inventory recalculation',
      'IndexedDB offline caching so cashiers keep scanning during internet downtime',
    ],
    metrics: [
      { label: 'Counter Throughput', value: '1.2s', detail: 'Per scanned grocery item' },
      { label: 'Fake Alert Losses', value: '0.0%', detail: 'Hardware receipt locking' },
      { label: 'Settlement Speed', value: 'T+0', detail: 'Direct to merchant GTBank/OPay' },
    ],
    sampleItems: [
      { name: 'Indomie Super Pack Carton (40 pcs)', sku: 'IND-SP-40', price: 14500, stockOrBatch: '36 Cartons in stock' },
      { name: 'Peak Milk Refill Pouch 400g', sku: 'PEAK-RF-400', price: 4800, stockOrBatch: '68 Units in stock' },
      { name: 'Power Oil Pure Veg Oil 3L', sku: 'POW-OIL-3L', price: 11200, stockOrBatch: '24 Units in stock' },
    ],
  },
  qsr: {
    id: 'qsr',
    label: 'QSR & Fast Food (Kilimanjaro Scale)',
    tagline: 'Dual-queue counter dispatch (Dine-In vs. Takeaway) with real-time Kitchen Display System (KDS).',
    badge: '🍗 ENTERPRISE HOSPITALITY',
    iconName: 'Utensils',
    previewHeadline: 'Multi-Branch Commissary & High-Volume Counter Lines',
    previewSubtext: 'Engineered for high-volume quick service restaurant chains. Dual packaging tokens prevent food delivery mix-ups during lunch rush hours.',
    features: [
      'Dual-Queue Token System: Auto-routes Dine-In table slips vs Takeaway counter tokens',
      'Central kitchen commissary stock transfers with raw ingredient yield tracking',
      'Live Kitchen Display System (KDS) screen with prep countdown timers',
      'Combo meal modifier builder (e.g., Jollof Rice + Fried Chicken + Chivita)',
    ],
    metrics: [
      { label: 'Order Dispatch', value: '< 45s', detail: 'Counter to kitchen printer' },
      { label: 'Delivery Accuracy', value: '99.9%', detail: 'Dual token packaging validation' },
      { label: 'Commissary Yield', value: '98.4%', detail: 'Zero untracked meat/rice leakage' },
    ],
    sampleItems: [
      { name: 'Kilimanjaro Jollof Rice Combo (Large)', sku: 'QSR-JOL-01', price: 3800, stockOrBatch: 'Kitchen Active' },
      { name: 'Crispy Fried Chicken Drumstick', sku: 'QSR-CHK-DRUM', price: 1950, stockOrBatch: 'Hot Station' },
      { name: 'Chivita 100% Real Fruit Juice 1L', sku: 'QSR-BEV-CHIV', price: 2100, stockOrBatch: 'Cold Display' },
    ],
  },
  pharmacy: {
    id: 'pharmacy',
    label: 'Pharmacy & Multi-Branch Clinics',
    tagline: 'Batch expiry tracking, FEFO dispensing, and strict dual-control cashier drawer reconciliation.',
    badge: '💊 CLINICAL & PHARMA OS',
    iconName: 'ShieldAlert',
    previewHeadline: 'First-Expired First-Out (FEFO) & Mandatory Till Drawer Audits',
    previewSubtext: 'Ensure patient safety and branch accountability. Auto-flags medications within 60 days of expiration and isolates cashier floats.',
    features: [
      'Automated FEFO (First-Expired, First-Out) shelf inventory prioritization',
      'Batch number & NAFDAC registration tracking on thermal dispense receipts',
      'Mandatory cashier starting float initialization with physical cash count reconciliation',
      'Controlled prescription drug authorization with supervisor 4-digit PIN override',
    ],
    metrics: [
      { label: 'Expired Stock Waste', value: '-87%', detail: 'Automated 60-day shelf alerts' },
      { label: 'Till Discrepancy', value: '₦0', detail: 'Expected vs counted cash match' },
      { label: 'NAFDAC Compliance', value: '100%', detail: 'Batch traceable receipts' },
    ],
    sampleItems: [
      { name: 'Emzor Paracetamol 500mg Blister (Pack of 10)', sku: 'EMZ-PARA-500', price: 850, stockOrBatch: 'Batch #EM-2940 (Exp: 11/2027)' },
      { name: 'Augmentin 625mg Tablets (GSK)', sku: 'AUG-625-GSK', price: 9200, stockOrBatch: 'Batch #GSK-4011 (Exp: 08/2026)' },
      { name: 'Lonart Forte Artemether/Lumefantrine', sku: 'LON-FORTE-ACT', price: 3400, stockOrBatch: 'Batch #LN-8812 (Exp: 04/2027)' },
    ],
  },
};

export interface RegionalPaymentRail {
  country: string;
  flag: string;
  currency: string;
  gateways: string[];
  settlementTime: string;
  terminalPush: boolean;
  securityStandard: string;
  feeStructure: string;
}

export const REGIONAL_PAYMENT_RAILS: RegionalPaymentRail[] = [
  {
    country: 'Nigeria',
    flag: '🇳🇬',
    currency: 'NGN (₦)',
    gateways: ['Moniepoint / Monnify Collections API', 'OPay Smart POS Push', 'Squad by GTCO Direct Clearing'],
    settlementTime: 'Instant / T+0',
    terminalPush: true,
    securityStandard: 'HMAC-SHA512 Webhook Signatures',
    feeStructure: '0.5% capped at ₦1,000 max',
  },
  {
    country: 'Kenya',
    flag: '🇰🇪',
    currency: 'KES (KSh)',
    gateways: ['Safaricom M-Pesa STK Push', 'M-Pesa Business Till Number', 'M-Pesa Paybill Dynamic Validation'],
    settlementTime: 'Real-Time / Instant',
    terminalPush: true,
    securityStandard: 'Safaricom Daraja OAuth2 + Public Key Cert',
    feeStructure: 'Zero charge on consumer STK receipts',
  },
  {
    country: 'Ghana',
    flag: '🇬🇭',
    currency: 'GHS (GH₵)',
    gateways: ['MTN MoMo Merchant Code', 'Telecel Cash Direct Push', 'GhIPSS Instant Pay Hub'],
    settlementTime: 'T+0 End of Day Batch',
    terminalPush: true,
    securityStandard: 'MTN Open API Subscription Key + HMAC',
    feeStructure: '0.75% aggregator rate',
  },
];

export interface FAQItem {
  id: string;
  question: string;
  shortAnswer: string;
  detailedAnswer: string;
  tag: string;
}

export const LANDING_FAQS: FAQItem[] = [
  {
    id: 'fake-alerts',
    question: 'How does PaySyncOS prevent fake bank alerts and transfer fraud?',
    shortAnswer: 'PaySyncOS locks checkout receipts until an authenticated server-side webhook with HMAC-SHA512 signature is verified directly from NIBSS, Moniepoint, or GTBank.',
    detailedAnswer:
      'Unlike traditional retail counters where cashiers inspect SMS text messages on customers’ phones, PaySyncOS generates a dynamic, single-use NUBAN virtual account for every checkout basket. When the customer transfers funds, the acquiring switch (Moniepoint, OPay, or Squad) fires a real-time HTTPS webhook directly into PaySyncOS with an HMAC-SHA512 cryptographic signature. The system verifies the mathematical hash against your private merchant secret key before releasing the thermal receipt. If an SMS arrives but the webhook does not clear, the till remains securely locked.',
    tag: 'Anti-Fraud & Hardware Security',
  },
  {
    id: 'cashier-rbac',
    question: "Can cashiers see the store's main bank balance or profit margins?",
    shortAnswer: 'No. Strict Role-Based Access Control (RBAC) completely masks store profit margins, cost prices, bank balances, and gateway credentials from cashiers.',
    detailedAnswer:
      'PaySyncOS enforces zero-trust permission boundaries. Cashiers operate inside an isolated checkout till view (/app/pos). In their cart and product catalog, all wholesale cost prices (COGS), gross margins, and net profits are masked with asterisks or hidden entirely. Cashiers only have visibility into their active shift drawer starting float and local sales totals. Consolidated profit & loss statements, multi-branch revenue, and bank payouts are strictly restricted to authenticated Business Owners and Branch Managers.',
    tag: 'RBAC & Operational Security',
  },
  {
    id: 'african-gateways',
    question: 'Which payment gateways and mobile money providers are supported across Africa?',
    shortAnswer: 'PaySyncOS natively integrates with Moniepoint, OPay, and Squad in Nigeria; Safaricom M-Pesa in Kenya; and MTN MoMo and Telecel Cash in Ghana.',
    detailedAnswer:
      'We support direct regional payment rails tailored to African consumer commerce. In Nigeria, we connect with Monnify/Moniepoint Collections & POS push, OPay merchant till push, and Squad GTCO direct clearing. In Kenya, we provide native Safaricom M-Pesa STK Push prompts and C2B Buy Goods Till Number validation. In Ghana, we support MTN MoMo and Telecel Cash collections. Merchants can toggle active regional payment adapters on the fly based on their store country profile.',
    tag: 'Pan-African Payment Rails',
  },
  {
    id: 'offline-mode',
    question: 'Does PaySyncOS work during internet provider (ISP) blackouts?',
    shortAnswer: 'Yes. PaySyncOS is built offline-first using client-side IndexedDB persistence, queuing sales locally and auto-synchronizing when connection restores.',
    detailedAnswer:
      'Retail and hospitality cannot stop because an optic fiber line was severed. When PaySyncOS detects offline network conditions, it seamlessly toggles to Offline Mode. Cashiers can continue barcode scanning, processing cash drawer sales, and printing local queue tokens. Transaction payloads are cryptographically serialized in client IndexedDB storage. The moment 4G or fiber connectivity is restored, the background sync engine replays the offline batch with idempotent deduplication.',
    tag: 'Offline Resilience',
  },
  {
    id: 'hardware-binding',
    question: 'How do physical POS hardware terminals connect to checkout counters?',
    shortAnswer: 'POS hardware is bound to counters via encrypted Cloud ECR push over serial number bindings, eliminating manual cashier typing mistakes.',
    detailedAnswer:
      'Rather than cashiers manually punching numbers into a physical Android POS terminal—which causes 15% to 20% keying errors during rush hours—PaySyncOS uses Cloud ECR (Electronic Cash Register) push. Cashiers simply click "Push to Terminal", and the POS software beams the exact cart total and invoice ID to the registered serial number (e.g., MP-8839201). The terminal screen wakes up instantly asking the customer to insert their chip card or tap via NFC.',
    tag: 'Hardware Cloud ECR',
  },
  {
    id: 'mca-loans',
    question: 'What are the requirements to access PaySync Merchant Cash Advance working capital loans?',
    shortAnswer: 'Access is automated based on verified daily transaction turnover through PaySync payment webhooks—no collateral or physical paperwork required.',
    detailedAnswer:
      'Traditional African commercial banks demand landed property and months of paper statements. PaySync Retail Capital uses algorithmic underwriting built directly on your verified daily POS sales and NIBSS transfer throughput. Stores demonstrating at least 45 consecutive days of active counter volume automatically receive instant credit line approvals of up to ₦15,000,000 ($10,000) for stock restocks, with flexible daily micro-remittances tied to daily sales.',
    tag: 'Embedded Working Capital',
  },
];

export interface SupportCategory {
  title: string;
  description: string;
  iconName: string;
  articlesCount: number;
  featuredArticle: string;
}

export const SUPPORT_CATEGORIES: SupportCategory[] = [
  {
    title: 'Hardware & Barcode Setup',
    description: 'Configure USB laser scanners, Bluetooth thermal receipt printers, and Moniepoint terminal serial bindings.',
    iconName: 'Printer',
    articlesCount: 14,
    featuredArticle: 'Binding Android Smart POS to Counter #01 via Cloud ECR',
  },
  {
    title: 'Webhook & Gateway Troubleshooting',
    description: 'Verify HMAC-SHA512 keys, debug NIBSS latency advisories, and test webhook delivery simulator endpoints.',
    iconName: 'Terminal',
    articlesCount: 22,
    featuredArticle: 'Resolving Monnify & OPay Webhook Signature Mismatch Errors',
  },
  {
    title: 'Staff Shift & Float Management',
    description: 'Enforce starting drawer declarations, supervisor 4-digit PIN overrides, and physical cash discrepancy handovers.',
    iconName: 'Users',
    articlesCount: 18,
    featuredArticle: 'End-of-Shift Reconciliation: Resolving Till Shortages over ₦2,000',
  },
  {
    title: 'Cross-Border Mobile Money',
    description: 'Set up Safaricom M-Pesa STK push for Kenya branches and MTN MoMo merchant codes for Ghana locations.',
    iconName: 'Globe',
    articlesCount: 16,
    featuredArticle: 'Configuring Safaricom Daraja API Consumer Key & Till Passkey',
  },
];

export function generateSoftwareApplicationSchema() {
  return {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'PaySyncOS',
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web, Android, iOS',
    description: 'Pan-African Retail and Hospitality Operating System with instant Moniepoint, OPay, Squad, M-Pesa, and MTN MoMo payment confirmation and zero fake alerts.',
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'USD',
    },
    aggregateRating: {
      '@type': 'AggregateRating',
      ratingValue: '4.95',
      reviewCount: '1240',
    },
  };
}

export function generateFAQPageSchema(faqs: FAQItem[] = LANDING_FAQS) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((faq) => ({
      '@type': 'Question',
      name: faq.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: faq.detailedAnswer,
      },
    })),
  };
}

export type HeroFeatureTab = 'pos' | 'cfo' | 'qsr';

export interface CfoQueryResponse {
  query: string;
  response: string;
  metrics?: { label: string; value: string; color?: string }[];
  audioAlertText: string;
}

export const CFO_SAMPLE_QUERIES: CfoQueryResponse[] = [
  {
    query: 'What was my net profit today after gateway fees?',
    response:
      'Chief, your 3 operating branches generated ₦1,420,800 in gross revenue today. After deducting ₦985,000 COGS, ₦5,350 in Moniepoint/OPay switch fees, and ₦118,000 for generator diesel, your bankable Net Profit is ₦312,450 (22.0% Net Margin).',
    metrics: [
      { label: 'Gross Sales', value: '₦1,420,800', color: 'text-slate-900' },
      { label: 'POS Switch Fees', value: '-₦5,350', color: 'text-rose-600' },
      { label: 'Bankable Net Profit', value: '₦312,450', color: 'text-emerald-600' },
      { label: 'Net Margin', value: '22.0%', color: 'text-emerald-600' },
    ],
    audioAlertText: 'Net profit today is 312,450 Naira across 3 branches.',
  },
  {
    query: 'How much did Ikeja branch make today vs last Friday?',
    response:
      'Ikeja Flagship brought in ₦684,200 today (+14.2% vs last Friday’s ₦599,100). Rush hour peak velocity occurred between 1:30 PM and 3:00 PM with 124 completed tickets.',
    metrics: [
      { label: 'Today (Ikeja)', value: '₦684,200', color: 'text-emerald-600' },
      { label: 'Last Friday', value: '₦599,100', color: 'text-slate-600' },
      { label: 'Growth Delta', value: '+14.2%', color: 'text-emerald-600' },
    ],
    audioAlertText: 'Ikeja generated 684,200 Naira today, up 14.2 percent.',
  },
  {
    query: 'Did we have any cashier till shortages today?',
    response:
      '1 shift discrepancy was flagged: Checkout Counter #02 (Tunde Bakare, Night Shift) had a -₦7,500 deficit. Audit investigation by Store Manager verified an unrecorded generator diesel expense; General Ledger adjusted cleanly.',
    metrics: [
      { label: 'Audited Shifts', value: '5 Shifts', color: 'text-slate-900' },
      { label: 'Clean Shifts', value: '4 Balanced', color: 'text-emerald-600' },
      { label: 'Resolved Shortage', value: '-₦7,500 (Diesel)', color: 'text-amber-600' },
    ],
    audioAlertText: 'One till shortage of 7,500 Naira was resolved by manager as diesel expense.',
  },
  {
    query: 'Which supplier price change affected our gross margin?',
    response:
      'Indomie Super Pack carton wholesale cost rose from ₦12,800 to ₦13,400 from BUA Wholesale. Shelf price auto-adjusted from ₦14,200 to ₦14,800 to protect your 18% gross margin target.',
    metrics: [
      { label: 'Old Cost', value: '₦12,800', color: 'text-slate-600' },
      { label: 'New Cost', value: '₦13,400', color: 'text-rose-600' },
      { label: 'Protected Margin', value: '18.2%', color: 'text-emerald-600' },
    ],
    audioAlertText: 'Indomie wholesale price rose; shelf price protected 18 percent margin.',
  },
];

export function getCfoResponse(queryText: string): CfoQueryResponse {
  const normalized = queryText.toLowerCase();
  if (normalized.includes('ikeja') || normalized.includes('branch') || normalized.includes('friday')) {
    return CFO_SAMPLE_QUERIES[1];
  }
  if (normalized.includes('shortage') || normalized.includes('till') || normalized.includes('cashier')) {
    return CFO_SAMPLE_QUERIES[2];
  }
  if (normalized.includes('supplier') || normalized.includes('price') || normalized.includes('cost')) {
    return CFO_SAMPLE_QUERIES[3];
  }
  return CFO_SAMPLE_QUERIES[0];
}

export interface HeroKdsOrder {
  id: string;
  token: string;
  type: 'DINE-IN' | 'TAKEAWAY';
  destination: string;
  items: string[];
  total: number;
  timerSeconds: number;
  status: 'PREPARING' | 'READY' | 'DISPATCHED';
}

export const HERO_SAMPLE_KDS_ORDERS: HeroKdsOrder[] = [
  {
    id: 'kds-01',
    token: '#TK-108',
    type: 'TAKEAWAY',
    destination: 'Packaging Counter #02',
    items: ['2x Kilimanjaro Jollof Combo', '2x Crispy Drumstick', '1x Chivita 1L'],
    total: 11600,
    timerSeconds: 165,
    status: 'PREPARING',
  },
  {
    id: 'kds-02',
    token: '#DI-042',
    type: 'DINE-IN',
    destination: 'Table #08 (Ground Floor)',
    items: ['1x Fried Rice & Peppered Beef', '1x Maltina Can 33cl'],
    total: 5400,
    timerSeconds: 32,
    status: 'READY',
  },
  {
    id: 'kds-03',
    token: '#TK-109',
    type: 'TAKEAWAY',
    destination: 'Delivery Courier Shelf B',
    items: ['1x Spicy Asun Rice Bowl', '1x Eva Water 75cl'],
    total: 4750,
    timerSeconds: 280,
    status: 'PREPARING',
  },
];
