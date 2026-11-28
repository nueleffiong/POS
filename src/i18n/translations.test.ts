import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TRANSLATIONS,
  UI_LANGUAGE_OPTIONS,
  TranslationKey,
  UiLanguage,
  buildReceiptDocumentLabels,
  isRtlLanguage,
  resolveEffectiveReceiptLanguage,
  translateKey,
} from './translations';

test('all 5 supported UI languages define every translation key with non-empty values', () => {
  const enKeys = Object.keys(TRANSLATIONS.en) as TranslationKey[];
  const langs: UiLanguage[] = ['en', 'fr', 'ar', 'es', 'pt'];
  assert.equal(UI_LANGUAGE_OPTIONS.length, 5);

  for (const lang of langs) {
    const dict = TRANSLATIONS[lang];
    assert.ok(dict, `Missing dictionary for ${lang}`);
    for (const key of enKeys) {
      const value = dict[key];
      assert.equal(typeof value, 'string', `Missing key ${key} in ${lang}`);
      assert.ok(value.trim().length > 0, `Empty translation for ${key} in ${lang}`);
    }
  }
});

test('isRtlLanguage returns true only for Arabic', () => {
  assert.equal(isRtlLanguage('ar'), true);
  assert.equal(isRtlLanguage('en'), false);
  assert.equal(isRtlLanguage('fr'), false);
  assert.equal(isRtlLanguage('es'), false);
  assert.equal(isRtlLanguage('pt'), false);
});

test('resolveEffectiveReceiptLanguage honors match_ui and explicit overrides', () => {
  assert.equal(resolveEffectiveReceiptLanguage('match_ui', 'fr'), 'fr');
  assert.equal(resolveEffectiveReceiptLanguage('match_ui', 'ar'), 'ar');
  assert.equal(resolveEffectiveReceiptLanguage('en_ar_bilingual', 'en'), 'en_ar_bilingual');
  assert.equal(resolveEffectiveReceiptLanguage('es', 'pt'), 'es');
});

test('buildReceiptDocumentLabels renders English + Arabic bilingual headers cleanly', () => {
  const labels = buildReceiptDocumentLabels({
    receiptLanguage: 'en_ar_bilingual',
    uiLanguage: 'en',
    customTaxLabel: 'VAT',
  });

  assert.equal(labels.isBilingualEnAr, true);
  assert.equal(labels.officialReceipt, 'OFFICIAL RECEIPT / إيصال رسمي');
  assert.equal(labels.proformaQuote, 'PROFORMA QUOTE / عرض سعر أولي');
  assert.equal(labels.waybill, 'WAYBILL / بوليصة شحن');
  assert.equal(labels.subtotal, 'Subtotal / المجموع الفرعي');
  assert.equal(labels.tax, 'VAT / ضريبة القيمة المضافة');
  assert.equal(labels.totalPaid, 'Total Paid / الإجمالي المدفوع');
  assert.equal(labels.balanceDue, 'Balance Due / الرصيد المستحق');
});

test('translateKey returns localized Shift & POS labels across languages', () => {
  assert.equal(translateKey('en', 'pos.startShift'), 'Start Shift');
  assert.equal(translateKey('en', 'pos.endShiftCountCash'), 'End Shift & Count Cash');
  assert.equal(translateKey('fr', 'pos.startShift'), 'Ouvrir la Caisse');
  assert.equal(translateKey('ar', 'pos.startShift'), 'بدء الوردية');
  assert.equal(translateKey('es', 'pos.startShift'), 'Iniciar Turno');
  assert.equal(translateKey('pt', 'pos.startShift'), 'Iniciar Turno');
});
