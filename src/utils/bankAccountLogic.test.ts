import { describe, it } from 'node:test';
import assert from 'node:assert';
import {
  isValidNubanNumber,
  resolveNubanAccountName,
  maskNuban,
  NIGERIAN_BANKS,
} from './bankAccountLogic.ts';

describe('NUBAN Resolution & Bank Account Logic', () => {
  it('validates 10-digit NUBAN numbers correctly', () => {
    assert.strictEqual(isValidNubanNumber('0802888990'), true);
    assert.strictEqual(isValidNubanNumber('0123456789'), true);
    assert.strictEqual(isValidNubanNumber('12345'), false);
    assert.strictEqual(isValidNubanNumber('08028889901'), false);
    assert.strictEqual(isValidNubanNumber(''), false);
  });

  it('rejects incomplete account numbers during resolution', () => {
    const res = resolveNubanAccountName('Moniepoint MFB', '12345');
    assert.strictEqual(res.verified, false);
    assert.strictEqual(res.accountName, '');
  });

  it('resolves verified account names when 10 digits are provided', () => {
    const res1 = resolveNubanAccountName('Moniepoint MFB', '0802888990', 'Elite Supermarket');
    assert.strictEqual(res1.verified, true);
    assert.ok(res1.accountName.includes('ELITE SUPERMARKET'));
    assert.strictEqual(res1.confidence, 100);

    const res2 = resolveNubanAccountName('GTBank', '0123456789', 'Mega Retail Ltd');
    assert.strictEqual(res2.verified, true);
    assert.ok(res2.accountName.includes('MEGA RETAIL LTD'));
  });

  it('masks NUBAN numbers properly for secure UI presentation', () => {
    assert.strictEqual(maskNuban('0802888990'), '0802••••90');
    assert.strictEqual(maskNuban('0123456789'), '0123••••89');
  });

  it('includes core Nigerian clearing banks in directory', () => {
    const bankNames = NIGERIAN_BANKS.map((b) => b.name);
    assert.ok(bankNames.some((n) => n.includes('Moniepoint')));
    assert.ok(bankNames.some((n) => n.includes('OPay')));
    assert.ok(bankNames.some((n) => n.includes('GTBank')));
    assert.ok(bankNames.some((n) => n.includes('Zenith')));
  });
});
