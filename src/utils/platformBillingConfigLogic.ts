import type { SubscriptionTier } from '../types/paysync';

export type PlatformPlanId = 'starter' | 'growth' | 'enterprise';

export type StablecoinAsset = 'USDT' | 'USDC';

export type StablecoinNetwork =
  | 'TRC-20'
  | 'BEP-20'
  | 'Base'
  | 'Polygon'
  | 'Solana'
  | 'ERC-20';

export type NigeriaLocalRail = 'paystack' | 'monnify' | 'bank_transfer';

export interface PlatformPlanFeatures {
  offlinePosAndShifts: boolean;
  fifoLandedCostAndAudit: boolean;
  b2bInvoicingAndWht: boolean;
  parsingInboxAndAccountantLinks: boolean;
  kitsSerialsAndExpiryGuardrails: boolean;
  tradeCreditKybAndRules: boolean;
  multiBranchSwitching: boolean;
  storefrontEscrowSync: boolean;
  hrPayrollEnabled: boolean;
}

export const PLATFORM_FEATURE_LABELS: Record<keyof PlatformPlanFeatures, string> = {
  offlinePosAndShifts: 'Works 100% Offline POS & Blind Shift Reports',
  fifoLandedCostAndAudit: 'FIFO Landed-Cost Stock & Blind Stocktakes',
  b2bInvoicingAndWht: 'B2B Milestone Invoicing, WHT & Client Statements',
  parsingInboxAndAccountantLinks: 'Receipt Photo Parsing Inbox & Accountant Links',
  kitsSerialsAndExpiryGuardrails: 'Product Kits & Bundles, Serials & Expiry Guardrails',
  tradeCreditKybAndRules: 'Trade Credit KYB & Staff Roles & 4-Digit Manager PIN',
  multiBranchSwitching: 'Multi-Branch Switching & Consolidated P&L',
  storefrontEscrowSync: '1-Click Mbite Storefront & AI Escrow Sync',
  hrPayrollEnabled: 'HR & Payroll (Salaries, Allowances, Advances & Payslips)',
};

export interface PlatformPlanConfig {
  id: PlatformPlanId;
  tierKey: SubscriptionTier;
  name: string;
  audience: string;
  description: string;
  isRecommended: boolean;
  monthlyPriceNgn: number;
  annualPriceNgn: number;
  monthlyPriceUsd: number;
  annualPriceUsd: number;
  maxBranches: number;
  unlimitedBranches: boolean;
  maxCashiers: number;
  unlimitedCashiers: boolean;
  maxSkus: number;
  unlimitedSkus: boolean;
  features: PlatformPlanFeatures;
  updatedAtIso: string;
}

export interface TrialPolicyConfig {
  trialDays: number;
  gracePeriodDays: number;
  requireCardUpfront: boolean;
  defaultTrialBranches: number;
  defaultTrialCashiers: number;
  defaultTrialSkus: number;
}

export interface StablecoinWalletConfig {
  id: string;
  asset: StablecoinAsset;
  network: StablecoinNetwork;
  walletAddress: string;
  memoOrTag?: string;
  active: boolean;
  lastUpdatedAt: string;
  updatedBy: string;
}

export interface ReceivingPaymentConfig {
  nigeriaLocal: {
    activeRail: NigeriaLocalRail;
    bankName: string;
    accountNumber: string;
    accountName: string;
    paystackPublicKeyPreview: string;
    autoVerifyWebhooks: boolean;
  };
  international: {
    usdCardEnabled: boolean;
    stablecoinWallets: StablecoinWalletConfig[];
  };
}

export interface PlatformAnnouncementConfig {
  enabled: boolean;
  title: string;
  message: string;
  tone: 'info' | 'success' | 'alert';
  updatedAt: string;
  updatedBy: string;
}

export interface PlatformBillingConfig {
  nigeriaLocalCurrency: 'NGN';
  internationalCurrency: 'USD';
  acceptStablecoinsInternationally: boolean;
  trialPolicy: TrialPolicyConfig;
  plans: PlatformPlanConfig[];
  receivingPaymentConfig: ReceivingPaymentConfig;
  announcement: PlatformAnnouncementConfig;
  lastPublishedAt: string;
  lastPublishedBy: string;
}

export type SubscriptionPaymentRail =
  | 'ngn_bank_transfer'
  | 'ngn_paystack'
  | 'usd_card'
  | 'usdt_crypto'
  | 'usdc_crypto';

export interface SubscriptionPaymentSubmission {
  id: string;
  businessId: string;
  businessName: string;
  countryCode: string;
  planId: PlatformPlanId;
  planName: string;
  billingCycle: 'monthly' | 'annual';
  currency: 'NGN' | 'USD';
  amount: number;
  paymentRail: SubscriptionPaymentRail;
  stablecoinAsset?: StablecoinAsset;
  network?: StablecoinNetwork;
  walletAddressUsed?: string;
  txHashOrRef: string;
  senderNameOrEmail: string;
  submittedAt: string;
  status: 'pending' | 'verified' | 'rejected';
  rejectionReason?: string;
  reviewedBy?: string;
  reviewedAt?: string;
}

export type AdminAuditActionType =
  | 'PRICING_PUBLISHED'
  | 'WALLET_UPDATED'
  | 'RAILS_UPDATED'
  | 'SUBSCRIPTION_VERIFIED'
  | 'SUBSCRIPTION_REJECTED'
  | 'TENANT_TRIAL_EXTENDED'
  | 'TENANT_PLAN_UPDATED'
  | 'TENANT_SUSPENDED'
  | 'TENANT_RESTORED'
  | 'ANNOUNCEMENT_UPDATED'
  | 'SUPPORT_CONFIG_UPDATED'
  | 'SUPPORT_TICKET_UPDATED';

export interface AdminAuditLogEntry {
  id: string;
  timestamp: string;
  adminUser: string;
  actionType: AdminAuditActionType;
  summary: string;
  beforeSummary?: string;
  afterSummary?: string;
}

export const PLATFORM_BILLING_CONFIG_STORAGE_KEY = 'mbiteos_platform_billing_config_v1';
export const PLATFORM_PAYMENT_QUEUE_STORAGE_KEY = 'mbiteos_platform_payment_queue_v1';
export const PLATFORM_ADMIN_AUDIT_STORAGE_KEY = 'mbiteos_platform_admin_audit_v1';

export function calculateAnnualWith20PercentDiscount(monthlyPrice: number): number {
  const safeMonthly = Math.max(0, Number(monthlyPrice) || 0);
  return Math.round(safeMonthly * 12 * 0.8);
}

export function getAnnualMonthlyEquivalent(annualPrice: number): number {
  const safeAnnual = Math.max(0, Number(annualPrice) || 0);
  return Math.round(safeAnnual / 12);
}

export const DEFAULT_PLATFORM_BILLING_CONFIG: PlatformBillingConfig = {
  nigeriaLocalCurrency: 'NGN',
  internationalCurrency: 'USD',
  acceptStablecoinsInternationally: true,
  trialPolicy: {
    trialDays: 14,
    gracePeriodDays: 5,
    requireCardUpfront: false,
    defaultTrialBranches: 1,
    defaultTrialCashiers: 3,
    defaultTrialSkus: 250,
  },
  plans: [
    {
      id: 'starter',
      tierKey: 'Starter',
      name: 'Invoicing & Trade Starter',
      audience: 'For solo solar engineers, contractors & B2B sellers',
      description:
        'Clean B2B milestone invoicing, customer statements, WHT tracking, and audit-ready bookkeeping for single-location operators.',
      isRecommended: false,
      monthlyPriceNgn: 15000,
      annualPriceNgn: 144000,
      monthlyPriceUsd: 19,
      annualPriceUsd: 182,
      maxBranches: 1,
      unlimitedBranches: false,
      maxCashiers: 2,
      unlimitedCashiers: false,
      maxSkus: 500,
      unlimitedSkus: false,
      features: {
        offlinePosAndShifts: true,
        fifoLandedCostAndAudit: false,
        b2bInvoicingAndWht: true,
        parsingInboxAndAccountantLinks: true,
        kitsSerialsAndExpiryGuardrails: false,
        tradeCreditKybAndRules: false,
        multiBranchSwitching: false,
        storefrontEscrowSync: false,
        hrPayrollEnabled: false,
      },
      updatedAtIso: '2026-12-01T00:00:00.000Z',
    },
    {
      id: 'growth',
      tierKey: 'Growth',
      name: 'Growth TradeOS',
      audience: 'For active retail, liquor, solar & wholesale shops',
      description:
        'Full TradeOS combining offline Counter POS, shift-bound bank & POS reconciliation, FIFO stock, product kits, and B2B invoicing.',
      isRecommended: true,
      monthlyPriceNgn: 38000,
      annualPriceNgn: 364800,
      monthlyPriceUsd: 49,
      annualPriceUsd: 470,
      maxBranches: 3,
      unlimitedBranches: false,
      maxCashiers: 12,
      unlimitedCashiers: false,
      maxSkus: 10000,
      unlimitedSkus: false,
      features: {
        offlinePosAndShifts: true,
        fifoLandedCostAndAudit: true,
        b2bInvoicingAndWht: true,
        parsingInboxAndAccountantLinks: true,
        kitsSerialsAndExpiryGuardrails: true,
        tradeCreditKybAndRules: true,
        multiBranchSwitching: true,
        storefrontEscrowSync: true,
        hrPayrollEnabled: true,
      },
      updatedAtIso: '2026-12-01T00:00:00.000Z',
    },
    {
      id: 'enterprise',
      tierKey: 'Enterprise',
      name: 'Multi-Branch Enterprise',
      audience: 'For wholesale distributors & multi-city chains',
      description:
        'Unlimited branches, cashiers, and catalog scale with custom business policies, trade credit KYB, and priority onboarding.',
      isRecommended: false,
      monthlyPriceNgn: 95000,
      annualPriceNgn: 912000,
      monthlyPriceUsd: 129,
      annualPriceUsd: 1238,
      maxBranches: 100,
      unlimitedBranches: true,
      maxCashiers: 100,
      unlimitedCashiers: true,
      maxSkus: 100000,
      unlimitedSkus: true,
      features: {
        offlinePosAndShifts: true,
        fifoLandedCostAndAudit: true,
        b2bInvoicingAndWht: true,
        parsingInboxAndAccountantLinks: true,
        kitsSerialsAndExpiryGuardrails: true,
        tradeCreditKybAndRules: true,
        multiBranchSwitching: true,
        storefrontEscrowSync: true,
        hrPayrollEnabled: true,
      },
      updatedAtIso: '2026-12-01T00:00:00.000Z',
    },
  ],
  receivingPaymentConfig: {
    nigeriaLocal: {
      activeRail: 'paystack',
      bankName: 'Moniepoint Microfinance Bank',
      accountNumber: '8093829104',
      accountName: 'MbiteOS Technologies Ltd',
      paystackPublicKeyPreview: 'pk_live_••••••••••••9a4c',
      autoVerifyWebhooks: true,
    },
    international: {
      usdCardEnabled: true,
      stablecoinWallets: [
        {
          id: 'wal-usdt-trc20',
          asset: 'USDT',
          network: 'TRC-20',
          walletAddress: 'TQn9Y2khEsLJW1ChVWFMSMeRDow5KcbLSE',
          active: true,
          lastUpdatedAt: '2026-12-01T09:00:00.000Z',
          updatedBy: 'Platform Owner',
        },
        {
          id: 'wal-usdc-base',
          asset: 'USDC',
          network: 'Base',
          walletAddress: '0x71C7656EC7ab88b098defB751B7401B5f6d8976F',
          active: true,
          lastUpdatedAt: '2026-12-01T09:00:00.000Z',
          updatedBy: 'Platform Owner',
        },
        {
          id: 'wal-usdt-bep20',
          asset: 'USDT',
          network: 'BEP-20',
          walletAddress: '0x3fC91A3afd70395Cd496C647d5a6CC9D4B2b7FAD',
          active: false,
          lastUpdatedAt: '2026-12-01T09:00:00.000Z',
          updatedBy: 'Platform Owner',
        },
      ],
    },
  },
  announcement: {
    enabled: false,
    title: 'MbiteOS v1.0 Release',
    message:
      'B2B Milestone Invoicing, WHT tracking, and shift-bound bank reconciliation are now live across all workspaces.',
    tone: 'info',
    updatedAt: '2026-12-01T09:00:00.000Z',
    updatedBy: 'Platform Owner',
  },
  lastPublishedAt: '2026-12-01T09:00:00.000Z',
  lastPublishedBy: 'Platform Owner',
};

export const INITIAL_SUBSCRIPTION_PAYMENT_QUEUE: SubscriptionPaymentSubmission[] = [
  {
    id: 'subpay-1001',
    businessId: 'biz-sungrid',
    businessName: 'SunGrid Solar & Energy Ltd',
    countryCode: 'NG',
    planId: 'growth',
    planName: 'Growth TradeOS',
    billingCycle: 'monthly',
    currency: 'NGN',
    amount: 38000,
    paymentRail: 'ngn_bank_transfer',
    txHashOrRef: 'NIP-20261203-8841209',
    senderNameOrEmail: 'accounts@sungrid.ng',
    submittedAt: '2026-12-03T18:15:00.000Z',
    status: 'pending',
  },
  {
    id: 'subpay-1002',
    businessId: 'biz-kigali-solar',
    businessName: 'EastVolt Solar Distributors',
    countryCode: 'KE',
    planId: 'growth',
    planName: 'Growth TradeOS',
    billingCycle: 'annual',
    currency: 'USD',
    amount: 470,
    paymentRail: 'usdt_crypto',
    stablecoinAsset: 'USDT',
    network: 'TRC-20',
    walletAddressUsed: 'TQn9Y2khEsLJW1ChVWFMSMeRDow5KcbLSE',
    txHashOrRef: '7b92c4e8a1d35f092c144e67b89012f3a45c67d890e1f234567890abcdef1234',
    senderNameOrEmail: 'finance@eastvolt.co.ke',
    submittedAt: '2026-12-03T16:40:00.000Z',
    status: 'pending',
  },
  {
    id: 'subpay-1003',
    businessId: 'biz-dubai-hardware',
    businessName: 'Al-Noor Building & Timber LLC',
    countryCode: 'AE',
    planId: 'enterprise',
    planName: 'Multi-Branch Enterprise',
    billingCycle: 'monthly',
    currency: 'USD',
    amount: 129,
    paymentRail: 'usdc_crypto',
    stablecoinAsset: 'USDC',
    network: 'Base',
    walletAddressUsed: '0x71C7656EC7ab88b098defB751B7401B5f6d8976F',
    txHashOrRef: '0x9a8f12c4e5b67d890123456789abcdef0123456789abcdef0123456789ab4421',
    senderNameOrEmail: 'billing@alnoorhardware.ae',
    submittedAt: '2026-12-02T11:20:00.000Z',
    status: 'verified',
    reviewedBy: 'Platform Owner',
    reviewedAt: '2026-12-02T11:45:00.000Z',
  },
];

export const INITIAL_ADMIN_AUDIT_LOG: AdminAuditLogEntry[] = [
  {
    id: 'aud-1001',
    timestamp: '2026-12-01T09:00:00.000Z',
    adminUser: 'Platform Owner',
    actionType: 'PRICING_PUBLISHED',
    summary: 'Published v1.0 dual-currency pricing (NGN + USD / USDT / USDC) to live storefront & billing.',
    beforeSummary: 'Starter ₦6,500 · Growth ₦15,000 · Enterprise ₦45,000',
    afterSummary: 'Starter ₦15,000 / $19 · Growth ₦38,000 / $49 · Enterprise ₦95,000 / $129',
  },
  {
    id: 'aud-1002',
    timestamp: '2026-12-02T11:45:00.000Z',
    adminUser: 'Platform Owner',
    actionType: 'SUBSCRIPTION_VERIFIED',
    summary: 'Verified USDC (Base) payment of $129 for Al-Noor Building & Timber LLC (Multi-Branch Enterprise).',
    beforeSummary: 'Status: pending',
    afterSummary: 'Status: verified · Plan active',
  },
];

export function resolveMerchantBillingRegion(countryCode?: string): 'nigeria' | 'international' {
  return (countryCode || '').trim().toUpperCase() === 'NG' ? 'nigeria' : 'international';
}

export function validateStablecoinWalletAddress(
  network: StablecoinNetwork,
  address: string
): { valid: boolean; error?: string } {
  const clean = (address || '').trim();
  if (!clean) {
    return { valid: false, error: 'Wallet address is required.' };
  }
  if (/\s/.test(clean)) {
    return {
      valid: false,
      error: 'Enter a single public receiving address only — never enter seed phrases or spaces.',
    };
  }

  if (network === 'TRC-20') {
    if (!/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(clean)) {
      return {
        valid: false,
        error: 'TRC-20 addresses must start with "T" and be exactly 34 Base58 characters.',
      };
    }
    return { valid: true };
  }

  if (network === 'Solana') {
    if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(clean)) {
      return {
        valid: false,
        error: 'Solana addresses must be 32–44 valid Base58 characters.',
      };
    }
    return { valid: true };
  }

  // EVM networks: BEP-20, Base, Polygon, ERC-20
  if (!/^0x[a-fA-F0-9]{40}$/.test(clean)) {
    return {
      valid: false,
      error: `${network} addresses must start with "0x" followed by 40 hexadecimal characters.`,
    };
  }
  return { valid: true };
}

export function maskWalletAddress(address: string): string {
  const clean = (address || '').trim();
  if (clean.length <= 14) return clean;
  return `${clean.slice(0, 7)}···${clean.slice(-5)}`;
}

export function getBlockExplorerTxUrl(network: StablecoinNetwork | undefined, txHash: string): string {
  const clean = encodeURIComponent((txHash || '').trim());
  switch (network) {
    case 'TRC-20':
      return `https://tronscan.org/#/transaction/${clean}`;
    case 'BEP-20':
      return `https://bscscan.com/tx/${clean}`;
    case 'Base':
      return `https://basescan.org/tx/${clean}`;
    case 'Polygon':
      return `https://polygonscan.com/tx/${clean}`;
    case 'Solana':
      return `https://solscan.io/tx/${clean}`;
    case 'ERC-20':
    default:
      return `https://etherscan.io/tx/${clean}`;
  }
}

export function buildPlatformPlanFeatureBullets(plan: PlatformPlanConfig): string[] {
  const branchText = plan.unlimitedBranches
    ? 'Unlimited branches & warehouses'
    : plan.maxBranches === 1
    ? '1 branch included'
    : `Up to ${plan.maxBranches} branches included`;

  const cashierText = plan.unlimitedCashiers
    ? 'Unlimited staff & cashier logins'
    : `Up to ${plan.maxCashiers} staff & cashier logins`;

  const skuText = plan.unlimitedSkus
    ? 'Unlimited catalog SKUs'
    : `Up to ${plan.maxSkus.toLocaleString('en-US')} catalog SKUs`;

  const bullets: string[] = [`${branchText} · ${cashierText}`, skuText];

  const orderedKeys: Array<keyof PlatformPlanFeatures> = [
    'b2bInvoicingAndWht',
    'offlinePosAndShifts',
    'fifoLandedCostAndAudit',
    'kitsSerialsAndExpiryGuardrails',
    'parsingInboxAndAccountantLinks',
    'tradeCreditKybAndRules',
    'multiBranchSwitching',
    'storefrontEscrowSync',
    'hrPayrollEnabled',
  ];

  for (const key of orderedKeys) {
    if (plan.features[key]) {
      bullets.push(PLATFORM_FEATURE_LABELS[key]);
    }
  }

  return bullets;
}

export function isHrPayrollEnabledForTier(
  config: PlatformBillingConfig | null | undefined,
  tier: SubscriptionTier | string | undefined
): boolean {
  const matchedPlan = config?.plans?.find((p) => p.tierKey === tier);
  if (matchedPlan && typeof matchedPlan.features?.hrPayrollEnabled === 'boolean') {
    return matchedPlan.features.hrPayrollEnabled;
  }
  return tier === 'Growth' || tier === 'Enterprise';
}

export function computePricingPublishDiff(
  previous: PlatformBillingConfig,
  next: PlatformBillingConfig
): string[] {
  const diffs: string[] = [];

  if (previous.trialPolicy.trialDays !== next.trialPolicy.trialDays) {
    diffs.push(
      `Free trial length: ${previous.trialPolicy.trialDays} days → ${next.trialPolicy.trialDays} days`
    );
  }
  if (previous.trialPolicy.gracePeriodDays !== next.trialPolicy.gracePeriodDays) {
    diffs.push(
      `Overdue grace period: ${previous.trialPolicy.gracePeriodDays} days → ${next.trialPolicy.gracePeriodDays} days`
    );
  }
  if (previous.acceptStablecoinsInternationally !== next.acceptStablecoinsInternationally) {
    diffs.push(
      `International stablecoins (USDT/USDC): ${
        previous.acceptStablecoinsInternationally ? 'Enabled' : 'Disabled'
      } → ${next.acceptStablecoinsInternationally ? 'Enabled' : 'Disabled'}`
    );
  }

  for (const nextPlan of next.plans) {
    const prevPlan = previous.plans.find((p) => p.id === nextPlan.id);
    if (!prevPlan) continue;

    if (prevPlan.name !== nextPlan.name) {
      diffs.push(`${nextPlan.id.toUpperCase()} name: "${prevPlan.name}" → "${nextPlan.name}"`);
    }
    if (prevPlan.monthlyPriceNgn !== nextPlan.monthlyPriceNgn) {
      diffs.push(
        `${nextPlan.name} NGN Monthly: ₦${prevPlan.monthlyPriceNgn.toLocaleString('en-US')} → ₦${nextPlan.monthlyPriceNgn.toLocaleString('en-US')}`
      );
    }
    if (prevPlan.annualPriceNgn !== nextPlan.annualPriceNgn) {
      diffs.push(
        `${nextPlan.name} NGN Annual: ₦${prevPlan.annualPriceNgn.toLocaleString('en-US')} → ₦${nextPlan.annualPriceNgn.toLocaleString('en-US')}`
      );
    }
    if (prevPlan.monthlyPriceUsd !== nextPlan.monthlyPriceUsd) {
      diffs.push(
        `${nextPlan.name} USD Monthly: $${prevPlan.monthlyPriceUsd.toLocaleString('en-US')} → $${nextPlan.monthlyPriceUsd.toLocaleString('en-US')}`
      );
    }
    if (prevPlan.annualPriceUsd !== nextPlan.annualPriceUsd) {
      diffs.push(
        `${nextPlan.name} USD Annual: $${prevPlan.annualPriceUsd.toLocaleString('en-US')} → $${nextPlan.annualPriceUsd.toLocaleString('en-US')}`
      );
    }

    const prevBranches = prevPlan.unlimitedBranches ? 'Unlimited' : String(prevPlan.maxBranches);
    const nextBranches = nextPlan.unlimitedBranches ? 'Unlimited' : String(nextPlan.maxBranches);
    if (prevBranches !== nextBranches) {
      diffs.push(`${nextPlan.name} Max Branches: ${prevBranches} → ${nextBranches}`);
    }

    const prevCashiers = prevPlan.unlimitedCashiers ? 'Unlimited' : String(prevPlan.maxCashiers);
    const nextCashiers = nextPlan.unlimitedCashiers ? 'Unlimited' : String(nextPlan.maxCashiers);
    if (prevCashiers !== nextCashiers) {
      diffs.push(`${nextPlan.name} Max Cashiers: ${prevCashiers} → ${nextCashiers}`);
    }

    const prevSkus = prevPlan.unlimitedSkus ? 'Unlimited' : prevPlan.maxSkus.toLocaleString('en-US');
    const nextSkus = nextPlan.unlimitedSkus ? 'Unlimited' : nextPlan.maxSkus.toLocaleString('en-US');
    if (prevSkus !== nextSkus) {
      diffs.push(`${nextPlan.name} Max SKUs: ${prevSkus} → ${nextSkus}`);
    }

    if (prevPlan.isRecommended !== nextPlan.isRecommended) {
      diffs.push(
        `${nextPlan.name} Recommended badge: ${prevPlan.isRecommended ? 'On' : 'Off'} → ${
          nextPlan.isRecommended ? 'On' : 'Off'
        }`
      );
    }

    const featureChanged = (Object.keys(nextPlan.features) as Array<keyof PlatformPlanFeatures>).some(
      (k) => prevPlan.features[k] !== nextPlan.features[k]
    );
    if (featureChanged) {
      diffs.push(`${nextPlan.name}: updated included feature guardrails`);
    }
  }

  return diffs;
}
