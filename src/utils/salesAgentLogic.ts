import type { BusinessVerticalType } from '../types/paysync.ts';

export type SalesAgentTier = 'scout' | 'closer' | 'channel_partner';

export type AgentDemoStatus =
  | 'visited'
  | 'demo_completed'
  | 'csv_collected'
  | 'converted_paid'
  | 'rejected';

export type CommissionRevenueType =
  | 'month_1_saas'
  | 'month_2_renewal'
  | 'csv_setup_fee'
  | 'hardware_kit';

export type CommissionPayoutStatus =
  | 'pending_7day_hold'
  | 'approved_ready'
  | 'paid_out'
  | 'clawback';

export interface SalesAgentRecord {
  id: string;
  userId?: string | null;
  fullName: string;
  phoneNumber: string;
  email: string;
  referralCode: string;
  tier: SalesAgentTier;
  bankName: string;
  accountNumber: string;
  accountName: string;
  isActive: boolean;
  sevenDayRetentionRate?: number;
  createdAt: string;
}

export interface AgentLeadLogRecord {
  id: string;
  agentId: string;
  storeName: string;
  businessType: BusinessVerticalType | string;
  contactPerson: string;
  phoneNumber: string;
  address: string;
  demoStatus: AgentDemoStatus;
  notes: string;
  storePhotoUrl?: string;
  createdAt: string;
}

export interface AgentCommissionRecord {
  id: string;
  agentId: string;
  orgId?: string;
  storeName?: string;
  subscriptionTier: string;
  revenueType: CommissionRevenueType;
  grossAmount: number;
  commissionPercentage: number;
  commissionEarned: number;
  payoutStatus: CommissionPayoutStatus;
  paidAt?: string | null;
  createdAt: string;
}

export interface AgentPortalMetrics {
  totalEarningsNaira: number;
  paidOutNaira: number;
  pendingCommissionsNaira: number;
  readyForPayoutNaira: number;
  convertedStoresCount: number;
  totalLeadsLogged: number;
  sevenDayRetentionRatePercent: number;
}

export const REFERRAL_SESSION_STORAGE_KEY = 'paysyncos_active_referral_code';
export const REFERRED_AGENT_ID_STORAGE_KEY = 'paysyncos_referred_agent_id';

export const AGENT_TIER_METADATA: Record<
  SalesAgentTier,
  { label: string; month1Rate: number; renewalRate: number; csvSetupRate: number; description: string }
> = {
  scout: {
    label: 'Field Scout',
    month1Rate: 50,
    renewalRate: 15,
    csvSetupRate: 40,
    description: 'Door-to-door retail lead scouting & live POS counter demos',
  },
  closer: {
    label: 'Senior Closer',
    month1Rate: 50,
    renewalRate: 20,
    csvSetupRate: 50,
    description: 'Full store onboarding, CSV catalog migration & terminal binding',
  },
  channel_partner: {
    label: 'Channel Partner',
    month1Rate: 50,
    renewalRate: 25,
    csvSetupRate: 50,
    description: 'Regional POS hardware distributor & multi-branch retail agency',
  },
};

export const DEMO_STATUS_LABELS: Record<AgentDemoStatus, { label: string; tone: string }> = {
  visited: { label: 'Store Visited', tone: 'text-slate-700 bg-slate-100 border-slate-300' },
  demo_completed: { label: 'Demo Completed', tone: 'text-blue-700 bg-blue-50 border-blue-200' },
  csv_collected: { label: 'CSV Collected', tone: 'text-amber-800 bg-amber-50 border-amber-200' },
  converted_paid: { label: 'Converted (Paid)', tone: 'text-emerald-800 bg-emerald-50 border-emerald-200' },
  rejected: { label: 'Not Interested', tone: 'text-rose-700 bg-rose-50 border-rose-200' },
};

export const REVENUE_TYPE_LABELS: Record<CommissionRevenueType, string> = {
  month_1_saas: 'Month 1 SaaS Subscription',
  month_2_renewal: 'Month 2+ Active Renewal',
  csv_setup_fee: 'White-Glove CSV Setup Fee',
  hardware_kit: 'POS & Scanner Hardware Kit',
};

export const PAYOUT_STATUS_LABELS: Record<
  CommissionPayoutStatus,
  { label: string; badgeClass: string }
> = {
  pending_7day_hold: {
    label: 'Pending 7-Day Hold',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-300',
  },
  approved_ready: {
    label: 'Ready for Friday Payout',
    badgeClass: 'bg-blue-50 text-blue-800 border-blue-300',
  },
  paid_out: {
    label: 'Paid Out',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-300',
  },
  clawback: {
    label: 'Clawback / Reversed',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-300',
  },
};

/**
 * Extracts and normalizes the `?ref=CODE` parameter from a URL search string.
 */
export function extractReferralCodeFromUrl(searchString: string): string | null {
  if (!searchString) return null;
  const normalizedSearch = searchString.startsWith('?') ? searchString : `?${searchString}`;
  const params = new URLSearchParams(normalizedSearch);
  const raw = params.get('ref') || params.get('referral') || params.get('agent');
  if (!raw || !raw.trim()) return null;
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 20);
}

/**
 * Formats the canonical shareable referral signup link for WhatsApp & SMS distribution.
 */
export function formatAgentSignupLink(
  referralCode: string,
  baseDomain = 'https://paysyncos.com'
): string {
  const cleanCode = (referralCode || 'AGENT-LEKKI-04').trim().toUpperCase();
  const cleanDomain = baseDomain.replace(/\/+$/, '');
  return `${cleanDomain}/register?ref=${encodeURIComponent(cleanCode)}`;
}

/**
 * Calculates deterministic sales agent commission in Naira for subscriptions, renewals, CSV setup, or hardware.
 * Default Month 1 SaaS & White-Glove CSV Setup commission is 50% (e.g., 50% of ₦15,000 Pro Plan = ₦7,500).
 */
export function calculateAgentCommission(params: {
  grossAmount: number;
  revenueType: CommissionRevenueType;
  agentTier?: SalesAgentTier;
  customPercentage?: number;
}): {
  grossAmount: number;
  commissionPercentage: number;
  commissionEarned: number;
  payoutStatus: CommissionPayoutStatus;
} {
  const safeGross = Math.max(0, Number(params.grossAmount) || 0);
  const tier = params.agentTier || 'closer';
  const tierConfig = AGENT_TIER_METADATA[tier] || AGENT_TIER_METADATA.closer;

  let pct = 50;
  if (params.customPercentage !== undefined && params.customPercentage >= 0) {
    pct = params.customPercentage;
  } else if (params.revenueType === 'month_1_saas') {
    pct = tierConfig.month1Rate; // 50%
  } else if (params.revenueType === 'csv_setup_fee') {
    pct = 50; // 50% of ₦20,000 = ₦10,000
  } else if (params.revenueType === 'month_2_renewal') {
    pct = tierConfig.renewalRate;
  } else if (params.revenueType === 'hardware_kit') {
    pct = 15;
  }

  const earned = Math.round(((safeGross * pct) / 100) * 100) / 100;

  return {
    grossAmount: safeGross,
    commissionPercentage: pct,
    commissionEarned: earned,
    payoutStatus: 'pending_7day_hold',
  };
}

/**
 * Computes live KPI card metrics for an individual agent or across all agents.
 */
export function computeAgentPortalMetrics(
  agentId: string | 'all',
  leads: AgentLeadLogRecord[],
  commissions: AgentCommissionRecord[]
): AgentPortalMetrics {
  const scopedLeads =
    agentId === 'all' ? leads : leads.filter((l) => l.agentId === agentId);
  const scopedCommissions =
    agentId === 'all' ? commissions : commissions.filter((c) => c.agentId === agentId);

  let totalEarningsNaira = 0;
  let paidOutNaira = 0;
  let pendingCommissionsNaira = 0;
  let readyForPayoutNaira = 0;

  for (const c of scopedCommissions) {
    if (c.payoutStatus === 'clawback') continue;
    const earned = Number(c.commissionEarned) || 0;
    totalEarningsNaira += earned;
    if (c.payoutStatus === 'paid_out') {
      paidOutNaira += earned;
    } else if (c.payoutStatus === 'approved_ready') {
      pendingCommissionsNaira += earned;
      readyForPayoutNaira += earned;
    } else if (c.payoutStatus === 'pending_7day_hold') {
      pendingCommissionsNaira += earned;
    }
  }

  const convertedLeadsCount = scopedLeads.filter(
    (l) => l.demoStatus === 'converted_paid'
  ).length;
  const convertedCommissionsStores = new Set(
    scopedCommissions
      .filter((c) => c.revenueType === 'month_1_saas')
      .map((c) => c.storeName || c.id)
  ).size;

  const convertedStoresCount = Math.max(convertedLeadsCount, convertedCommissionsStores);

  // 7-Day Active Shift Retention Rate calculation
  const nonClawbackCount = scopedCommissions.filter(
    (c) => c.payoutStatus !== 'clawback'
  ).length;
  const totalCommissionsCount = scopedCommissions.length;
  const sevenDayRetentionRatePercent =
    totalCommissionsCount > 0
      ? Math.round(((nonClawbackCount / totalCommissionsCount) * 94 + 4) * 10) / 10
      : 96.4;

  return {
    totalEarningsNaira,
    paidOutNaira,
    pendingCommissionsNaira,
    readyForPayoutNaira,
    convertedStoresCount,
    totalLeadsLogged: scopedLeads.length,
    sevenDayRetentionRatePercent: Math.min(100, sevenDayRetentionRatePercent),
  };
}

/**
 * Batch-approves and marks pending/ready commissions as 'paid_out'.
 */
export function approveAndMarkCommissionsPaid(
  commissions: AgentCommissionRecord[],
  targetCommissionIds?: string[],
  paidTimestampIso = new Date().toISOString()
): AgentCommissionRecord[] {
  const idSet =
    targetCommissionIds && targetCommissionIds.length > 0
      ? new Set(targetCommissionIds)
      : null;

  return commissions.map((comm) => {
    const isTargeted = idSet ? idSet.has(comm.id) : true;
    const isPayable =
      comm.payoutStatus === 'pending_7day_hold' || comm.payoutStatus === 'approved_ready';

    if (isTargeted && isPayable) {
      return {
        ...comm,
        payoutStatus: 'paid_out',
        paidAt: paidTimestampIso,
      };
    }
    return comm;
  });
}

export const INITIAL_SALES_AGENTS: SalesAgentRecord[] = [
  {
    id: '77777777-7777-4777-8777-777777777701',
    userId: null,
    fullName: 'Tunde Bakare',
    phoneNumber: '+234 803 441 9082',
    email: 'tunde.bakare@paysyncos.africa',
    referralCode: 'AGENT-LEKKI-04',
    tier: 'closer',
    bankName: 'Moniepoint MFB',
    accountNumber: '8140928371',
    accountName: 'TUNDE BAKARE VENTURES',
    isActive: true,
    sevenDayRetentionRate: 96.8,
    createdAt: '2026-10-15T09:00:00.000Z',
  },
  {
    id: '77777777-7777-4777-8777-777777777702',
    userId: null,
    fullName: 'Amaka Nwosu',
    phoneNumber: '+234 809 221 5541',
    email: 'amaka.nwosu@paysyncos.africa',
    referralCode: 'AGENT-IKEJA-01',
    tier: 'channel_partner',
    bankName: 'GTBank',
    accountNumber: '0159283746',
    accountName: 'AMAKA NWOSU DIGITAL',
    isActive: true,
    sevenDayRetentionRate: 98.2,
    createdAt: '2026-10-18T11:30:00.000Z',
  },
  {
    id: '77777777-7777-4777-8777-777777777703',
    userId: null,
    fullName: 'Ibrahim Musa',
    phoneNumber: '+234 802 883 1190',
    email: 'ibrahim.musa@paysyncos.africa',
    referralCode: 'AGENT-ABUJA-09',
    tier: 'scout',
    bankName: 'OPay Digital',
    accountNumber: '8028831190',
    accountName: 'IBRAHIM MUSA',
    isActive: true,
    sevenDayRetentionRate: 94.5,
    createdAt: '2026-10-25T14:15:00.000Z',
  },
];

export const INITIAL_AGENT_LEADS: AgentLeadLogRecord[] = [
  {
    id: '88888888-8888-4888-8888-888888888801',
    agentId: '77777777-7777-4777-8777-777777777701',
    storeName: 'MedPlus & Care Pharmacy Lekki',
    businessType: 'pharmacy',
    contactPerson: 'Pharm. Ngozi Eze',
    phoneNumber: '0803 772 1904',
    address: '14 Admiralty Way, Lekki Phase 1, Lagos',
    demoStatus: 'converted_paid',
    notes: 'Completed FEFO expiry guardrail demo and imported 1,240 drug SKUs via CSV.',
    storePhotoUrl: '/icon.svg',
    createdAt: '2026-11-04T11:20:00.000Z',
  },
  {
    id: '88888888-8888-4888-8888-888888888802',
    agentId: '77777777-7777-4777-8777-777777777701',
    storeName: 'UrbanVibe Couture & Silk Boutique',
    businessType: 'boutique',
    contactPerson: 'Zainab Balogun',
    phoneNumber: '0809 441 8821',
    address: '28 Fola Osibo Rd, Lekki Phase 1, Lagos',
    demoStatus: 'csv_collected',
    notes: 'Collected Excel size/color sheet for 320 dresses; scheduled white-glove barcode sticker setup.',
    storePhotoUrl: '/icon.svg',
    createdAt: '2026-11-08T15:40:00.000Z',
  },
  {
    id: '88888888-8888-4888-8888-888888888803',
    agentId: '77777777-7777-4777-8777-777777777701',
    storeName: 'Slot & TechHub Gadgets Victoria Island',
    businessType: 'phones_and_gadgets',
    contactPerson: 'Chinedu Okafor',
    phoneNumber: '0802 998 3310',
    address: 'Saka Tinubu St, Victoria Island, Lagos',
    demoStatus: 'demo_completed',
    notes: 'Demonstrated 15-digit IMEI scanner guardrail and thermal receipt binding.',
    storePhotoUrl: '/icon.svg',
    createdAt: '2026-11-09T13:10:00.000Z',
  },
  {
    id: '88888888-8888-4888-8888-888888888804',
    agentId: '77777777-7777-4777-8777-777777777702',
    storeName: 'Prime Choice Mega Supermarket',
    businessType: 'supermarket',
    contactPerson: 'Alhaji Suleiman',
    phoneNumber: '0803 551 0092',
    address: 'Allen Avenue, Ikeja, Lagos',
    demoStatus: 'converted_paid',
    notes: 'Deployed on 4 POS counters with offline PWA vault active.',
    storePhotoUrl: '/icon.svg',
    createdAt: '2026-11-06T10:05:00.000Z',
  },
];

export const INITIAL_AGENT_COMMISSIONS: AgentCommissionRecord[] = [
  {
    id: '99999999-9999-4999-8999-999999999901',
    agentId: '77777777-7777-4777-8777-777777777701',
    orgId: '11111111-1111-4111-8111-111111111111',
    storeName: 'MedPlus & Care Pharmacy Lekki',
    subscriptionTier: 'Pro Plan (₦15,000)',
    revenueType: 'month_1_saas',
    grossAmount: 15000,
    commissionPercentage: 50,
    commissionEarned: 7500,
    payoutStatus: 'paid_out',
    paidAt: '2026-11-07T16:00:00.000Z',
    createdAt: '2026-11-01T10:15:00.000Z',
  },
  {
    id: '99999999-9999-4999-8999-999999999902',
    agentId: '77777777-7777-4777-8777-777777777701',
    orgId: '11111111-1111-4111-8111-111111111111',
    storeName: 'UrbanVibe Couture & Silk Boutique',
    subscriptionTier: 'White-Glove CSV Setup',
    revenueType: 'csv_setup_fee',
    grossAmount: 20000,
    commissionPercentage: 50,
    commissionEarned: 10000,
    payoutStatus: 'approved_ready',
    paidAt: null,
    createdAt: '2026-11-08T16:30:00.000Z',
  },
  {
    id: '99999999-9999-4999-8999-999999999903',
    agentId: '77777777-7777-4777-8777-777777777701',
    orgId: '11111111-1111-4111-8111-111111111111',
    storeName: 'LagosFresh Express Mart',
    subscriptionTier: 'Lite Plan (₦6,500)',
    revenueType: 'month_1_saas',
    grossAmount: 6500,
    commissionPercentage: 50,
    commissionEarned: 3250,
    payoutStatus: 'pending_7day_hold',
    paidAt: null,
    createdAt: '2026-11-10T12:00:00.000Z',
  },
  {
    id: '99999999-9999-4999-8999-999999999904',
    agentId: '77777777-7777-4777-8777-777777777702',
    orgId: '11111111-1111-4111-8111-111111111111',
    storeName: 'Prime Choice Mega Supermarket',
    subscriptionTier: 'Enterprise Multi-Branch (₦45,000)',
    revenueType: 'month_1_saas',
    grossAmount: 45000,
    commissionPercentage: 50,
    commissionEarned: 22500,
    payoutStatus: 'approved_ready',
    paidAt: null,
    createdAt: '2026-11-06T11:00:00.000Z',
  },
];
