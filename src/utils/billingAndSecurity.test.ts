import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateSupervisorPin,
  createAuditLog,
  calculateSubscriptionExtension,
  formatSaaSInvoiceNumber,
  SUBSCRIPTION_PLANS,
} from './billingAndSecurity';
import { StaffMember } from '../types/paysync';

const MOCK_STAFF: StaffMember[] = [
  {
    id: 'stf-1',
    name: 'Blessing Okon',
    role: 'cashier',
    branchId: 'ikeja',
    phone: '08031112233',
    email: 'blessing@paysync.ng',
    pin: '2244',
    status: 'active',
    lastActive: 'Online',
  },
  {
    id: 'stf-2',
    name: 'Babatunde Adeleke',
    role: 'supervisor',
    branchId: 'ikeja',
    phone: '08035556677',
    email: 'babatunde@paysync.ng',
    pin: '4829',
    status: 'active',
    lastActive: 'Online',
  },
  {
    id: 'stf-4',
    name: 'Chief Emeka Okafor',
    role: 'owner',
    branchId: 'ikeja',
    phone: '08028889900',
    email: 'emeka@paysync.ng',
    pin: '8821',
    status: 'active',
    lastActive: 'Online',
  },
  {
    id: 'stf-5',
    name: 'Suspended Supervisor',
    role: 'supervisor',
    branchId: 'alaba',
    phone: '08020000000',
    email: 'suspended@paysync.ng',
    pin: '9999',
    status: 'suspended',
    lastActive: 'Inactive',
  },
];

test('validateSupervisorPin rejects non-4-digit PINs', () => {
  const result = validateSupervisorPin('12', MOCK_STAFF);
  assert.equal(result.isValid, false);
  assert.match(result.error || '', /4 digits/);
});

test('validateSupervisorPin rejects cashier PINs for supervisor authorization', () => {
  // Blessing has PIN 2244 but role 'cashier'
  const result = validateSupervisorPin('2244', MOCK_STAFF);
  assert.equal(result.isValid, false);
  assert.match(result.error || '', /not authorized/);
});

test('validateSupervisorPin accepts active supervisor PIN', () => {
  // Babatunde has PIN 4829 and role 'supervisor'
  const result = validateSupervisorPin('4829', MOCK_STAFF);
  assert.equal(result.isValid, true);
  assert.equal(result.authorizedUser?.name, 'Babatunde Adeleke');
});

test('validateSupervisorPin accepts owner PIN', () => {
  // Chief Emeka has PIN 8821 and role 'owner'
  const result = validateSupervisorPin('8821', MOCK_STAFF);
  assert.equal(result.isValid, true);
  assert.equal(result.authorizedUser?.name, 'Chief Emeka Okafor');
});

test('validateSupervisorPin rejects suspended supervisor PIN', () => {
  const result = validateSupervisorPin('9999', MOCK_STAFF);
  assert.equal(result.isValid, false);
  assert.match(result.error || '', /No staff member matched/);
});

test('createAuditLog formats audit record with masked PIN', () => {
  const log = createAuditLog(
    'cart_void',
    'Babatunde Adeleke',
    'Blessing Okon',
    'Ikeja Supermarket',
    'Voided cart with 5 items worth ₦28,000',
    28000
  );
  assert.equal(log.actionType, 'cart_void');
  assert.equal(log.authorizedBy, 'Babatunde Adeleke');
  assert.equal(log.supervisorPinMasked, '****');
  assert.equal(log.amount, 28000);
});

test('calculateSubscriptionExtension adds 30 days accurately', () => {
  const now = Date.now();
  const currentExpiry = now + 5 * 24 * 60 * 60 * 1000; // 5 days left
  const { newExpiry, daysRemaining } = calculateSubscriptionExtension(currentExpiry, 30);
  assert.ok(newExpiry > currentExpiry);
  assert.ok(daysRemaining >= 34 && daysRemaining <= 36);
});

test('formatSaaSInvoiceNumber creates standard Nigerian fintech format', () => {
  const inv = formatSaaSInvoiceNumber(42);
  assert.match(inv, /^PS-INV-\d{6}-0042$/);
});

test('SUBSCRIPTION_PLANS contains Growth Plan default', () => {
  const growth = SUBSCRIPTION_PLANS.Growth;
  assert.ok(growth.monthlyPrice === 15000 || growth.monthlyPrice === 20000);
  assert.equal(growth.terminalsIncluded, 6);
});
