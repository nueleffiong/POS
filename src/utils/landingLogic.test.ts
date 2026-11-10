import { describe, it } from 'node:test';
import assert from 'node:assert';
import {
  TELEMETRY_RAILS,
  buildTerminalSimulation,
  generateHMAC512Preview,
  INDUSTRY_MODES,
  REGIONAL_PAYMENT_RAILS,
  LANDING_FAQS,
  generateSoftwareApplicationSchema,
  generateFAQPageSchema,
} from './landingLogic';

describe('PaySyncOS Landing Page & Knowledge Hub Logic Tests', () => {
  it('TELEMETRY_RAILS covers key African rails with valid latency and uptime', () => {
    assert.strictEqual(TELEMETRY_RAILS.length >= 5, true);
    const railIds = TELEMETRY_RAILS.map((r) => r.id);
    assert.strictEqual(railIds.includes('nibss-monnify'), true);
    assert.strictEqual(railIds.includes('opay-pos'), true);
    assert.strictEqual(railIds.includes('squad-gtco'), true);
    assert.strictEqual(railIds.includes('safaricom-mpesa'), true);
    assert.strictEqual(railIds.includes('mtn-momo'), true);

    for (const rail of TELEMETRY_RAILS) {
      assert.strictEqual(rail.latencyMs > 0, true);
      assert.strictEqual(rail.uptime.includes('%'), true);
    }
  });

  it('buildTerminalSimulation creates valid verification payload with spoken text and HMAC', () => {
    const sim = buildTerminalSimulation(28500, 'MP-8839201');
    assert.strictEqual(sim.amount, 28500);
    assert.strictEqual(sim.terminalId, 'MP-8839201');
    assert.strictEqual(sim.spokenText, 'Payment confirmed. 28,500 Naira received');
    assert.strictEqual(sim.hmacSignature.startsWith('sha512_live_'), true);
    assert.strictEqual(sim.cardPanMasked.includes('**'), true);
    assert.strictEqual(sim.authCode.startsWith('AUTH-'), true);
    assert.strictEqual(sim.latencyMs < 300, true);
  });

  it('generateHMAC512Preview produces deterministic hash', () => {
    const hash1 = generateHMAC512Preview('test-payload-1');
    const hash2 = generateHMAC512Preview('test-payload-1');
    const hash3 = generateHMAC512Preview('test-payload-2');
    assert.strictEqual(hash1, hash2);
    assert.notStrictEqual(hash1, hash3);
  });

  it('INDUSTRY_MODES configures Retail, QSR, and Pharmacy modes accurately', () => {
    assert.strictEqual(!!INDUSTRY_MODES.retail, true);
    assert.strictEqual(!!INDUSTRY_MODES.qsr, true);
    assert.strictEqual(!!INDUSTRY_MODES.pharmacy, true);

    // QSR mode must contain dual-queue and commissary features
    const qsr = INDUSTRY_MODES.qsr;
    assert.strictEqual(qsr.features.some((f) => f.includes('Dual-Queue')), true);
    assert.strictEqual(qsr.features.some((f) => f.includes('Kitchen Display System')), true);

    // Pharmacy mode must contain FEFO and cashier shift reconciliation
    const pharma = INDUSTRY_MODES.pharmacy;
    assert.strictEqual(pharma.features.some((f) => f.includes('FEFO')), true);
    assert.strictEqual(pharma.sampleItems.length >= 3, true);
  });

  it('REGIONAL_PAYMENT_RAILS covers Nigeria, Kenya, and Ghana', () => {
    assert.strictEqual(REGIONAL_PAYMENT_RAILS.length, 3);
    const countries = REGIONAL_PAYMENT_RAILS.map((r) => r.country);
    assert.deepStrictEqual(countries, ['Nigeria', 'Kenya', 'Ghana']);
  });

  it('LANDING_FAQS contains the required 6 AEO questions with detailed answers', () => {
    assert.strictEqual(LANDING_FAQS.length, 6);
    const questions = LANDING_FAQS.map((q) => q.question);
    assert.strictEqual(questions.some((q) => q.includes('fake bank alerts')), true);
    assert.strictEqual(questions.some((q) => q.includes('bank balance or profit margins')), true);
    assert.strictEqual(questions.some((q) => q.includes('payment gateways and mobile money')), true);
    assert.strictEqual(questions.some((q) => q.includes('internet provider (ISP) blackouts')), true);
    assert.strictEqual(questions.some((q) => q.includes('physical POS hardware terminals')), true);
    assert.strictEqual(questions.some((q) => q.includes('Merchant Cash Advance')), true);
  });

  it('generateSoftwareApplicationSchema produces valid JSON-LD structure', () => {
    const schema = generateSoftwareApplicationSchema();
    assert.strictEqual(schema['@type'], 'SoftwareApplication');
    assert.strictEqual(schema.name, 'PaySyncOS');
    assert.strictEqual(schema['@context'], 'https://schema.org');
  });

  it('generateFAQPageSchema converts FAQs into valid Schema.org FAQPage', () => {
    const schema = generateFAQPageSchema();
    assert.strictEqual(schema['@type'], 'FAQPage');
    assert.strictEqual(schema.mainEntity.length, 6);
    assert.strictEqual(schema.mainEntity[0]['@type'], 'Question');
    assert.strictEqual(schema.mainEntity[0].acceptedAnswer['@type'], 'Answer');
  });

  it('getCfoResponse returns accurate financial insights for WhatsApp CFO simulation', async () => {
    const { getCfoResponse, CFO_SAMPLE_QUERIES } = await import('./landingLogic');
    assert.strictEqual(CFO_SAMPLE_QUERIES.length >= 4, true);

    const netProfitRes = getCfoResponse('What was my net profit today after gateway fees?');
    assert.strictEqual(netProfitRes.response.includes('₦312,450'), true);
    assert.strictEqual(netProfitRes.metrics?.length, 4);

    const ikejaRes = getCfoResponse('How much did Ikeja branch make today vs last Friday?');
    assert.strictEqual(ikejaRes.response.includes('₦684,200'), true);
    assert.strictEqual(ikejaRes.response.includes('+14.2%'), true);

    const shortageRes = getCfoResponse('Did we have any cashier till shortages?');
    assert.strictEqual(shortageRes.response.includes('-₦7,500'), true);
  });

  it('HERO_SAMPLE_KDS_ORDERS contains dual-queue Takeaway and Dine-In tokens', async () => {
    const { HERO_SAMPLE_KDS_ORDERS } = await import('./landingLogic');
    assert.strictEqual(HERO_SAMPLE_KDS_ORDERS.length >= 3, true);
    assert.strictEqual(HERO_SAMPLE_KDS_ORDERS.some((o) => o.type === 'TAKEAWAY'), true);
    assert.strictEqual(HERO_SAMPLE_KDS_ORDERS.some((o) => o.type === 'DINE-IN'), true);
    assert.strictEqual(HERO_SAMPLE_KDS_ORDERS[0].token.startsWith('#TK-'), true);
  });
});
