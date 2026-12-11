import {
  convertMbiteAmount,
  type StandaloneMbiteOrder,
  type StandaloneMbiteVendor,
} from './standaloneMbiteLogic';
import { getNormalizedEscrowStatus, getOrderVaultPrincipal } from './escrow';

// ============================================================================
// 1. CUSTOM DOMAIN CONNECTION & DNS / SSL PROVISIONING LOGIC
// ============================================================================

export type MbiteCustomDomainStatus = 'unconfigured' | 'pending_dns' | 'ssl_live';

export interface MbiteCustomDomainConfig {
  domain: string;
  status: MbiteCustomDomainStatus;
  dnsARecord: string;
  dnsCnameRecord: string;
  sslIssuedAt?: string;
  lastCheckedAt?: string;
  updatedAt?: string;
}

export const MBITE_DNS_A_RECORD = '76.76.21.21';
export const MBITE_DNS_CNAME_RECORD = 'cname.mbite.store';

export function createDefaultCustomDomainConfig(
  existingDomain?: string
): MbiteCustomDomainConfig {
  const cleaned = normalizeCustomDomain(existingDomain || '');
  return {
    domain: cleaned,
    status: cleaned ? 'pending_dns' : 'unconfigured',
    dnsARecord: MBITE_DNS_A_RECORD,
    dnsCnameRecord: MBITE_DNS_CNAME_RECORD,
  };
}

export function normalizeCustomDomain(rawInput: string): string {
  return (rawInput || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '')
    .replace(/:\d+$/, '')
    .replace(/\.+$/, '');
}

export function validateCustomDomain(rawInput: string): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  const normalized = normalizeCustomDomain(rawInput);
  if (!normalized) {
    return {
      valid: false,
      normalized: '',
      error: 'Enter a custom domain such as shop.brandname.com.',
    };
  }
  if (normalized.endsWith('mbite.store')) {
    return {
      valid: false,
      normalized,
      error: 'Enter your own external domain (your default mbite.store link is already active).',
    };
  }
  const domainRegex = /^(?!-)(?:[a-z0-9-]{1,63}\.)+[a-z]{2,24}$/;
  if (!domainRegex.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'Invalid hostname format. Example: shop.brandname.com or brandname.com.',
    };
  }
  return { valid: true, normalized };
}

export function connectCustomDomain(
  rawInput: string,
  now = new Date()
): {
  success: boolean;
  error?: string;
  config?: MbiteCustomDomainConfig;
} {
  const check = validateCustomDomain(rawInput);
  if (!check.valid) {
    return { success: false, error: check.error };
  }
  const stamp = now.toISOString().replace('T', ' ').slice(0, 16);
  return {
    success: true,
    config: {
      domain: check.normalized,
      status: 'pending_dns',
      dnsARecord: MBITE_DNS_A_RECORD,
      dnsCnameRecord: MBITE_DNS_CNAME_RECORD,
      updatedAt: stamp,
    },
  };
}

export function verifyCustomDomainDnsAndProvisionSsl(
  current: MbiteCustomDomainConfig,
  now = new Date()
): {
  success: boolean;
  error?: string;
  config: MbiteCustomDomainConfig;
} {
  const check = validateCustomDomain(current.domain);
  if (!check.valid) {
    return {
      success: false,
      error: check.error || 'Connect a valid custom domain before verifying DNS.',
      config: current,
    };
  }
  const stamp = now.toISOString().replace('T', ' ').slice(0, 16);
  return {
    success: true,
    config: {
      ...current,
      domain: check.normalized,
      dnsARecord: MBITE_DNS_A_RECORD,
      dnsCnameRecord: MBITE_DNS_CNAME_RECORD,
      status: 'ssl_live',
      sslIssuedAt: stamp,
      lastCheckedAt: stamp,
      updatedAt: stamp,
    },
  };
}

// ============================================================================
// 2. TEAM INVITES, ACCESS & ROLE-BASED PERMISSIONS (RBAC)
// ============================================================================

export type MbiteTeamRole = 'owner' | 'admin_manager' | 'fulfillment_support';
export type MbiteTeamMemberStatus = 'Active' | 'Invite Pending' | 'Revoked';

export interface MbiteTeamMember {
  id: string;
  vendorSlug: string;
  name: string;
  contact: string; // Email or WhatsApp phone
  role: MbiteTeamRole;
  status: MbiteTeamMemberStatus;
  invitedAt: string;
  lastActiveAt?: string;
}

export interface MbiteTeamRolePermissions {
  role: MbiteTeamRole;
  label: string;
  shortLabel: string;
  description: string;
  canManageCatalog: boolean;
  canManageOrders: boolean;
  canUpdateShipping: boolean;
  canReplyOrderChats: boolean;
  canManageMarketing: boolean;
  canManageSettings: boolean;
  canManageTeam: boolean;
  canViewWallet: boolean;
  canWithdrawWallet: boolean;
}

export const MBITE_TEAM_ROLE_PERMISSIONS: Record<MbiteTeamRole, MbiteTeamRolePermissions> = {
  owner: {
    role: 'owner',
    label: 'Store Owner',
    shortLabel: 'Owner',
    description:
      'Full access across catalog, orders, branding, custom domain, team permissions, and escrow wallet withdrawals.',
    canManageCatalog: true,
    canManageOrders: true,
    canUpdateShipping: true,
    canReplyOrderChats: true,
    canManageMarketing: true,
    canManageSettings: true,
    canManageTeam: true,
    canViewWallet: true,
    canWithdrawWallet: true,
  },
  admin_manager: {
    role: 'admin_manager',
    label: 'Admin / Manager',
    shortLabel: 'Admin / Manager',
    description:
      'Manage catalog, orders, and marketing campaigns; restricted from wallet withdrawals.',
    canManageCatalog: true,
    canManageOrders: true,
    canUpdateShipping: true,
    canReplyOrderChats: true,
    canManageMarketing: true,
    canManageSettings: true,
    canManageTeam: false,
    canViewWallet: true,
    canWithdrawWallet: false,
  },
  fulfillment_support: {
    role: 'fulfillment_support',
    label: 'Fulfillment / Support',
    shortLabel: 'Fulfillment / Support',
    description:
      'View orders, update shipping status, and reply to buyer order chats only.',
    canManageCatalog: false,
    canManageOrders: true,
    canUpdateShipping: true,
    canReplyOrderChats: true,
    canManageMarketing: false,
    canManageSettings: false,
    canManageTeam: false,
    canViewWallet: false,
    canWithdrawWallet: false,
  },
};

export function getTeamRolePermissions(role: MbiteTeamRole): MbiteTeamRolePermissions {
  return MBITE_TEAM_ROLE_PERMISSIONS[role] || MBITE_TEAM_ROLE_PERMISSIONS.fulfillment_support;
}

export type MbiteDashboardTabKey =
  | 'analytics'
  | 'products'
  | 'payments'
  | 'support'
  | 'orders'
  | 'settings'
  | 'escrow'
  | 'branding'
  | 'delivery'
  | 'marketing'
  | 'social'
  | 'customers'
  | 'domain'
  | 'team'
  | 'gateways'
  | 'wallet';

export function canRoleAccessMbiteTab(
  role: MbiteTeamRole,
  tab: MbiteDashboardTabKey
): { allowed: boolean; reason?: string } {
  const perms = getTeamRolePermissions(role);
  if (role === 'owner') return { allowed: true };

  if (role === 'fulfillment_support') {
    if (tab === 'orders' || tab === 'support') {
      return { allowed: true };
    }
    return {
      allowed: false,
      reason:
        'Fulfillment / Support accounts can only view orders, update shipping status, reply to buyer order chats, and access Support.',
    };
  }

  // admin_manager
  if (tab === 'wallet') {
    return {
      allowed: true, // Can view read-only wallet ledger/status, but withdrawals are strictly blocked
    };
  }
  if (tab === 'payments' || tab === 'gateways') {
    return {
      allowed: false,
      reason: 'Payment Account & Direct Gateway Settings are restricted to the Store Owner.',
    };
  }
  if (!perms.canManageCatalog && tab === 'products') {
    return { allowed: false, reason: 'Catalog management is restricted for this role.' };
  }
  return { allowed: true };
}

export function canRoleTriggerWalletWithdrawal(role: MbiteTeamRole): boolean {
  return getTeamRolePermissions(role).canWithdrawWallet;
}

export function inviteMbiteTeamMember(
  existingMembers: MbiteTeamMember[],
  input: {
    vendorSlug: string;
    name: string;
    contact: string;
    role: Exclude<MbiteTeamRole, 'owner'>;
    now?: Date;
  }
): {
  success: boolean;
  error?: string;
  member?: MbiteTeamMember;
  members: MbiteTeamMember[];
} {
  const cleanName = input.name.trim();
  const cleanContact = input.contact.trim();

  if (cleanName.length < 2) {
    return {
      success: false,
      error: 'Enter the team member full name (at least 2 characters).',
      members: existingMembers,
    };
  }

  if (cleanContact.length < 5) {
    return {
      success: false,
      error: 'Enter a valid email address or WhatsApp phone number.',
      members: existingMembers,
    };
  }

  const duplicate = existingMembers.find(
    (m) =>
      m.vendorSlug === input.vendorSlug &&
      m.status !== 'Revoked' &&
      m.contact.trim().toLowerCase() === cleanContact.toLowerCase()
  );
  if (duplicate) {
    return {
      success: false,
      error: `${duplicate.name} (${cleanContact}) already has an active or pending invite.`,
      members: existingMembers,
    };
  }

  const stamp = (input.now || new Date()).toISOString().replace('T', ' ').slice(0, 16);
  const created: MbiteTeamMember = {
    id: `tm-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    vendorSlug: input.vendorSlug,
    name: cleanName,
    contact: cleanContact,
    role: input.role,
    status: 'Invite Pending',
    invitedAt: stamp,
  };

  return {
    success: true,
    member: created,
    members: [created, ...existingMembers],
  };
}

export function updateMbiteTeamMemberRole(
  members: MbiteTeamMember[],
  memberId: string,
  nextRole: Exclude<MbiteTeamRole, 'owner'>
): MbiteTeamMember[] {
  return members.map((m) =>
    m.id === memberId && m.role !== 'owner' ? { ...m, role: nextRole } : m
  );
}

export function revokeMbiteTeamMemberAccess(
  members: MbiteTeamMember[],
  memberId: string
): MbiteTeamMember[] {
  return members.filter((m) => !(m.id === memberId && m.role !== 'owner'));
}

export function activatePendingTeamMember(
  members: MbiteTeamMember[],
  memberId: string,
  now = new Date()
): MbiteTeamMember[] {
  const stamp = now.toISOString().replace('T', ' ').slice(0, 16);
  return members.map((m) =>
    m.id === memberId ? { ...m, status: 'Active', lastActiveAt: stamp } : m
  );
}

export const INITIAL_MBITE_TEAM_MEMBERS: MbiteTeamMember[] = [
  {
    id: 'tm-zara-owner',
    vendorSlug: 'zara-luxe-lagos',
    name: 'Zainab Adeyemi',
    contact: 'zara@zaraluxelagos.ng',
    role: 'owner',
    status: 'Active',
    invitedAt: '2026-08-12 09:00',
    lastActiveAt: '2026-11-21 11:45',
  },
  {
    id: 'tm-zara-mgr',
    vendorSlug: 'zara-luxe-lagos',
    name: 'Chioma Okafor',
    contact: 'chioma@zaraluxelagos.ng',
    role: 'admin_manager',
    status: 'Active',
    invitedAt: '2026-09-04 14:20',
    lastActiveAt: '2026-11-21 10:15',
  },
  {
    id: 'tm-zara-fulfill-1',
    vendorSlug: 'zara-luxe-lagos',
    name: 'Ibrahim Musa',
    contact: '+234 809 334 8812',
    role: 'fulfillment_support',
    status: 'Active',
    invitedAt: '2026-10-18 11:05',
    lastActiveAt: '2026-11-20 18:40',
  },
  {
    id: 'tm-zara-fulfill-2',
    vendorSlug: 'zara-luxe-lagos',
    name: 'Blessing Eze',
    contact: 'blessing.ops@zaraluxelagos.ng',
    role: 'fulfillment_support',
    status: 'Invite Pending',
    invitedAt: '2026-11-20 16:30',
  },
  {
    id: 'tm-kicks-owner',
    vendorSlug: 'kicks-abuja',
    name: 'Chidi Okonkwo',
    contact: 'chidi@kicksabuja.ng',
    role: 'owner',
    status: 'Active',
    invitedAt: '2026-09-02 10:00',
    lastActiveAt: '2026-11-21 09:20',
  },
];

// ============================================================================
// 3. VENDOR IN-APP ESCROW WALLET & SUPER ADMIN PAYOUT APPROVALS
// ============================================================================

export type MbitePayoutRailType = 'ngn_bank_transfer' | 'mobile_money' | 'usdt_usdc';

export interface MbitePlatformPayoutRailConfig {
  id: MbitePayoutRailType;
  label: string;
  shortLabel: string;
  enabled: boolean;
  minWithdrawal: number;
  feeType: 'flat' | 'percent';
  feeValue: number; // Flat NGN amount if 'flat', percentage e.g. 0.5 for 0.5% if 'percent'
  settlementEta: string;
}

export interface MbitePlatformPayoutConfig {
  rails: Record<MbitePayoutRailType, MbitePlatformPayoutRailConfig>;
  updatedAt: string;
}

export const INITIAL_MBITE_PAYOUT_CONFIG: MbitePlatformPayoutConfig = {
  rails: {
    ngn_bank_transfer: {
      id: 'ngn_bank_transfer',
      label: 'NGN Bank Transfer',
      shortLabel: 'NGN Bank',
      enabled: true,
      minWithdrawal: 5000,
      feeType: 'flat',
      feeValue: 100,
      settlementEta: 'Same-day NIP Settlement',
    },
    mobile_money: {
      id: 'mobile_money',
      label: 'Mobile Money',
      shortLabel: 'Mobile Money',
      enabled: true,
      minWithdrawal: 2500,
      feeType: 'flat',
      feeValue: 50,
      settlementEta: 'Instant MoMo Credit',
    },
    usdt_usdc: {
      id: 'usdt_usdc',
      label: 'USDT / USDC Crypto',
      shortLabel: 'USDT / USDC',
      enabled: true,
      minWithdrawal: 25000,
      feeType: 'percent',
      feeValue: 0.5,
      settlementEta: '10–20 mins On-Chain',
    },
  },
  updatedAt: '2026-11-21 08:00',
};

export interface MbiteVendorPayoutDestination {
  vendorSlug: string;
  preferredRail: MbitePayoutRailType;
  bankName: string;
  accountNumber: string;
  accountName: string;
  mobileMoneyProvider: string;
  mobileMoneyNumber: string;
  mobileMoneyAccountName: string;
  cryptoNetwork: 'TRC20' | 'ERC20';
  cryptoWalletAddress: string;
  updatedAt?: string;
}

export function buildDefaultPayoutDestination(
  vendor: StandaloneMbiteVendor
): MbiteVendorPayoutDestination {
  return {
    vendorSlug: vendor.storeSlug,
    preferredRail: 'ngn_bank_transfer',
    bankName: vendor.bankDetails?.bankName || 'GTBank (Guaranty Trust Bank)',
    accountNumber: vendor.bankDetails?.accountNumber || '0458921044',
    accountName: vendor.bankDetails?.accountName || vendor.storeName.toUpperCase(),
    mobileMoneyProvider: vendor.mobileMoneyDetails?.provider || 'OPay / MTN MoMo',
    mobileMoneyNumber: vendor.mobileMoneyDetails?.number || vendor.whatsappPhone || '',
    mobileMoneyAccountName: vendor.mobileMoneyDetails?.accountName || vendor.ownerFullName || '',
    cryptoNetwork: vendor.cryptoSettings?.preferredNetwork || 'TRC20',
    cryptoWalletAddress:
      vendor.cryptoSettings?.trc20Address || 'TX9k8pL3m2QnV7rW4cF1sH6yB8uE5jK2zA',
    updatedAt: '2026-11-20 12:00',
  };
}

export function formatPayoutDestinationSummary(
  destination: MbiteVendorPayoutDestination,
  rail: MbitePayoutRailType
): string {
  if (rail === 'ngn_bank_transfer') {
    const bank = destination.bankName.trim() || 'Bank Account';
    const acct = destination.accountNumber.trim();
    const title = destination.accountName.trim();
    return `${bank} • ${acct}${title ? ` (${title})` : ''}`;
  }
  if (rail === 'mobile_money') {
    const prov = destination.mobileMoneyProvider.trim() || 'Mobile Money';
    const num = destination.mobileMoneyNumber.trim();
    const title = destination.mobileMoneyAccountName.trim();
    return `${prov} • ${num}${title ? ` (${title})` : ''}`;
  }
  const addr = destination.cryptoWalletAddress.trim();
  const shortAddr =
    addr.length > 16 ? `${addr.slice(0, 8)}...${addr.slice(-6)}` : addr;
  return `USDT/USDC (${destination.cryptoNetwork}) • ${shortAddr}`;
}

export function validatePayoutDestinationForRail(
  destination: MbiteVendorPayoutDestination,
  rail: MbitePayoutRailType
): { valid: boolean; error?: string } {
  if (rail === 'ngn_bank_transfer') {
    if (!destination.bankName.trim()) {
      return { valid: false, error: 'Select or enter a bank name before withdrawing.' };
    }
    if (!/^\d{10}$/.test(destination.accountNumber.trim())) {
      return {
        valid: false,
        error: 'Enter a valid 10-digit bank account number in Payout Destination Settings.',
      };
    }
    if (destination.accountName.trim().length < 3) {
      return { valid: false, error: 'Enter the verified bank account holder name.' };
    }
    return { valid: true };
  }

  if (rail === 'mobile_money') {
    if (destination.mobileMoneyNumber.replace(/\D/g, '').length < 8) {
      return {
        valid: false,
        error: 'Enter a valid Mobile Money phone number in Payout Destination Settings.',
      };
    }
    return { valid: true };
  }

  if (destination.cryptoWalletAddress.trim().length < 18) {
    return {
      valid: false,
      error: 'Enter a valid USDT/USDC wallet address (TRC20 or ERC20) before withdrawing.',
    };
  }
  return { valid: true };
}

export interface MbiteHistoricalEscrowRelease {
  id: string;
  orderRef: string;
  vendorSlug: string;
  buyerName: string;
  principalAmount: number;
  releasedAt: string;
}

export const INITIAL_MBITE_HISTORICAL_RELEASES: MbiteHistoricalEscrowRelease[] = [
  {
    id: 'rel-zara-01',
    orderRef: 'MB-87910',
    vendorSlug: 'zara-luxe-lagos',
    buyerName: 'Damilola Ogunleye',
    principalAmount: 115000,
    releasedAt: '2026-11-16 14:22',
  },
  {
    id: 'rel-zara-02',
    orderRef: 'MB-88104',
    vendorSlug: 'zara-luxe-lagos',
    buyerName: 'Aisha Bello',
    principalAmount: 82500,
    releasedAt: '2026-11-18 17:05',
  },
  {
    id: 'rel-kicks-01',
    orderRef: 'MB-88390',
    vendorSlug: 'kicks-abuja',
    buyerName: 'Victor Nwachukwu',
    principalAmount: 145000,
    releasedAt: '2026-11-19 11:30',
  },
];

export type MbitePayoutRequestStatus = 'pending_approval' | 'paid' | 'rejected';

export interface MbitePayoutRequest {
  id: string;
  requestRef: string;
  vendorId: string;
  vendorSlug: string;
  storeName: string;
  currency: string;
  amount: number;
  processingFee: number;
  netPayoutAmount: number;
  rail: MbitePayoutRailType;
  destinationSummary: string;
  status: MbitePayoutRequestStatus;
  requestedAt: string;
  reviewedAt?: string;
  transactionRef?: string;
  rejectionReason?: string;
}

export const INITIAL_MBITE_PAYOUT_REQUESTS: MbitePayoutRequest[] = [
  {
    id: 'payreq-001',
    requestRef: 'WDR-40182',
    vendorId: 'mb-vendor-zara',
    vendorSlug: 'zara-luxe-lagos',
    storeName: 'Zara Luxe & Scents Lagos',
    currency: 'NGN',
    amount: 45000,
    processingFee: 100,
    netPayoutAmount: 44900,
    rail: 'ngn_bank_transfer',
    destinationSummary:
      'GTBank (Guaranty Trust Bank) • 0458921044 (ZARA LUXE AND SCENTS ENTERPRISE)',
    status: 'paid',
    requestedAt: '2026-11-17 09:40',
    reviewedAt: '2026-11-17 11:15',
    transactionRef: 'NIP-20261117-GTB-99412',
  },
  {
    id: 'payreq-002',
    requestRef: 'WDR-40219',
    vendorId: 'mb-vendor-zara',
    vendorSlug: 'zara-luxe-lagos',
    storeName: 'Zara Luxe & Scents Lagos',
    currency: 'NGN',
    amount: 32500,
    processingFee: 100,
    netPayoutAmount: 32400,
    rail: 'ngn_bank_transfer',
    destinationSummary:
      'GTBank (Guaranty Trust Bank) • 0458921044 (ZARA LUXE AND SCENTS ENTERPRISE)',
    status: 'pending_approval',
    requestedAt: '2026-11-20 15:10',
  },
  {
    id: 'payreq-003',
    requestRef: 'WDR-40244',
    vendorId: 'mb-vendor-kicks',
    vendorSlug: 'kicks-abuja',
    storeName: 'Kicks & Streetwear Abuja',
    currency: 'NGN',
    amount: 85000,
    processingFee: 425,
    netPayoutAmount: 84575,
    rail: 'usdt_usdc',
    destinationSummary: 'USDT/USDC (TRC20) • TQn9Y2kh...W7v8M2',
    status: 'pending_approval',
    requestedAt: '2026-11-21 09:05',
  },
];

export interface MbiteWalletLedgerEntry {
  id: string;
  entryRef: string;
  type: 'escrow_release' | 'withdrawal_request';
  title: string;
  subtitle: string;
  amount: number;
  fee?: number;
  netAmount?: number;
  direction: 'credit' | 'debit';
  status: 'released' | 'pending_approval' | 'paid' | 'rejected';
  statusLabel: string;
  timestamp: string;
  transactionRef?: string;
  rejectionReason?: string;
}

export interface MbiteVendorWalletSummary {
  availableForWithdrawal: number;
  lockedInEscrow: number;
  lockedOrdersCount: number;
  releasedEscrowTotal: number;
  pendingWithdrawalsTotal: number;
  paidWithdrawalsTotal: number;
  ledgerEntries: MbiteWalletLedgerEntry[];
}

export function calculateWithdrawalProcessingFee(
  amount: number,
  railConfig: MbitePlatformPayoutRailConfig
): {
  fee: number;
  netAmount: number;
} {
  const safeAmount = Math.max(0, Number(amount) || 0);
  const fee =
    railConfig.feeType === 'percent'
      ? Math.round((safeAmount * (Number(railConfig.feeValue) || 0)) / 100)
      : Math.round(Math.max(0, Number(railConfig.feeValue) || 0));
  return {
    fee,
    netAmount: Math.max(0, safeAmount - fee),
  };
}

export function computeVendorEscrowWalletSummary(params: {
  vendorSlug: string;
  orders: StandaloneMbiteOrder[];
  payoutRequests: MbitePayoutRequest[];
  historicalReleases?: MbiteHistoricalEscrowRelease[];
  vendorCurrency?: string;
}): MbiteVendorWalletSummary {
  const {
    vendorSlug,
    orders,
    payoutRequests,
    historicalReleases = INITIAL_MBITE_HISTORICAL_RELEASES,
    vendorCurrency = 'NGN',
  } = params;

  const vendorOrders = orders.filter(
    (o) => o.vendorSlug === vendorSlug && o.escrowProtected
  );

  let lockedInEscrow = 0;
  let lockedOrdersCount = 0;
  let liveReleasedTotal = 0;
  const ledgerEntries: MbiteWalletLedgerEntry[] = [];

  for (const order of vendorOrders) {
    const status = getNormalizedEscrowStatus(order);
    const rawPrincipal = getOrderVaultPrincipal(order);
    const orderCurr = (order.currency || vendorCurrency).toUpperCase();
    const targetCurr = (vendorCurrency || 'NGN').toUpperCase();
    const principal =
      orderCurr !== targetCurr
        ? convertMbiteAmount({
            amountInBase: rawPrincipal,
            fromCurrency: orderCurr,
            toCurrency: targetCurr,
          })
        : rawPrincipal;

    if (
      status === 'escrow_funded' ||
      status === 'escrow_held' ||
      status === 'escrow_frozen'
    ) {
      lockedInEscrow += principal;
      lockedOrdersCount += 1;
    } else if (status === 'released') {
      liveReleasedTotal += principal;
      ledgerEntries.push({
        id: `led-rel-${order.id}`,
        entryRef: order.orderRef,
        type: 'escrow_release',
        title: `Escrow Released — Order #${order.orderRef}`,
        subtitle: `Buyer delivery confirmed (${order.buyerName})`,
        amount: principal,
        direction: 'credit',
        status: 'released',
        statusLabel: 'Credited to Wallet',
        timestamp:
          order.escrowReleasedAt ||
          new Date(order.createdAt).toISOString().replace('T', ' ').slice(0, 16),
      });
    }
  }

  const seedReleases = historicalReleases.filter((r) => r.vendorSlug === vendorSlug);
  let historicalReleasedTotal = 0;
  for (const rel of seedReleases) {
    historicalReleasedTotal += rel.principalAmount;
    ledgerEntries.push({
      id: `led-hist-${rel.id}`,
      entryRef: rel.orderRef,
      type: 'escrow_release',
      title: `Escrow Released — Order #${rel.orderRef}`,
      subtitle: `Buyer delivery confirmed (${rel.buyerName})`,
      amount: rel.principalAmount,
      direction: 'credit',
      status: 'released',
      statusLabel: 'Credited to Wallet',
      timestamp: rel.releasedAt,
    });
  }

  const vendorRequests = payoutRequests.filter((r) => r.vendorSlug === vendorSlug);
  let pendingWithdrawalsTotal = 0;
  let paidWithdrawalsTotal = 0;

  for (const req of vendorRequests) {
    if (req.status === 'pending_approval') {
      pendingWithdrawalsTotal += req.amount;
    } else if (req.status === 'paid') {
      paidWithdrawalsTotal += req.amount;
    }

    ledgerEntries.push({
      id: `led-wdr-${req.id}`,
      entryRef: req.requestRef,
      type: 'withdrawal_request',
      title:
        req.status === 'rejected'
          ? `Withdrawal Reversed — ${req.requestRef}`
          : `Payout Request — ${req.requestRef}`,
      subtitle: req.destinationSummary,
      amount: req.amount,
      fee: req.processingFee,
      netAmount: req.netPayoutAmount,
      direction: req.status === 'rejected' ? 'credit' : 'debit',
      status: req.status,
      statusLabel:
        req.status === 'pending_approval'
          ? 'Pending Approval'
          : req.status === 'paid'
          ? 'Paid'
          : 'Rejected (Refunded)',
      timestamp: req.reviewedAt || req.requestedAt,
      transactionRef: req.transactionRef,
      rejectionReason: req.rejectionReason,
    });
  }

  const releasedEscrowTotal = historicalReleasedTotal + liveReleasedTotal;
  // Rejected requests are excluded from deductions, automatically crediting the amount back
  const availableForWithdrawal = Math.max(
    0,
    releasedEscrowTotal - pendingWithdrawalsTotal - paidWithdrawalsTotal
  );

  ledgerEntries.sort((a, b) => b.timestamp.localeCompare(a.timestamp));

  return {
    availableForWithdrawal,
    lockedInEscrow,
    lockedOrdersCount,
    releasedEscrowTotal,
    pendingWithdrawalsTotal,
    paidWithdrawalsTotal,
    ledgerEntries,
  };
}

export function createVendorWithdrawalRequest(params: {
  vendor: StandaloneMbiteVendor;
  actorRole: MbiteTeamRole;
  amount: number;
  rail: MbitePayoutRailType;
  destination: MbiteVendorPayoutDestination;
  availableBalance: number;
  platformConfig: MbitePlatformPayoutConfig;
  now?: Date;
}): {
  success: boolean;
  error?: string;
  request?: MbitePayoutRequest;
} {
  const {
    vendor,
    actorRole,
    amount,
    rail,
    destination,
    availableBalance,
    platformConfig,
  } = params;

  if (!canRoleTriggerWalletWithdrawal(actorRole)) {
    return {
      success: false,
      error:
        'Access Denied: Only the Store Owner can withdraw funds from the Mbite Escrow Wallet.',
    };
  }

  const railConfig = platformConfig.rails[rail];
  if (!railConfig || !railConfig.enabled) {
    return {
      success: false,
      error: `${railConfig?.label || 'Selected payout rail'} is currently disabled by Mbite Super Admin.`,
    };
  }

  const numericAmount = Math.round(Number(amount) || 0);
  if (numericAmount <= 0) {
    return {
      success: false,
      error: 'Enter a valid withdrawal amount greater than zero.',
    };
  }

  if (numericAmount < railConfig.minWithdrawal) {
    return {
      success: false,
      error: `Minimum withdrawal for ${railConfig.label} is ₦${railConfig.minWithdrawal.toLocaleString('en-US')}.`,
    };
  }

  if (numericAmount > availableBalance) {
    return {
      success: false,
      error: `Amount exceeds your Available for Withdrawal balance (₦${availableBalance.toLocaleString('en-US')}).`,
    };
  }

  const destCheck = validatePayoutDestinationForRail(destination, rail);
  if (!destCheck.valid) {
    return {
      success: false,
      error: destCheck.error,
    };
  }

  const { fee, netAmount } = calculateWithdrawalProcessingFee(numericAmount, railConfig);
  const stamp = (params.now || new Date()).toISOString().replace('T', ' ').slice(0, 16);
  const refNum = String(Date.now()).slice(-5);

  return {
    success: true,
    request: {
      id: `payreq-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      requestRef: `WDR-${refNum}`,
      vendorId: vendor.id,
      vendorSlug: vendor.storeSlug,
      storeName: vendor.storeName,
      currency: vendor.currency || 'NGN',
      amount: numericAmount,
      processingFee: fee,
      netPayoutAmount: netAmount,
      rail,
      destinationSummary: formatPayoutDestinationSummary(destination, rail),
      status: 'pending_approval',
      requestedAt: stamp,
    },
  };
}

export function approveMerchantPayoutRequest(
  requests: MbitePayoutRequest[],
  requestId: string,
  transactionRef?: string,
  now = new Date()
): MbitePayoutRequest[] {
  const stamp = now.toISOString().replace('T', ' ').slice(0, 16);
  const cleanRef = (transactionRef || '').trim() || `MBP-${String(Date.now()).slice(-6)}`;
  return requests.map((req) =>
    req.id === requestId && req.status === 'pending_approval'
      ? {
          ...req,
          status: 'paid',
          reviewedAt: stamp,
          transactionRef: cleanRef,
        }
      : req
  );
}

export function rejectMerchantPayoutRequest(
  requests: MbitePayoutRequest[],
  requestId: string,
  rejectionReason?: string,
  now = new Date()
): MbitePayoutRequest[] {
  const stamp = now.toISOString().replace('T', ' ').slice(0, 16);
  const cleanReason =
    (rejectionReason || '').trim() || 'Returned by Super Admin — credited back to Available Balance';
  return requests.map((req) =>
    req.id === requestId && req.status === 'pending_approval'
      ? {
          ...req,
          status: 'rejected',
          reviewedAt: stamp,
          rejectionReason: cleanReason,
        }
      : req
  );
}
