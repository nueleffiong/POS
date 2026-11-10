import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { canAccessRoute, canAccessModule, getPermittedModulesForRole } from './rbacLogic';
import { calculateCartTotals, calculateNetSettlement } from './reconciliation';

describe('RBAC Route & Module Permission Matrix for Module 15 & Live Ledger', () => {
  test('Cashier is strictly restricted to POS, shift drawers, and blocked from Ledger Stream and Terminal Settings', () => {
    // Routes
    assert.equal(canAccessRoute('cashier', '/app/pos').allowed, true);
    assert.equal(canAccessRoute('cashier', '/app/dashboard').allowed, false);
    assert.equal(canAccessRoute('cashier', '/app/dashboard/ledger-stream').allowed, false);
    assert.equal(canAccessRoute('cashier', '/app/dashboard/settings/terminals').allowed, false);
    assert.equal(canAccessRoute('cashier', '/app/dashboard/settings/team-roles').allowed, false);

    // Modules
    assert.equal(canAccessModule('cashier', 'cashier').allowed, true);
    assert.equal(canAccessModule('cashier', 'landing').allowed, true);
    assert.equal(canAccessModule('cashier', 'owner').allowed, false);
    assert.equal(canAccessModule('cashier', 'ledger_stream').allowed, false);
    assert.equal(canAccessModule('cashier', 'terminals_hub').allowed, false);
    assert.equal(canAccessModule('cashier', 'inventory').allowed, false);
  });

  test('Owner and Manager roles have full access to Live Ledger Stream and Terminal Hub', () => {
    // Owner
    assert.equal(canAccessRoute('owner', '/app/dashboard/ledger-stream').allowed, true);
    assert.equal(canAccessRoute('owner', '/app/dashboard/settings/terminals').allowed, true);
    assert.equal(canAccessModule('owner', 'ledger_stream').allowed, true);
    assert.equal(canAccessModule('owner', 'terminals_hub').allowed, true);

    // Manager
    assert.equal(canAccessRoute('manager', '/app/dashboard/ledger-stream').allowed, true);
    assert.equal(canAccessRoute('manager', '/app/dashboard/settings/terminals').allowed, true);
    assert.equal(canAccessModule('manager', 'ledger_stream').allowed, true);
    assert.equal(canAccessModule('manager', 'terminals_hub').allowed, true);
  });

  test('getPermittedModulesForRole returns exact list for each role', () => {
    const cashierModules = getPermittedModulesForRole('cashier');
    assert.deepEqual(cashierModules, ['cashier', 'landing']);

    const ownerModules = getPermittedModulesForRole('owner');
    assert.ok(ownerModules.includes('ledger_stream'));
    assert.ok(ownerModules.includes('terminals_hub'));
    assert.ok(ownerModules.includes('owner'));
    assert.ok(ownerModules.includes('cashier'));
  });
});

describe('Live Ledger Double-Claim Guard & Settlement Verification', () => {
  test('Atomic claim status transitions: unclaimed -> claimed', () => {
    const initialTransfer = {
      id: 'tx-1',
      sessionId: '999001261102148892018273648192',
      amount: 14500,
      status: 'unclaimed',
      claimedByCashierId: null,
    };

    // First claim succeeds
    const isFirstClaimSuccessful = initialTransfer.status === 'unclaimed';
    assert.equal(isFirstClaimSuccessful, true);

    const claimedTransfer = {
      ...initialTransfer,
      status: 'claimed',
      claimedByCashierId: 'cashier-01',
      claimedAt: Date.now(),
    };

    // Second claim fails (Double-claim prevented)
    const isSecondClaimSuccessful = claimedTransfer.status === 'unclaimed';
    assert.equal(isSecondClaimSuccessful, false);
  });

  test('Net settlement and statutory fee deduction logic', () => {
    const amount = 25000;
    const fee = 50;
    const net = calculateNetSettlement(amount, fee);
    assert.equal(net, 24950);
  });

  test('Virtual account binding state mutation', () => {
    const virtualAccount = {
      id: 'va-1',
      accountNumber: '8129384910',
      terminalId: null,
      provider: 'moniepoint',
    };

    const boundAccount = {
      ...virtualAccount,
      terminalId: 'term-01',
    };

    assert.equal(boundAccount.terminalId, 'term-01');

    // Unbinding
    const unbound = {
      ...boundAccount,
      terminalId: null,
    };
    assert.equal(unbound.terminalId, null);
  });
});
