import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  generateLocalContentHash,
  generatePendingNibssSessionId,
  computeOfflineSyncMetrics,
  orderToOfflineSyncItem,
  reconcileOfflineBatchWithNibss,
  getPlainOfflineSyncStatusLabel,
  INITIAL_OFFLINE_SYNC_QUEUE,
} from './offlineSyncLogic';
import { Order } from '../types/paysync';

describe('Offline Sync & NIBSS Queue Logic', () => {
  describe('generateLocalContentHash', () => {
    it('generates deterministic sha256_lf_ hashes for identical inputs', () => {
      const h1 = generateLocalContentHash('PS-1001', 28500, 1700000000000);
      const h2 = generateLocalContentHash('PS-1001', 28500, 1700000000000);
      assert.equal(h1, h2);
      assert.ok(h1.startsWith('sha256_lf_'));
    });

    it('produces distinct hashes when receipt or amount changes', () => {
      const h1 = generateLocalContentHash('PS-1001', 28500, 1700000000000);
      const h2 = generateLocalContentHash('PS-1002', 28500, 1700000000000);
      const h3 = generateLocalContentHash('PS-1001', 29000, 1700000000000);
      assert.notEqual(h1, h2);
      assert.notEqual(h1, h3);
    });
  });

  describe('generatePendingNibssSessionId', () => {
    it('generates a 30-character numeric NIBSS NIP Session ID starting with 000013', () => {
      const sessionId = generatePendingNibssSessionId(1700000000000, '991234');
      assert.equal(sessionId.length, 30);
      assert.ok(sessionId.startsWith('000013'));
      assert.match(sessionId, /^\d{30}$/);
    });
  });

  describe('orderToOfflineSyncItem', () => {
    it('maps a POS Order into an OfflineSyncTransactionItem with accurate settlement account', () => {
      const sampleOrder: Order = {
        id: 'ord-551',
        receiptNumber: 'PS-551',
        items: [],
        subtotal: 10000,
        vatAmount: 750,
        totalAmount: 10750,
        cogsAmount: 8000,
        grossProfit: 2000,
        posFee: 53.75,
        netSettlement: 10696.25,
        paymentMethod: 'opay_pos',
        cashierName: 'Blessing Okon',
        terminalId: 'TER-01',
        createdAt: 1700000000000,
        status: 'paid',
        isVatApplied: true,
      };

      const syncItem = orderToOfflineSyncItem(sampleOrder, 'lekki', 'Lekki Branch', 'pending_sync');
      assert.equal(syncItem.receiptNumber, 'PS-551');
      assert.equal(syncItem.targetAccount, 'OPay Merchant');
      assert.equal(syncItem.totalAmount, 10750);
      assert.equal(syncItem.status, 'pending_sync');
      assert.ok(syncItem.contentHash.startsWith('sha256_lf_'));
    });
  });

  describe('computeOfflineSyncMetrics', () => {
    it('computes accurate pending counts, conflict counts, and monetary totals', () => {
      const metrics = computeOfflineSyncMetrics(INITIAL_OFFLINE_SYNC_QUEUE, false);
      assert.equal(metrics.pendingCount, 2);
      assert.equal(metrics.conflictCount, 1);
      assert.equal(metrics.syncedCount, 1);
      assert.equal(metrics.totalQueueCount, 4);
      // 42462.5 + 19887.5 + 65575 = 127925
      assert.equal(metrics.totalPendingValue, 127925);
      // 2962.5 + 1387.5 + 4575 = 8925
      assert.equal(metrics.totalPendingVat, 8925);
      assert.equal(metrics.syncHealthStatus, 'SYNC_ATTENTION');
    });

    it('reports ALL_SYNCED when all items are synced and online', () => {
      const syncedOnly = INITIAL_OFFLINE_SYNC_QUEUE.filter((i) => i.status === 'synced');
      const metrics = computeOfflineSyncMetrics(syncedOnly, false);
      assert.equal(metrics.pendingCount, 0);
      assert.equal(metrics.conflictCount, 0);
      assert.equal(metrics.syncHealthStatus, 'ALL_SYNCED');
      assert.equal(metrics.syncCompletionPercent, 100);
    });
  });

  describe('reconcileOfflineBatchWithNibss', () => {
    it('transitions all pending_sync and conflict_flagged items to synced', () => {
      const now = Date.now();
      const result = reconcileOfflineBatchWithNibss(INITIAL_OFFLINE_SYNC_QUEUE, now);
      assert.equal(result.syncedCount, 3);
      assert.equal(result.syncedValue, 127925);
      assert.ok(result.updatedQueue.every((item) => item.status === 'synced'));
      assert.ok(result.newlySyncedItems.every((item) => item.syncedAt === now));
    });
  });

  describe('plain-English labels & MBT-OFF- prefixes', () => {
    it('uses MBT-OFF- receipt prefixes across seeded offline transactions', () => {
      assert.ok(INITIAL_OFFLINE_SYNC_QUEUE.every((item) => item.receiptNumber.startsWith('MBT-OFF-')));
      assert.ok(INITIAL_OFFLINE_SYNC_QUEUE.every((item) => !item.receiptNumber.startsWith('PS-OFF-')));
    });

    it('maps internal statuses to plain-English labels', () => {
      assert.equal(getPlainOfflineSyncStatusLabel('pending_sync'), 'Waiting to Sync');
      assert.equal(getPlainOfflineSyncStatusLabel('conflict_flagged'), 'Sync Failed — Retry');
      assert.equal(getPlainOfflineSyncStatusLabel('synced'), 'Synced');
    });
  });
});
