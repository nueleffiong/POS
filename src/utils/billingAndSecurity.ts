import { StaffMember, SecurityAuditLog, SecurityActionType, SubscriptionTier } from '../types/paysync';
import { verifySaltedSecret } from './securityHardeningLogic';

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
    name: 'Lite Plan',
    monthlyPrice: 6500,
    annualPrice: 65000,
    terminalsIncluded: 2,
    branchesIncluded: 1,
    features: [
      '1 Store Branch & up to 2 Cashier Logins',
      'Up to 300 Inventory SKUs',
      'Shift Bank Account & Physical POS Terminal Binding',
      'Barcode Scanner & 58mm/80mm Receipt Printing',
      'Offline-First Local Vault Resilience',
    ],
  },
  Growth: {
    tier: 'Growth',
    name: 'Pro Plan',
    monthlyPrice: 15000,
    annualPrice: 150000,
    terminalsIncluded: 6,
    branchesIncluded: 5,
    popular: true,
    features: [
      'Up to 5 Branches & Multi-Branch Switching',
      'Multi-Vertical Guardrails (FEFO Expiry, 15-Digit IMEI, Recipe BOM)',
      'AI Autopilot Sentinel & Expiry Clearance Campaigns',
      'Staff RBAC with 4-Digit Supervisor PIN Overrides',
      'Automated Net-Fee Bookkeeping & P&L Statements',
      'Shift Variance Cash Drawer Reconciliation',
    ],
  },
  Enterprise: {
    tier: 'Enterprise',
    name: 'Enterprise Plan',
    monthlyPrice: 45000,
    annualPrice: 450000,
    terminalsIncluded: 25,
    branchesIncluded: 20,
    features: [
      'Unlimited POS Terminals, Counters & Cashiers',
      'Unlimited Branches & Regional Wholesale Depots',
      'Full Multi-Vertical ERP & Centralized Warehousing',
      'Dedicated Account Manager & Priority SLA',
      'Custom Multi-Branch Audit & Role Controls',
      'White-Glove CSV Catalog Migration Included',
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
 * Validates whether the entered 4-digit PIN belongs to an active supervisor/manager/owner
 * using salted SHA-256 hash comparison (with legacy migration fallback).
 */
export async function validateSupervisorPinAsync(
  pin: string,
  staffMembers: StaffMember[],
  businessId?: string
): Promise<{ isValid: boolean; authorizedUser?: StaffMember; error?: string }> {
  const cleanPin = pin.trim();
  if (!/^\d{4}$/.test(cleanPin)) {
    return { isValid: false, error: 'PIN must be exactly 4 digits' };
  }

  let roleDeniedUser: StaffMember | undefined;

  for (const member of staffMembers) {
    if (member.status !== 'active') continue;
    if (businessId && member.businessId && member.businessId !== businessId) continue;

    const pinMatch = await verifySaltedSecret(cleanPin, member.pinHash, member.pin);
    const overrideMatch =
      !pinMatch && (member.overridePinHash || member.overridePin)
        ? await verifySaltedSecret(cleanPin, member.overridePinHash, member.overridePin)
        : false;

    if (pinMatch || overrideMatch) {
      if (
        member.role === 'supervisor' ||
        member.role === 'manager' ||
        member.role === 'owner' ||
        member.role === 'paysyncos_internal_admin'
      ) {
        return { isValid: true, authorizedUser: member };
      }
      roleDeniedUser = member;
    }
  }

  if (roleDeniedUser) {
    return {
      isValid: false,
      error: `Access Denied: ${roleDeniedUser.name} has role '${roleDeniedUser.role}', which is not authorized for supervisor overrides.`,
    };
  }

  return { isValid: false, error: 'Invalid PIN. No staff member matched this PIN.' };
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
