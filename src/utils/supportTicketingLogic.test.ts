import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  INITIAL_SUPPORT_TICKETS,
  appendTicketReply,
  buildWhatsAppSupportUrl,
  computeSupportQueueKpis,
  generateTicketCode,
  lookupTicketByCodeAndEmail,
} from './supportTicketingLogic';

describe('Support Channel & Ticketing Logic', () => {
  it('generates unique MB-YYYY-XXXX ticket codes without colliding with existing codes', () => {
    const code = generateTicketCode(['MB-2026-4819'], 2026);
    assert.match(code, /^MB-2026-\d{4}$/);
    assert.notEqual(code, 'MB-2026-4819');
  });

  it('builds a clean wa.me WhatsApp URL with encoded pre-filled message', () => {
    const url = buildWhatsAppSupportUrl('+234 800-000-0000', 'Hi MbiteOS Support, I need help with billing');
    assert.equal(
      url,
      'https://wa.me/2348000000000?text=Hi%20MbiteOS%20Support%2C%20I%20need%20help%20with%20billing'
    );
  });

  it('requires both Ticket ID and matching Email Address for lookup (prevents unauthorized snooping)', () => {
    const found = lookupTicketByCodeAndEmail(
      INITIAL_SUPPORT_TICKETS,
      'mb-2026-4819',
      'EMEKA@lagosretail.ng'
    );
    assert.ok(found);
    assert.equal(found?.ticketCode, 'MB-2026-4819');

    const wrongEmail = lookupTicketByCodeAndEmail(
      INITIAL_SUPPORT_TICKETS,
      'MB-2026-4819',
      'stranger@otherbusiness.com'
    );
    assert.equal(wrongEmail, null);
  });

  it('appends replies and automatically reopens Resolved tickets when customer replies', () => {
    const resolved = INITIAL_SUPPORT_TICKETS.find((t) => t.status === 'Resolved');
    assert.ok(resolved);

    const reopened = appendTicketReply(resolved!, {
      senderRole: 'customer',
      senderName: resolved!.requesterName,
      body: 'Actually one batch still shows pending.',
      nowIso: '2026-12-04T12:00:00.000Z',
    });

    assert.equal(reopened.status, 'Open');
    assert.equal(reopened.messages.length, resolved!.messages.length + 1);
    assert.equal(reopened.messages[reopened.messages.length - 1].body, 'Actually one batch still shows pending.');
  });

  it('computes accurate Support & Ticketing Queue KPI metrics', () => {
    const now = new Date('2026-12-04T12:00:00.000Z').getTime();
    const kpis = computeSupportQueueKpis(INITIAL_SUPPORT_TICKETS, now);
    assert.equal(kpis.openCount, 1);
    assert.equal(kpis.urgentOrBillingCount, 1);
    assert.equal(kpis.waitingOnCustomerCount, 1);
    assert.equal(kpis.resolved7dCount, 1);
  });
});
