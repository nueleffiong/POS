export interface FAQItem {
  question: string;
  answer: string;
  category: string;
}

export const PAYSYNCOS_SEO_METADATA = {
  title: 'PaySyncOS | The Multi-Vertical Retail & Hospitality POS OS',
  description:
    'Protect your store from stock shrinkage and transfer fraud. PaySyncOS powers supermarkets, pharmacies, boutiques, and QSRs with shift bank tracking, offline PWA POS, and offline expiry guardrails.',
  keywords:
    'retail operating system Nigeria, offline POS for supermarkets, pharmacy inventory software with expiry alerts, boutique POS software, multi-branch inventory management software, ESC/POS thermal printer receipt POS',
};

export const PAYSYNCOS_FAQ_ITEMS: FAQItem[] = [
  {
    question: 'What is PaySyncOS and who is it built for?',
    answer:
      'PaySyncOS is a multi-vertical retail and hospitality operating system designed for business owners across Sub-Saharan Africa, supporting supermarkets, boutiques, pharmacies, phone and gadget stores, homeware shops, and quick-service restaurants (QSRs).',
    category: 'Platform & Verticals',
  },
  {
    question: 'Do I need to replace my existing POS terminals to use PaySyncOS?',
    answer:
      'No. PaySyncOS works alongside your existing physical POS terminals and bank accounts. Managers assign specific bank accounts and terminal labels to cashier shifts, making end-of-day bank transfer reconciliation fast and error-free.',
    category: 'Hardware & BYOT',
  },
  {
    question: 'Does PaySyncOS work offline during internet outages?',
    answer:
      'Yes. PaySyncOS is built as an Offline-First Progressive Web App (PWA) backed by a local IndexedDB vault. If internet or power fails, cashiers can continue scanning barcodes, enforcing expiry/IMEI guardrails, and printing receipts, with auto-syncing when online.',
    category: 'Offline Resilience',
  },
  {
    question: 'How does PaySyncOS prevent employee stock theft and transfer fraud?',
    answer:
      "PaySyncOS uses Shift-Bound Bank Vaults, mandatory opening drawer floats, and an AI Autopilot Sentinel that continuously monitors inventory wastage rates, unusual void logs, and shift shortfalls, pushing instant alerts to the owner's dashboard.",
    category: 'Security & Anti-Fraud',
  },
  {
    question: 'Can I manage multiple branches from one account?',
    answer:
      'Yes. Business owners can add, update, or deactivate multiple branches, assign specific managers in charge of each location, and view isolated branch inventory and SKU performance separately or in a consolidated view.',
    category: 'Multi-Branch Control',
  },
  {
    question: 'How do I migrate my existing products and inventory into PaySyncOS?',
    answer:
      'PaySyncOS features a 1-click Bulk CSV/Excel Import Tool with downloadable industry templates for supermarkets, pharmacies, boutiques, and gadget stores to instantly populate branch catalogs.',
    category: 'Onboarding & CSV',
  },
  {
    question: 'What hardware (scanners and receipt printers) does PaySyncOS support?',
    answer:
      'PaySyncOS supports all standard 1D/2D barcode scanners (USB, wireless dongle, and camera) and 58mm/80mm ESC/POS thermal receipt printers via WebUSB, WebBluetooth, Serial, or OS print drivers.',
    category: 'Peripherals & Printing',
  },
];

export function buildSoftwareApplicationJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'PaySyncOS',
    operatingSystem: 'Web, Android, iOS, Windows, macOS',
    applicationCategory: 'BusinessApplication',
    offers: {
      '@type': 'AggregateOffer',
      priceCurrency: 'NGN',
      lowPrice: '6500',
      highPrice: '25000',
      offerCount: '3',
    },
    description:
      'Multi-vertical retail and hospitality operating system featuring offline POS, shift bank tracking, inventory recipe depletion, and expiry/IMEI guardrails.',
    publisher: {
      '@type': 'Organization',
      name: 'PaySyncOS',
    },
  };
}

export function buildFaqPageJsonLd(items: FAQItem[] = PAYSYNCOS_FAQ_ITEMS) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.answer,
      },
    })),
  };
}
