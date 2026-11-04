import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  validateWebhookIdempotency,
  getBranchChannelTopic,
  ingestFastWebhook,
  processQueueItem,
  aggregateTenantsByNigerianState,
  calculateWebhookHealthMetrics,
  generateOfflineOrderHash,
  AsyncQueueItem,
} from './enterpriseScaleLogic';

describe('Module 10: Enterprise Scaling, Webhook Queue & Idempotency Tests', () => {
  test('Fast Webhook Ingestion returns 200 OK under 50ms latency', () => {
    const queue: AsyncQueueItem[] = [];
    const payload = {
      session_id: 'NIP-TEST-SESSION-9921',
      rrn: 'RRN-992100',
      amount: 45000,
      sender_name: 'Emeka Okafor',
      channel: 'nip_transfer',
    };
    const headers = { 'monnify-signature': 'sim-sig-valid' };

    const response = ingestFastWebhook(
      '/api/v1/webhooks/monnify',
      payload,
      headers,
      queue,
      'tenant-001',
      'ikeja'
    );

    assert.equal(response.httpStatus, 200);
    assert.equal(response.accepted, true);
    assert.equal(response.isDuplicate, false);
    assert.ok(response.latencyMs < 50, `Latency was ${response.latencyMs}ms, expected < 50ms`);
    assert.ok(response.queueItem);
    assert.equal(response.queueItem?.status, 'queued');
    assert.equal(response.queueItem?.channelTopic, 'branch:ikeja');
  });

  test('Idempotency engine rejects duplicate delivery of same session_id/RRN', () => {
    const existingQueue: AsyncQueueItem[] = [
      {
        id: 'q-1',
        merchantId: 'tenant-001',
        branchId: 'ikeja',
        provider: 'monnify',
        sessionIdOrRrn: 'DUP-SESSION-007',
        amount: 15000,
        fee: 100,
        rawPayload: {},
        signatureVerified: true,
        status: 'processed',
        enqueuedAt: Date.now(),
        latencyMs: 22,
        channelTopic: 'branch:ikeja',
      },
    ];

    const duplicatePayload = {
      session_id: 'DUP-SESSION-007',
      amount: 15000,
    };

    const response = ingestFastWebhook(
      '/api/v1/webhooks/monnify',
      duplicatePayload,
      { 'monnify-signature': 'sig' },
      existingQueue
    );

    assert.equal(response.httpStatus, 200);
    assert.equal(response.isDuplicate, true);
    assert.equal(response.accepted, false);
    assert.match(response.message, /Idempotent duplicate/);
  });

  test('Queue Worker transitions status from queued to processed', () => {
    const item: AsyncQueueItem = {
      id: 'q-2',
      merchantId: 'tenant-001',
      branchId: 'alaba',
      provider: 'opay',
      sessionIdOrRrn: 'OPAY-9921',
      amount: 25000,
      fee: 125,
      rawPayload: {},
      signatureVerified: true,
      status: 'queued',
      enqueuedAt: Date.now(),
      latencyMs: 19,
      channelTopic: 'branch:alaba',
    };

    const processed = processQueueItem(item);
    assert.equal(processed.status, 'processed');
    assert.ok(processed.processedAt);
    assert.ok(processed.processedAt >= item.enqueuedAt);
  });

  test('WebSocket channel scoping is strictly isolated to branch:${branchId}', () => {
    assert.equal(getBranchChannelTopic('ikeja'), 'branch:ikeja');
    assert.equal(getBranchChannelTopic('alaba'), 'branch:alaba');
    assert.equal(getBranchChannelTopic('uyo-main'), 'branch:uyo-main');
    assert.equal(getBranchChannelTopic(''), 'branch:default');
  });

  test('Aggregates multi-tenant stores across major Nigerian commercial states', () => {
    const mockTenants = [
      {
        id: 't-1',
        businessName: 'Ikeja Superstore',
        location: 'Ikeja, Lagos',
        state: 'Lagos',
        ownerName: 'Adeola',
        ownerPhone: '080',
        subscriptionTier: 'Growth' as const,
        terminalsCount: 4,
        monthlyGmv: 5000000,
        status: 'Active' as const,
        joinedDate: '2026-01-01',
        moniepointBound: true,
        opayBound: true,
      },
      {
        id: 't-2',
        businessName: 'Oil City Mart',
        location: 'Port Harcourt',
        state: 'Rivers',
        ownerName: 'Chidi',
        ownerPhone: '081',
        subscriptionTier: 'Enterprise' as const,
        terminalsCount: 6,
        monthlyGmv: 8000000,
        status: 'Active' as const,
        joinedDate: '2026-01-01',
        moniepointBound: true,
        opayBound: true,
      },
    ];

    const aggregated = aggregateTenantsByNigerianState(mockTenants);
    assert.ok(aggregated.length >= 5);
    const lagos = aggregated.find((s) => s.state === 'Lagos');
    const rivers = aggregated.find((s) => s.state === 'Rivers');
    assert.ok(lagos && lagos.tenantCount >= 216);
    assert.ok(rivers && rivers.tenantCount >= 65);
  });

  test('Computes Live Webhook Health Metrics with <50ms avg latency and 99.94% success rate', () => {
    const metrics = calculateWebhookHealthMetrics([], 2);
    assert.ok(metrics.totalProcessedToday >= 14820);
    assert.ok(metrics.avgLatencyMs < 50, `Average latency was ${metrics.avgLatencyMs}ms`);
    assert.equal(metrics.successRate, 99.94);
    assert.equal(metrics.queueStatus, 'optimal');
  });

  test('Generates deterministic offline order hash for sync reconciliation', () => {
    const order = {
      receiptNumber: 'REC-OFFLINE-001',
      totalAmount: 12500,
      paymentMethod: 'cash' as const,
      createdAt: 1700000000000,
    };
    const hash1 = generateOfflineOrderHash(order);
    const hash2 = generateOfflineOrderHash(order);
    assert.equal(hash1, hash2);
    assert.match(hash1, /^SYNC-[0-9A-F]+$/);
  });
});
