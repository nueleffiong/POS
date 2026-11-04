import { StaffMember, SecurityAuditLog, SecurityActionType, SubscriptionTier } from '../types/paysync';

export interface PlanPricing {
  tier: SubscriptionTier;
  name: string;
  monthlyPrice: number;
  annualPrice: number;
  terminalsIncluded: number;
  branchesIncluded: number;
  features: string[];
  popular?: boolean;
}

export const SUBSCRIPTION_PLANS: Record<SubscriptionTier, PlanPricing> = {
  Starter: {
    tier: 'Starter',
    name: 'Starter Plan',
    monthlyPrice: 7500,
    annualPrice: 75000,
    terminalsIncluded: 1,
    branchesIncluded: 1,
    features: [
      '1 Cashier Terminal connection',
      'Moniepoint POS direct amount push',
      'Instant NIBSS Webhook listener (<3s)',
      'Basic Inventory & Low-Stock alerts',
      'Daily WhatsApp Closing Summary',
    ],
  },
  Growth: {
    tier: 'Growth',
    name: 'Growth Plan',
    monthlyPrice: 20000,
    annualPrice: 200000,
    terminalsIncluded: 4,
    branchesIncluded: 3,
    popular: true,
    features: [
      'Up to 4 POS Terminals (Moniepoint + OPay)',
      'Multi-Branch Inventory & Stock Transfers',
      'Staff RBAC with 4-Digit Supervisor PIN overrides',
      'Automated Net-Fee Bookkeeping & P&L',
      'Anti-Fake Alert Webhook Print Lock',
      'Shift Variance Cash Drawer Reconciliation',
    ],
  },
  Enterprise: {
    tier: 'Enterprise',
    name: 'Enterprise Plan',
    monthlyPrice: 45000,
    annualPrice: 450000,
    terminalsIncluded: 12,
    branchesIncluded: 10,
    features: [
      'Unlimited POS Terminals & Counters',
      'Unlimited Branches & Wholesale Depots',
      'Full ERP & Centralized Warehousing',
      'Dedicated Account Manager & 24/7 SLA',
      'Custom Monnify & OPay merchant routing',
      'Live CCTV & Transaction Sync Integration',
    ],
  },
};

/**
 * Validates whether the entered 4-digit PIN belongs to a supervisor or owner
 */
export function validateSupervisorPin(
  pin: string,
  staffMembers: StaffMember[]
): { isValid: boolean; authorizedUser?: StaffMember; error?: string } {
  const cleanPin = pin.trim();
  if (cleanPin.length !== 4) {
    return { isValid: false, error: 'PIN must be exactly 4 digits' };
  }

  // Find matching staff member
  const matched = staffMembers.find((s) => s.pin === cleanPin && s.status === 'active');

  if (!matched) {
    return { isValid: false, error: 'Invalid PIN. No staff member matched this PIN.' };
  }

  // Only supervisor or owner roles can authorize overrides
  if (matched.role !== 'supervisor' && matched.role !== 'owner') {
    return {
      isValid: false,
      error: `Access Denied: ${matched.name} has role '${matched.role}', which is not authorized for supervisor overrides.`,
    };
  }

  return { isValid: true, authorizedUser: matched };
}

/**
 * Creates a formatted security audit log entry
 */
export function createAuditLog(
  actionType: SecurityActionType,
  authorizedBy: string,
  cashierName: string,
  branchName: string,
  details: string,
  amount?: number
): SecurityAuditLog {
  const id = `audit-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  return {
    id,
    timestamp: Date.now(),
    actionType,
    authorizedBy,
    supervisorPinMasked: '****',
    cashierName,
    branchName,
    details,
    amount,
  };
}

/**
 * Calculates new subscription expiration when renewed or extended
 */
export function calculateSubscriptionExtension(
  currentExpiry: number,
  daysToAdd = 30
): { newExpiry: number; daysRemaining: number } {
  const now = Date.now();
  const baseTime = currentExpiry > now ? currentExpiry : now;
  const newExpiry = baseTime + daysToAdd * 24 * 60 * 60 * 1000;
  const daysRemaining = Math.max(0, Math.ceil((newExpiry - now) / (1000 * 60 * 60 * 24)));
  return { newExpiry, daysRemaining };
}

/**
 * Formats a clean SaaS invoice number
 */
export function formatSaaSInvoiceNumber(seqNumber: number): string {
  const year = new Date().getFullYear();
  const month = String(new Date().getMonth() + 1).padStart(2, '0');
  const seq = String(seqNumber).padStart(4, '0');
  return `PS-INV-${year}${month}-${seq}`;
}
