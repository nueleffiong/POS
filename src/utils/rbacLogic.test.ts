import { describe, it } from 'node:test';
import assert from 'node:assert';
import {
  hasPermission,
  canAccessRoute,
  canAccessModule,
  getPermittedModulesForRole,
  maskCostPriceForRole,
  maskMarginForRole,
  validateStartingFloat,
  validatePhysicalCashCount,
  calculateShiftExpectedCash,
  calculateShiftDiscrepancy,
  generateSupervisorPin,
  validatePinFormat,
  verifyStaffPin,
} from './rbacLogic';

describe('Module 15: RBAC & Shift Management Logic Tests', () => {
  describe('Role-Based Access Control (RBAC) Permission Matrix', () => {
    it('restricts Cashier strictly to POS and blocks access to sensitive business data', () => {
      // Cashier allowed
      assert.strictEqual(hasPermission('cashier', 'pos_checkout'), true);
      assert.strictEqual(hasPermission('cashier', 'view_catalog'), true);
      assert.strictEqual(hasPermission('cashier', 'open_cash_drawer'), true);

      // Cashier strictly blocked
      assert.strictEqual(hasPermission('cashier', 'view_pnl'), false);
      assert.strictEqual(hasPermission('cashier', 'view_net_margins'), false);
      assert.strictEqual(hasPermission('cashier', 'view_cost_prices'), false);
      assert.strictEqual(hasPermission('cashier', 'configure_payment_gateways'), false);
      assert.strictEqual(hasPermission('cashier', 'manage_staff_roles'), false);
      assert.strictEqual(hasPermission('cashier', 'view_all_cashier_shifts'), false);
      assert.strictEqual(hasPermission('cashier', 'supervisor_void_discount_override'), false);
      assert.strictEqual(hasPermission('cashier', 'manage_global_settings'), false);
    });

    it('grants Branch Manager supervisor overrides and branch inventory, but restricts global gateway configs', () => {
      assert.strictEqual(hasPermission('manager', 'pos_checkout'), true);
      assert.strictEqual(hasPermission('manager', 'supervisor_void_discount_override'), true);
      assert.strictEqual(hasPermission('manager', 'manage_branch_inventory'), true);
      assert.strictEqual(hasPermission('manager', 'view_all_cashier_shifts'), true);
      assert.strictEqual(hasPermission('manager', 'manage_staff_roles'), true);

      // Blocked from global core payment gateway credentials & global settings
      assert.strictEqual(hasPermission('manager', 'configure_payment_gateways'), false);
      assert.strictEqual(hasPermission('manager', 'manage_global_settings'), false);
      assert.strictEqual(hasPermission('manager', 'view_pnl'), false);
    });

    it('grants Business Owner full root access across all modules and permissions', () => {
      assert.strictEqual(hasPermission('owner', 'pos_checkout'), true);
      assert.strictEqual(hasPermission('owner', 'view_pnl'), true);
      assert.strictEqual(hasPermission('owner', 'view_net_margins'), true);
      assert.strictEqual(hasPermission('owner', 'view_cost_prices'), true);
      assert.strictEqual(hasPermission('owner', 'configure_payment_gateways'), true);
      assert.strictEqual(hasPermission('owner', 'manage_staff_roles'), true);
      assert.strictEqual(hasPermission('owner', 'manage_global_settings'), true);
      assert.strictEqual(hasPermission('owner', 'access_ai_copilot_cfo'), true);
    });
  });

  describe('Route and Module Access Guards', () => {
    it('blocks Cashiers from accessing /app/dashboard/settings/team-roles and hardware setup', () => {
      const teamRolesAccess = canAccessRoute('cashier', '/app/dashboard/settings/team-roles');
      assert.strictEqual(teamRolesAccess.allowed, false);
      assert.strictEqual(teamRolesAccess.redirectTo, '/app/pos');

      const regionalSetupAccess = canAccessRoute('cashier', '/app/dashboard/settings/regional-setup');
      assert.strictEqual(regionalSetupAccess.allowed, false);
      assert.strictEqual(regionalSetupAccess.redirectTo, '/app/pos');

      const posAccess = canAccessRoute('cashier', '/app/pos');
      assert.strictEqual(posAccess.allowed, true);
    });

    it('allows Manager and Owner to access /app/dashboard/settings/team-roles', () => {
      const managerAccess = canAccessRoute('manager', '/app/dashboard/settings/team-roles');
      assert.strictEqual(managerAccess.allowed, true);

      const ownerAccess = canAccessRoute('owner', '/app/dashboard/settings/team-roles');
      assert.strictEqual(ownerAccess.allowed, true);
    });

    it('blocks Cashiers from non-cashier modules and falls back to cashier module', () => {
      const bookkeepingCheck = canAccessModule('cashier', 'bookkeeping');
      assert.strictEqual(bookkeepingCheck.allowed, false);
      assert.strictEqual(bookkeepingCheck.fallbackModule, 'cashier');

      const ownerCheck = canAccessModule('cashier', 'owner');
      assert.strictEqual(ownerCheck.allowed, false);
      assert.strictEqual(ownerCheck.fallbackModule, 'cashier');

      const cashierCheck = canAccessModule('cashier', 'cashier');
      assert.strictEqual(cashierCheck.allowed, true);
    });

    it('filters top navigation modules based on role', () => {
      const cashierNav = getPermittedModulesForRole('cashier');
      assert.ok(cashierNav.includes('cashier'));
      assert.ok(!cashierNav.includes('owner'));
      assert.ok(!cashierNav.includes('bookkeeping'));
      assert.ok(!cashierNav.includes('regional_setup'));

      const managerNav = getPermittedModulesForRole('manager');
      assert.ok(managerNav.includes('cashier'));
      assert.ok(managerNav.includes('inventory'));
      assert.ok(managerNav.includes('team_roles'));
      assert.ok(!managerNav.includes('owner'));

      const ownerNav = getPermittedModulesForRole('owner');
      assert.ok(ownerNav.includes('owner'));
      assert.ok(ownerNav.includes('bookkeeping'));
      assert.ok(ownerNav.includes('regional_setup'));
      assert.ok(ownerNav.includes('team_roles'));
    });
  });

  describe('Data Masking for Cashiers', () => {
    it('masks cost price for cashier and reveals for manager/owner', () => {
      assert.strictEqual(maskCostPriceForRole('cashier', 12500), null);
      assert.strictEqual(maskCostPriceForRole('manager', 12500), 12500);
      assert.strictEqual(maskCostPriceForRole('owner', 12500), 12500);
    });

    it('masks profit margins for cashier', () => {
      assert.strictEqual(maskMarginForRole('cashier', 0.28), null);
      assert.strictEqual(maskMarginForRole('owner', 0.28), 0.28);
    });
  });

  describe('Shift Starting Float & Cash Reconciliation Math', () => {
    it('validates starting float amounts', () => {
      assert.strictEqual(validateStartingFloat(10000).isValid, true);
      assert.strictEqual(validateStartingFloat(0).isValid, true);
      assert.strictEqual(validateStartingFloat(-500).isValid, false);
      assert.strictEqual(validateStartingFloat(600000).isValid, false); // Exceeds ₦500k single till limit
    });

    it('validates physical cash counted', () => {
      assert.strictEqual(validatePhysicalCashCount(25000).isValid, true);
      assert.strictEqual(validatePhysicalCashCount(-100).isValid, false);
    });

    it('calculates expected cash accurately as float + cash sales', () => {
      const expected = calculateShiftExpectedCash(10000, 45000);
      assert.strictEqual(expected, 55000);
    });

    it('flags balanced shift when counted matches expected cash', () => {
      const result = calculateShiftDiscrepancy(55000, 55000);
      assert.strictEqual(result.discrepancy, 0);
      assert.strictEqual(result.discrepancyType, 'balanced');
      assert.strictEqual(result.isFlaggedAuditRequired, false);
      assert.ok(result.formattedVariance.includes('Balanced'));
    });

    it('flags shortage and sets audit flag when discrepancy exceeds ₦2,000 threshold', () => {
      // Expected ₦55,000 but cashier only counts ₦51,500 (₦3,500 shortage)
      const result = calculateShiftDiscrepancy(55000, 51500);
      assert.strictEqual(result.discrepancy, -3500);
      assert.strictEqual(result.discrepancyType, 'shortage');
      assert.strictEqual(result.isFlaggedAuditRequired, true);
      assert.ok(result.formattedVariance.includes('Shortage'));
    });

    it('flags excess correctly when counted cash exceeds expected', () => {
      // Expected ₦55,000 but counted ₦55,800 (+₦800 excess)
      const result = calculateShiftDiscrepancy(55000, 55800);
      assert.strictEqual(result.discrepancy, 800);
      assert.strictEqual(result.discrepancyType, 'excess');
      assert.strictEqual(result.isFlaggedAuditRequired, false); // under ₦2,000 threshold
      assert.ok(result.formattedVariance.includes('Excess'));
    });
  });

  describe('Supervisor PIN Generation and Verification', () => {
    it('generates valid 4-digit numeric PINs', () => {
      const pin = generateSupervisorPin();
      assert.strictEqual(pin.length, 4);
      assert.strictEqual(validatePinFormat(pin), true);
    });

    it('validates pin format correctly', () => {
      assert.strictEqual(validatePinFormat('4829'), true);
      assert.strictEqual(validatePinFormat('123'), false);
      assert.strictEqual(validatePinFormat('12345'), false);
      assert.strictEqual(validatePinFormat('abcd'), false);
    });

    it('verifies supervisor PIN against active authorized staff', () => {
      const staffList = [
        { id: 'stf-1', name: 'Blessing Okon', role: 'cashier' as const, pin: '1111', status: 'active' },
        { id: 'stf-2', name: 'Babatunde Adeleke', role: 'supervisor' as const, pin: '4829', status: 'active' },
        { id: 'stf-4', name: 'Chief Emeka Okafor', role: 'owner' as const, pin: '9999', status: 'active' },
      ];

      // Valid supervisor PIN
      const supCheck = verifyStaffPin('4829', staffList);
      assert.strictEqual(supCheck.isValid, true);
      assert.strictEqual(supCheck.staff?.name, 'Babatunde Adeleke');

      // Valid owner PIN
      const ownerCheck = verifyStaffPin('9999', staffList);
      assert.strictEqual(ownerCheck.isValid, true);
      assert.strictEqual(ownerCheck.staff?.name, 'Chief Emeka Okafor');

      // Cashier PIN cannot authorize supervisor override
      const cashierCheck = verifyStaffPin('1111', staffList);
      assert.strictEqual(cashierCheck.isValid, false);

      // Non-existent PIN
      const invalidCheck = verifyStaffPin('0000', staffList);
      assert.strictEqual(invalidCheck.isValid, false);
    });
  });
});
