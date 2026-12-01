import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ONBOARDING_BUSINESS_TYPES,
  buildRegionalPreviewSummary,
  convertUsdToLocalRetailPrice,
  generateIndustrySampleCatalog,
  buildIndustryCsvTemplate,
  parseCsvTextToOnboardingRows,
  validateOnboardingStep,
  buildProductsFromQuickAdd,
  type OnboardingDraftState,
} from './onboardingLogic';

test('ONBOARDING_BUSINESS_TYPES lists all 9 business types with top 4 flagship trades first', () => {
  assert.equal(ONBOARDING_BUSINESS_TYPES.length, 9);
  assert.deepEqual(
    ONBOARDING_BUSINESS_TYPES.slice(0, 4).map((b) => b.id),
    ['solar_energy', 'wholesale_fmcg', 'liquor_drinks', 'hardware_building']
  );
  for (const cfg of ONBOARDING_BUSINESS_TYPES) {
    assert.equal(cfg.enabledAutomatically.length, 3);
    assert.equal(cfg.categories.length, 2);
  }
});

test('buildRegionalPreviewSummary produces exact live regional preview strip for UK, US, UAE, Japan', () => {
  const uk = buildRegionalPreviewSummary('GB');
  assert.match(uk.formattedLine, /^Currency: GBP \(£\) · Tax: VAT \(20%, Inclusive\) · Paper: A4 · Payments:/);

  const us = buildRegionalPreviewSummary('US');
  assert.match(us.formattedLine, /^Currency: USD \(\$\) · Tax: Sales Tax/);
  assert.match(us.formattedLine, /Paper: LETTER/);

  const ae = buildRegionalPreviewSummary('AE');
  assert.match(ae.formattedLine, /^Currency: AED \(/);
  assert.match(ae.formattedLine, /VAT \(5%/);

  const jpOverride = buildRegionalPreviewSummary('GB', 'JPY');
  assert.match(jpOverride.formattedLine, /^Currency: JPY \(¥\)/);
});

test('generateIndustrySampleCatalog seeds 6-8 clean industry-matched products & 2 suppliers with zero cross-industry contamination', () => {
  const forbiddenCrossTokens = ['indomie', 'peak milk', 'amoxicillin', 'golden penny', 'nafdac'];

  for (const cfg of ONBOARDING_BUSINESS_TYPES) {
    const sample = generateIndustrySampleCatalog({
      businessType: cfg.id,
      businessId: `biz-test-${cfg.id}`,
      branchId: `br-test-${cfg.id}`,
      currencyCode: 'GBP',
      countryIso2: 'GB',
    });

    assert.ok(
      sample.products.length >= 6 && sample.products.length <= 8,
      `${cfg.id} should have 6-8 sample products, got ${sample.products.length}`
    );
    assert.equal(sample.suppliers.length, 2);
    assert.equal(sample.categories.length, 2);

    for (const p of sample.products) {
      assert.equal(p.businessId, `biz-test-${cfg.id}`);
      assert.equal(p.isSampleData, true);
      assert.ok(p.sellingPrice > 0);
      assert.ok(p.costPrice > 0 && p.costPrice < p.sellingPrice);
      assert.equal(p.branchStock?.[`br-test-${cfg.id}`], p.stock);

      const lowerName = p.name.toLowerCase();
      for (const token of forbiddenCrossTokens) {
        assert.equal(
          lowerName.includes(token),
          false,
          `Cross-industry contamination detected in ${cfg.id}: ${p.name}`
        );
      }
    }
  }

  // Verify Solar & Energy specifics
  const solarUk = generateIndustrySampleCatalog({
    businessType: 'solar_energy',
    businessId: 'biz-solar-uk',
    branchId: 'br-mcr',
    currencyCode: 'GBP',
    countryIso2: 'GB',
  });
  assert.ok(solarUk.products.some((p) => p.name.toLowerCase().includes('inverter')));
  assert.ok(solarUk.products.some((p) => p.requiresSerialTracking && (p.deviceUnits?.length || 0) > 0));
  assert.ok(solarUk.products.some((p) => p.allowDecimalQty));

  // Verify US Liquor minAge is 21, UK is 18
  const liquorUs = generateIndustrySampleCatalog({
    businessType: 'liquor_drinks',
    businessId: 'biz-liq-us',
    branchId: 'br-nyc',
    currencyCode: 'USD',
    countryIso2: 'US',
  });
  const ageRestrictedUs = liquorUs.products.find((p) => p.ageRestricted);
  assert.equal(ageRestrictedUs?.minAgeRequired, 21);

  const liquorGb = generateIndustrySampleCatalog({
    businessType: 'liquor_drinks',
    businessId: 'biz-liq-gb',
    branchId: 'br-ldn',
    currencyCode: 'GBP',
    countryIso2: 'GB',
  });
  const ageRestrictedGb = liquorGb.products.find((p) => p.ageRestricted);
  assert.equal(ageRestrictedGb?.minAgeRequired, 18);
});

test('convertUsdToLocalRetailPrice scales cleanly for 0-decimal (JPY), 2-decimal (GBP/NGN), and 3-decimal (KWD)', () => {
  const jpy = convertUsdToLocalRetailPrice(100, 'JPY');
  assert.equal(Number.isInteger(jpy), true);
  assert.ok(jpy > 5000);

  const gbp = convertUsdToLocalRetailPrice(100, 'GBP');
  assert.ok(gbp > 40 && gbp < 150);

  const kwd = convertUsdToLocalRetailPrice(10, 'KWD');
  assert.ok(kwd > 1 && kwd < 10);
});

test('CSV template builder & parser round-trips cleanly and strips formula injection prefixes', () => {
  const { filename, csvContent } = buildIndustryCsvTemplate('solar_energy', 'GBP');
  assert.equal(filename, 'mbiteos-solar-energy-template.csv');

  const parsed = parseCsvTextToOnboardingRows(csvContent, 'Inverters & Batteries');
  assert.equal(parsed.length, 3);
  assert.ok(parsed[0].name.toLowerCase().includes('inverter'));
  assert.ok(parsed[0].sellingPrice > 0);
  assert.equal(parsed[0].requiresSerialTracking, true);

  // Formula injection sanitization
  const maliciousCsv = `SKU,Product Name,Category,Selling Price,Cost Price,Opening Stock,Unit\n=CMD1,=HYPERLINK("bad"),Tools,45,30,10,Unit`;
  const safeRows = parseCsvTextToOnboardingRows(maliciousCsv, 'Tools');
  assert.equal(safeRows.length, 1);
  assert.equal(safeRows[0].sku.startsWith('='), false);
  assert.equal(safeRows[0].name.startsWith('='), false);
});

test('validateOnboardingStep validates Step 3 details and Step 4 paths cleanly', () => {
  const baseDraft: OnboardingDraftState = {
    countryCode: 'GB',
    currencyCode: 'GBP',
    uiLanguage: 'en',
    businessType: 'solar_energy',
    businessName: '',
    branchName: 'Main Branch',
    branchAddress: '',
    businessPhone: '',
    taxEnabled: true,
    taxLabel: 'VAT',
    taxRatePercent: 20,
    taxMode: 'inclusive',
    taxRegistrationNumber: '',
    inventoryStartPath: 'quick_add',
    quickProducts: [
      { id: 'q1', name: '', sellingPrice: '', costPrice: '', openingStock: '10', featureEnabled: true },
    ],
    importedProducts: [],
  };

  const step3Errs = validateOnboardingStep(3, baseDraft);
  assert.ok(step3Errs.businessName);
  assert.ok(step3Errs.branchAddress);
  assert.ok(step3Errs.businessPhone);

  const step4Errs = validateOnboardingStep(4, baseDraft);
  assert.ok(step4Errs.quickProducts);

  const validSample = validateOnboardingStep(4, {
    ...baseDraft,
    inventoryStartPath: 'sample_data',
  });
  assert.deepEqual(validSample, {});

  const built = buildProductsFromQuickAdd({
    drafts: [
      {
        id: 'q1',
        name: '5kVA Hybrid Inverter',
        sellingPrice: '599',
        costPrice: '450',
        openingStock: '5',
        featureEnabled: true,
      },
    ],
    businessType: 'solar_energy',
    businessId: 'biz-new',
    branchId: 'br-main',
    countryIso2: 'GB',
  });
  assert.equal(built.length, 1);
  assert.equal(built[0].requiresSerialTracking, true);
  assert.equal(built[0].deviceUnits?.length, 5);
  assert.equal(built[0].branchStock?.['br-main'], 5);
});
