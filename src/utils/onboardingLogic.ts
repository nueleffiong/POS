import {
  getCountryByIso2,
  getCurrencyByCode,
  type GlobalCountryEntry,
  type GlobalCurrencyEntry,
} from '../data/globalLocaleRegistry';
import type {
  BusinessVerticalType,
  DeviceSerialUnit,
  Product,
  Supplier,
  UiLanguageCode,
} from '../types/paysync';
import { getDefaultMinAgeForCountry } from './globalCommercialLogic';

export type OnboardingQuickToggleKey = 'serial' | 'pack' | 'decimal' | 'expiry' | 'none';

export interface OnboardingBusinessTypeConfig {
  id: BusinessVerticalType;
  label: string;
  shortTagline: string;
  flagship: boolean;
  enabledAutomatically: [string, string, string];
  quickAddFeature: {
    key: OnboardingQuickToggleKey;
    label: string;
    hint: string;
    defaultBulkLabel?: string;
    defaultUnitsPerBulk?: number;
    defaultBaseUnit?: string;
  };
  categories: [string, string];
  brands: string[];
}

export const ONBOARDING_BUSINESS_TYPES: OnboardingBusinessTypeConfig[] = [
  {
    id: 'solar_energy',
    label: 'Solar & Energy Dealers',
    shortTagline: 'Inverters, lithium batteries, panels & installer kits',
    flagship: true,
    enabledAutomatically: [
      'Inverter & battery serial tracking',
      'Multi-year warranty slips on receipts',
      'Proforma quotes & installer wholesale tiers',
    ],
    quickAddFeature: {
      key: 'serial',
      label: 'Serial Tracked',
      hint: 'Capture unit serial numbers at restock and checkout',
      defaultBaseUnit: 'Unit',
    },
    categories: ['Inverters & Batteries', 'Solar Panels & Wiring'],
    brands: ['Deye', 'Victron Energy', 'Jinko Solar', 'Pylontech'],
  },
  {
    id: 'wholesale_fmcg',
    label: 'Wholesale & FMCG Distributors',
    shortTagline: 'Bulk cartons, trade price tiers & distributor depots',
    flagship: true,
    enabledAutomatically: [
      'Carton-to-unit shared stock pool',
      'Retail & wholesale trade price tiers',
      'Customer credit limits & distributor ledgers',
    ],
    quickAddFeature: {
      key: 'pack',
      label: 'Pack / Carton Pool',
      hint: 'Sell full cartons and individual units from one balance',
      defaultBaseUnit: 'Pack',
      defaultBulkLabel: 'Carton',
      defaultUnitsPerBulk: 12,
    },
    categories: ['Beverages & Pantry Bulk', 'Household Essentials'],
    brands: ['Summit Foods', 'Harbor Mills', 'ClearSpring', 'PrimePack'],
  },
  {
    id: 'liquor_drinks',
    label: 'Liquor & Drinks Stores',
    shortTagline: 'Spirits, wine, beer crates & lounge trade supply',
    flagship: true,
    enabledAutomatically: [
      'Crate-to-bottle stock pool',
      'Event & lounge wholesale pricing',
      'Age-restricted ID verification prompts',
    ],
    quickAddFeature: {
      key: 'pack',
      label: 'Crate / Pack Pool',
      hint: 'Auto-convert full crates or cases into single bottles',
      defaultBaseUnit: 'Bottle',
      defaultBulkLabel: 'Crate',
      defaultUnitsPerBulk: 12,
    },
    categories: ['Spirits & Wine', 'Beer, Cider & Mixers'],
    brands: ['Highland Reserve', 'Botanica Spirits', 'NorthStar Brewing', 'Vino Terra'],
  },
  {
    id: 'hardware_building',
    label: 'Hardware & Building Materials',
    shortTagline: 'Cement, timber, cables, plumbing & contractor tools',
    flagship: true,
    enabledAutomatically: [
      'Decimal lengths & weights (m / kg)',
      'Pallet, roll & bag unit conversions',
      'Contractor proforma quotes & waybills',
    ],
    quickAddFeature: {
      key: 'decimal',
      label: 'Decimal Qty (m / kg)',
      hint: 'Sell fractional lengths, wire runs, or weights cleanly',
      defaultBaseUnit: 'Meter',
      defaultBulkLabel: 'Roll',
      defaultUnitsPerBulk: 100,
    },
    categories: ['Building & Structural', 'Tools, Electrical & Plumbing'],
    brands: ['TitanBuild', 'ProCraft Tools', 'VoltLine', 'AquaPipe'],
  },
  {
    id: 'supermarket',
    label: 'Supermarket & Grocery',
    shortTagline: 'Fast barcode lanes, daily pantry goods & fresh shelves',
    flagship: false,
    enabledAutomatically: [
      'Fast barcode scanning checkout',
      'Expiry date monitoring & shelf alerts',
      'Pack & single-unit conversion',
    ],
    quickAddFeature: {
      key: 'pack',
      label: 'Pack / Case Pool',
      hint: 'Sell full packs or individual shelf items together',
      defaultBaseUnit: 'Unit',
      defaultBulkLabel: 'Case',
      defaultUnitsPerBulk: 12,
    },
    categories: ['Pantry & Fresh Goods', 'Drinks & Home Care'],
    brands: ['GreenValley', 'PureHarvest', 'DailyFresh', 'CleanHome'],
  },
  {
    id: 'pharmacy',
    label: 'Pharmacy & Wellness',
    shortTagline: 'OTC health care, supplements, batches & expiry safety',
    flagship: false,
    enabledAutomatically: [
      'Batch number & expiry date alerts',
      'Dosage & prescription notes on receipts',
      'Expired batch lockout warnings',
    ],
    quickAddFeature: {
      key: 'expiry',
      label: 'Track Expiry Date',
      hint: 'Automatically flag products approaching shelf expiry',
      defaultBaseUnit: 'Pack',
    },
    categories: ['OTC & Clinical Care', 'Vitamins & Wellness'],
    brands: ['MediCare Plus', 'VitaCore', 'DermaShield', 'BioCalm'],
  },
  {
    id: 'phones_and_gadgets',
    label: 'Phones, Gadgets & Electronics',
    shortTagline: 'Smartphones, laptops, audio & IMEI warranty tracking',
    flagship: false,
    enabledAutomatically: [
      'IMEI & serial number capture',
      'Device warranty slips on receipts',
      'Unit-level high-value audit trail',
    ],
    quickAddFeature: {
      key: 'serial',
      label: 'IMEI / Serial Tracked',
      hint: 'Record device IMEI or serial numbers at restock and sale',
      defaultBaseUnit: 'Device',
    },
    categories: ['Smartphones & Tablets', 'Audio, Power & Accessories'],
    brands: ['Apple', 'Samsung', 'Anker', 'Sony'],
  },
  {
    id: 'boutique',
    label: 'Fashion & Boutique',
    shortTagline: 'Apparel, footwear, accessories & VIP loyalty',
    flagship: false,
    enabledAutomatically: [
      'Size & color variant organization',
      'VIP loyalty points & branded gift receipts',
      'Easy exchanges & store credit balances',
    ],
    quickAddFeature: {
      key: 'none',
      label: 'Standard Retail Item',
      hint: 'Ready for tags, variants, and gift receipts',
      defaultBaseUnit: 'Piece',
    },
    categories: ['Apparel & Outerwear', 'Footwear & Accessories'],
    brands: ['Atelier Nord', 'Maison Vero', 'Solis Studio', 'Loom & Co'],
  },
  {
    id: 'general_retail',
    label: 'General Retail',
    shortTagline: 'Everyday shop POS, stock alerts & multi-branch control',
    flagship: false,
    enabledAutomatically: [
      'Fast barcode & quick-search checkout',
      'Automated low-stock reorder alerts',
      'Multi-branch stock & shift tracking',
    ],
    quickAddFeature: {
      key: 'pack',
      label: 'Pack / Multi-Unit',
      hint: 'Optional bulk carton & single-unit conversion',
      defaultBaseUnit: 'Unit',
      defaultBulkLabel: 'Box',
      defaultUnitsPerBulk: 10,
    },
    categories: ['Everyday Essentials', 'Featured Merchandise'],
    brands: ['Nordic Goods', 'Everyday Co', 'Studio Line', 'Select Home'],
  },
];

export function getOnboardingBusinessTypeConfig(
  businessType: BusinessVerticalType
): OnboardingBusinessTypeConfig {
  return (
    ONBOARDING_BUSINESS_TYPES.find((item) => item.id === businessType) ||
    ONBOARDING_BUSINESS_TYPES[ONBOARDING_BUSINESS_TYPES.length - 1]
  );
}

export interface RegionalPreviewSummary {
  country: GlobalCountryEntry;
  currency: GlobalCurrencyEntry;
  taxSummary: string;
  paymentsSummary: string;
  formattedLine: string;
}

export function buildRegionalPreviewSummary(
  countryIso2: string,
  currencyCode?: string
): RegionalPreviewSummary {
  const country = getCountryByIso2(countryIso2);
  const currency = getCurrencyByCode(currencyCode || country.defaultCurrency);
  const modeLabel = country.defaultTaxMode === 'inclusive' ? 'Inclusive' : 'Exclusive';
  const taxSummary =
    country.defaultTaxRate > 0
      ? `${country.taxLabel} (${country.defaultTaxRate}%, ${modeLabel})`
      : `${country.taxLabel} (0%)`;
  const paymentList =
    country.localPaymentLabels && country.localPaymentLabels.length > 0
      ? country.localPaymentLabels.slice(0, 3)
      : ['Cash', 'Card / Tap-to-Pay', 'Bank Transfer'];
  const paymentsSummary = paymentList.join(', ');
  const formattedLine = `Currency: ${currency.code} (${currency.symbol}) · Tax: ${taxSummary} · Paper: ${country.paperSize} · Payments: ${paymentsSummary}`;
  return {
    country,
    currency,
    taxSummary,
    paymentsSummary,
    formattedLine,
  };
}

export function convertUsdToLocalRetailPrice(
  usdAmount: number,
  currencyCode: string
): number {
  const currency = getCurrencyByCode(currencyCode);
  const raw = Math.max(0.01, usdAmount) * (currency.usdRate || 1);

  if (currency.decimals === 0) {
    if (raw >= 50000) return Math.round(raw / 500) * 500;
    if (raw >= 5000) return Math.round(raw / 100) * 100;
    if (raw >= 500) return Math.round(raw / 50) * 50;
    if (raw >= 50) return Math.round(raw / 10) * 10;
    return Math.max(1, Math.round(raw));
  }

  if (currency.usdRate >= 50) {
    if (raw >= 100000) return Math.round(raw / 1000) * 1000;
    if (raw >= 10000) return Math.round(raw / 500) * 500;
    if (raw >= 1000) return Math.round(raw / 100) * 100;
    if (raw >= 100) return Math.round(raw / 10) * 10;
    return Number(raw.toFixed(2));
  }

  if (currency.decimals === 3) {
    if (raw >= 50) return Number(Math.round(raw).toFixed(3));
    return Number((Math.round(raw * 4) / 4).toFixed(3));
  }

  if (raw >= 100) {
    return Math.round(raw);
  }
  if (raw >= 20) {
    return Number((Math.round(raw * 2) / 2).toFixed(2));
  }
  if (raw >= 5) {
    return Number((Math.round(raw * 4) / 4).toFixed(2));
  }
  return Number(Math.max(0.05, Math.round(raw * 20) / 20).toFixed(2));
}

interface SampleProductTemplate {
  skuSuffix: string;
  name: string;
  categoryIndex: 0 | 1;
  brandIndex: number;
  usdPrice: number;
  costRatio: number;
  stock: number;
  reorderLevel: number;
  baseUnitLabel: string;
  bulkUnitLabel?: string;
  unitsPerBulk?: number;
  allowDecimalQty?: boolean;
  requiresSerialTracking?: boolean;
  warrantyMonths?: number;
  ageRestricted?: boolean;
  expiryMonthsFromNow?: number;
}

const SAMPLE_TEMPLATES_BY_TYPE: Record<BusinessVerticalType, SampleProductTemplate[]> = {
  solar_energy: [
    {
      skuSuffix: 'INV-5K',
      name: '5kVA Hybrid Solar Inverter (48V MPPT)',
      categoryIndex: 0,
      brandIndex: 0,
      usdPrice: 680,
      costRatio: 0.78,
      stock: 8,
      reorderLevel: 3,
      baseUnitLabel: 'Unit',
      requiresSerialTracking: true,
      warrantyMonths: 24,
    },
    {
      skuSuffix: 'BAT-200',
      name: '48V 200Ah LiFePO4 Lithium Battery Wall',
      categoryIndex: 0,
      brandIndex: 3,
      usdPrice: 1290,
      costRatio: 0.8,
      stock: 6,
      reorderLevel: 2,
      baseUnitLabel: 'Unit',
      requiresSerialTracking: true,
      warrantyMonths: 60,
    },
    {
      skuSuffix: 'PNL-550',
      name: '550W Monocrystalline Half-Cut Solar Panel',
      categoryIndex: 1,
      brandIndex: 2,
      usdPrice: 135,
      costRatio: 0.76,
      stock: 36,
      reorderLevel: 10,
      baseUnitLabel: 'Panel',
      bulkUnitLabel: 'Pallet',
      unitsPerBulk: 10,
      warrantyMonths: 120,
    },
    {
      skuSuffix: 'CTRL-60',
      name: '60A Smart MPPT Solar Charge Controller',
      categoryIndex: 0,
      brandIndex: 1,
      usdPrice: 115,
      costRatio: 0.72,
      stock: 14,
      reorderLevel: 4,
      baseUnitLabel: 'Unit',
      requiresSerialTracking: true,
      warrantyMonths: 24,
    },
    {
      skuSuffix: 'CBL-6MM',
      name: '6mm Twin-Core UV DC Solar Cable',
      categoryIndex: 1,
      brandIndex: 1,
      usdPrice: 2.8,
      costRatio: 0.65,
      stock: 250,
      reorderLevel: 50,
      baseUnitLabel: 'Meter',
      bulkUnitLabel: 'Roll',
      unitsPerBulk: 100,
      allowDecimalQty: true,
    },
    {
      skuSuffix: 'KIT-HOME',
      name: '3kVA Home Backup Solar Starter Kit',
      categoryIndex: 0,
      brandIndex: 0,
      usdPrice: 1150,
      costRatio: 0.79,
      stock: 5,
      reorderLevel: 2,
      baseUnitLabel: 'Kit',
      requiresSerialTracking: true,
      warrantyMonths: 24,
    },
    {
      skuSuffix: 'SPD-DC',
      name: 'DC Surge Protector & Breaker Combiner Box',
      categoryIndex: 1,
      brandIndex: 2,
      usdPrice: 54,
      costRatio: 0.68,
      stock: 18,
      reorderLevel: 5,
      baseUnitLabel: 'Unit',
      warrantyMonths: 12,
    },
  ],
  wholesale_fmcg: [
    {
      skuSuffix: 'WTR-24',
      name: 'ClearSpring Still Mineral Water 500ml',
      categoryIndex: 0,
      brandIndex: 2,
      usdPrice: 0.45,
      costRatio: 0.72,
      stock: 480,
      reorderLevel: 96,
      baseUnitLabel: 'Bottle',
      bulkUnitLabel: 'Carton',
      unitsPerBulk: 24,
      expiryMonthsFromNow: 14,
    },
    {
      skuSuffix: 'RICE-10',
      name: 'Harbor Mills Long Grain Parboiled Rice 5kg',
      categoryIndex: 0,
      brandIndex: 1,
      usdPrice: 7.5,
      costRatio: 0.82,
      stock: 120,
      reorderLevel: 25,
      baseUnitLabel: 'Bag',
      bulkUnitLabel: 'Bale',
      unitsPerBulk: 10,
      expiryMonthsFromNow: 18,
    },
    {
      skuSuffix: 'OIL-2L',
      name: 'Summit Pure Sunflower Cooking Oil 2L',
      categoryIndex: 0,
      brandIndex: 0,
      usdPrice: 4.8,
      costRatio: 0.79,
      stock: 144,
      reorderLevel: 24,
      baseUnitLabel: 'Bottle',
      bulkUnitLabel: 'Carton',
      unitsPerBulk: 6,
      expiryMonthsFromNow: 12,
    },
    {
      skuSuffix: 'JUICE-1L',
      name: 'Summit 100% Pressed Orange Juice 1L',
      categoryIndex: 0,
      brandIndex: 0,
      usdPrice: 2.2,
      costRatio: 0.74,
      stock: 180,
      reorderLevel: 36,
      baseUnitLabel: 'Pack',
      bulkUnitLabel: 'Carton',
      unitsPerBulk: 12,
      expiryMonthsFromNow: 8,
    },
    {
      skuSuffix: 'DET-2KG',
      name: 'PrimePack High-Efficiency Laundry Powder 2kg',
      categoryIndex: 1,
      brandIndex: 3,
      usdPrice: 5.5,
      costRatio: 0.75,
      stock: 96,
      reorderLevel: 18,
      baseUnitLabel: 'Pack',
      bulkUnitLabel: 'Carton',
      unitsPerBulk: 8,
    },
    {
      skuSuffix: 'TISS-12',
      name: 'PrimePack 3-Ply Soft Tissue Rolls (Pack of 4)',
      categoryIndex: 1,
      brandIndex: 3,
      usdPrice: 2.4,
      costRatio: 0.7,
      stock: 200,
      reorderLevel: 40,
      baseUnitLabel: 'Pack',
      bulkUnitLabel: 'Bale',
      unitsPerBulk: 12,
    },
    {
      skuSuffix: 'FLR-2KG',
      name: 'Harbor Mills All-Purpose Baking Flour 2kg',
      categoryIndex: 0,
      brandIndex: 1,
      usdPrice: 2.8,
      costRatio: 0.77,
      stock: 160,
      reorderLevel: 30,
      baseUnitLabel: 'Pack',
      bulkUnitLabel: 'Carton',
      unitsPerBulk: 10,
      expiryMonthsFromNow: 10,
    },
  ],
  liquor_drinks: [
    {
      skuSuffix: 'WHK-12Y',
      name: 'Highland Reserve 12-Year Single Malt Whisky 70cl',
      categoryIndex: 0,
      brandIndex: 0,
      usdPrice: 46,
      costRatio: 0.74,
      stock: 36,
      reorderLevel: 8,
      baseUnitLabel: 'Bottle',
      bulkUnitLabel: 'Case',
      unitsPerBulk: 6,
      ageRestricted: true,
    },
    {
      skuSuffix: 'GIN-70',
      name: 'Botanica Dry Craft Gin 700ml',
      categoryIndex: 0,
      brandIndex: 1,
      usdPrice: 32,
      costRatio: 0.72,
      stock: 42,
      reorderLevel: 10,
      baseUnitLabel: 'Bottle',
      bulkUnitLabel: 'Case',
      unitsPerBulk: 6,
      ageRestricted: true,
    },
    {
      skuSuffix: 'WINE-CB',
      name: 'Vino Terra Reserve Cabernet Sauvignon 750ml',
      categoryIndex: 0,
      brandIndex: 3,
      usdPrice: 18,
      costRatio: 0.7,
      stock: 60,
      reorderLevel: 12,
      baseUnitLabel: 'Bottle',
      bulkUnitLabel: 'Case',
      unitsPerBulk: 12,
      ageRestricted: true,
    },
    {
      skuSuffix: 'LGR-330',
      name: 'NorthStar Crisp Pilsner Lager 330ml',
      categoryIndex: 1,
      brandIndex: 2,
      usdPrice: 2.2,
      costRatio: 0.71,
      stock: 288,
      reorderLevel: 48,
      baseUnitLabel: 'Bottle',
      bulkUnitLabel: 'Crate',
      unitsPerBulk: 24,
      ageRestricted: true,
      expiryMonthsFromNow: 9,
    },
    {
      skuSuffix: 'PRSC-75',
      name: 'Vino Terra Extra Dry Prosecco 750ml',
      categoryIndex: 0,
      brandIndex: 3,
      usdPrice: 16,
      costRatio: 0.69,
      stock: 48,
      reorderLevel: 12,
      baseUnitLabel: 'Bottle',
      bulkUnitLabel: 'Case',
      unitsPerBulk: 6,
      ageRestricted: true,
    },
    {
      skuSuffix: 'VOD-70',
      name: 'Botanica Triple-Distilled Pure Vodka 700ml',
      categoryIndex: 0,
      brandIndex: 1,
      usdPrice: 24,
      costRatio: 0.71,
      stock: 48,
      reorderLevel: 10,
      baseUnitLabel: 'Bottle',
      bulkUnitLabel: 'Case',
      unitsPerBulk: 12,
      ageRestricted: true,
    },
    {
      skuSuffix: 'TNC-200',
      name: 'Indian Botanical Tonic Water 200ml',
      categoryIndex: 1,
      brandIndex: 2,
      usdPrice: 1.2,
      costRatio: 0.62,
      stock: 192,
      reorderLevel: 48,
      baseUnitLabel: 'Bottle',
      bulkUnitLabel: 'Tray',
      unitsPerBulk: 24,
      expiryMonthsFromNow: 12,
    },
  ],
  hardware_building: [
    {
      skuSuffix: 'CEM-50',
      name: 'TitanBuild Portland Cement 42.5N (50kg Bag)',
      categoryIndex: 0,
      brandIndex: 0,
      usdPrice: 9.5,
      costRatio: 0.82,
      stock: 180,
      reorderLevel: 40,
      baseUnitLabel: 'Bag',
      bulkUnitLabel: 'Pallet',
      unitsPerBulk: 40,
    },
    {
      skuSuffix: 'RBR-12M',
      name: 'High-Tensile 12mm Steel Rebar (12m Length)',
      categoryIndex: 0,
      brandIndex: 0,
      usdPrice: 11.5,
      costRatio: 0.8,
      stock: 95,
      reorderLevel: 20,
      baseUnitLabel: 'Length',
      bulkUnitLabel: 'Bundle',
      unitsPerBulk: 10,
    },
    {
      skuSuffix: 'CBL-25',
      name: 'VoltLine 2.5mm Twin & Earth Copper Cable',
      categoryIndex: 1,
      brandIndex: 2,
      usdPrice: 1.8,
      costRatio: 0.68,
      stock: 320,
      reorderLevel: 80,
      baseUnitLabel: 'Meter',
      bulkUnitLabel: 'Roll',
      unitsPerBulk: 100,
      allowDecimalQty: true,
    },
    {
      skuSuffix: 'PIPE-20',
      name: 'AquaPipe 20mm Heavy-Duty PVC Conduit Pipe',
      categoryIndex: 1,
      brandIndex: 3,
      usdPrice: 3.4,
      costRatio: 0.67,
      stock: 150,
      reorderLevel: 30,
      baseUnitLabel: 'Length',
      bulkUnitLabel: 'Bundle',
      unitsPerBulk: 25,
    },
    {
      skuSuffix: 'PNT-20L',
      name: 'WeatherShield Matte Exterior Emulsion Paint 20L',
      categoryIndex: 0,
      brandIndex: 0,
      usdPrice: 58,
      costRatio: 0.74,
      stock: 28,
      reorderLevel: 6,
      baseUnitLabel: 'Bucket',
    },
    {
      skuSuffix: 'DRL-18V',
      name: 'ProCraft 18V Brushless Cordless Hammer Drill Kit',
      categoryIndex: 1,
      brandIndex: 1,
      usdPrice: 129,
      costRatio: 0.72,
      stock: 12,
      reorderLevel: 3,
      baseUnitLabel: 'Unit',
      requiresSerialTracking: true,
      warrantyMonths: 24,
    },
    {
      skuSuffix: 'NL-GALV',
      name: 'Galvanized Framing Nails 75mm (Sold by Kg)',
      categoryIndex: 0,
      brandIndex: 1,
      usdPrice: 3.2,
      costRatio: 0.64,
      stock: 85,
      reorderLevel: 20,
      baseUnitLabel: 'Kg',
      bulkUnitLabel: 'Box',
      unitsPerBulk: 25,
      allowDecimalQty: true,
    },
  ],
  supermarket: [
    {
      skuSuffix: 'OLV-750',
      name: 'GreenValley Extra Virgin Olive Oil 750ml',
      categoryIndex: 0,
      brandIndex: 0,
      usdPrice: 9.5,
      costRatio: 0.74,
      stock: 42,
      reorderLevel: 10,
      baseUnitLabel: 'Bottle',
      bulkUnitLabel: 'Case',
      unitsPerBulk: 6,
      expiryMonthsFromNow: 15,
    },
    {
      skuSuffix: 'OAT-1KG',
      name: 'PureHarvest Wholegrain Rolled Oats 1kg',
      categoryIndex: 0,
      brandIndex: 1,
      usdPrice: 3.8,
      costRatio: 0.71,
      stock: 64,
      reorderLevel: 15,
      baseUnitLabel: 'Pack',
      bulkUnitLabel: 'Case',
      unitsPerBulk: 12,
      expiryMonthsFromNow: 11,
    },
    {
      skuSuffix: 'COF-250',
      name: 'DailyFresh Arabica Ground Coffee 250g',
      categoryIndex: 1,
      brandIndex: 2,
      usdPrice: 6.5,
      costRatio: 0.7,
      stock: 48,
      reorderLevel: 12,
      baseUnitLabel: 'Pack',
      expiryMonthsFromNow: 10,
    },
    {
      skuSuffix: 'MLK-1L',
      name: 'DailyFresh Whole UHT Dairy Milk 1L',
      categoryIndex: 1,
      brandIndex: 2,
      usdPrice: 1.75,
      costRatio: 0.76,
      stock: 96,
      reorderLevel: 24,
      baseUnitLabel: 'Carton',
      bulkUnitLabel: 'Case',
      unitsPerBulk: 12,
      expiryMonthsFromNow: 4,
    },
    {
      skuSuffix: 'PST-500',
      name: 'PureHarvest Durum Wheat Penne Pasta 500g',
      categoryIndex: 0,
      brandIndex: 1,
      usdPrice: 1.9,
      costRatio: 0.68,
      stock: 110,
      reorderLevel: 20,
      baseUnitLabel: 'Pack',
      bulkUnitLabel: 'Case',
      unitsPerBulk: 20,
      expiryMonthsFromNow: 18,
    },
    {
      skuSuffix: 'DSH-750',
      name: 'CleanHome Citrus Dishwashing Liquid 750ml',
      categoryIndex: 1,
      brandIndex: 3,
      usdPrice: 3.2,
      costRatio: 0.66,
      stock: 54,
      reorderLevel: 12,
      baseUnitLabel: 'Bottle',
      bulkUnitLabel: 'Case',
      unitsPerBulk: 12,
    },
    {
      skuSuffix: 'HNY-500',
      name: 'GreenValley Raw Blossom Honey 500g',
      categoryIndex: 0,
      brandIndex: 0,
      usdPrice: 7.2,
      costRatio: 0.72,
      stock: 30,
      reorderLevel: 8,
      baseUnitLabel: 'Jar',
      expiryMonthsFromNow: 24,
    },
  ],
  pharmacy: [
    {
      skuSuffix: 'PCM-500',
      name: 'Paracetamol 500mg Caplets (Box of 24)',
      categoryIndex: 0,
      brandIndex: 0,
      usdPrice: 3.5,
      costRatio: 0.62,
      stock: 120,
      reorderLevel: 25,
      baseUnitLabel: 'Box',
      expiryMonthsFromNow: 18,
    },
    {
      skuSuffix: 'VITC-1K',
      name: 'VitaCore Vitamin C 1000mg + Zinc Effervescent',
      categoryIndex: 1,
      brandIndex: 1,
      usdPrice: 8.5,
      costRatio: 0.64,
      stock: 68,
      reorderLevel: 15,
      baseUnitLabel: 'Tube',
      expiryMonthsFromNow: 14,
    },
    {
      skuSuffix: 'ORS-10',
      name: 'Electrolyte Oral Rehydration Sachets (Pack of 10)',
      categoryIndex: 0,
      brandIndex: 0,
      usdPrice: 4.8,
      costRatio: 0.65,
      stock: 85,
      reorderLevel: 20,
      baseUnitLabel: 'Pack',
      expiryMonthsFromNow: 16,
    },
    {
      skuSuffix: 'THRM-DG',
      name: 'MediCare Digital Infrared Forehead Thermometer',
      categoryIndex: 0,
      brandIndex: 0,
      usdPrice: 28,
      costRatio: 0.68,
      stock: 18,
      reorderLevel: 5,
      baseUnitLabel: 'Unit',
      warrantyMonths: 12,
    },
    {
      skuSuffix: 'OMG-60',
      name: 'VitaCore Omega-3 Fish Oil 1000mg (60 Softgels)',
      categoryIndex: 1,
      brandIndex: 1,
      usdPrice: 14.5,
      costRatio: 0.66,
      stock: 52,
      reorderLevel: 12,
      baseUnitLabel: 'Bottle',
      expiryMonthsFromNow: 12,
    },
    {
      skuSuffix: 'SPF-50',
      name: 'DermaShield Daily Hydrating SPF 50+ Lotion 100ml',
      categoryIndex: 1,
      brandIndex: 2,
      usdPrice: 16,
      costRatio: 0.65,
      stock: 40,
      reorderLevel: 10,
      baseUnitLabel: 'Bottle',
      expiryMonthsFromNow: 15,
    },
    {
      skuSuffix: 'ANT-GEL',
      name: 'BioCalm Antiseptic First Aid Cream 50g',
      categoryIndex: 0,
      brandIndex: 3,
      usdPrice: 5.5,
      costRatio: 0.6,
      stock: 74,
      reorderLevel: 15,
      baseUnitLabel: 'Tube',
      expiryMonthsFromNow: 9,
    },
  ],
  phones_and_gadgets: [
    {
      skuSuffix: 'IPH-16P',
      name: 'iPhone 16 Pro 256GB (Unlocked)',
      categoryIndex: 0,
      brandIndex: 0,
      usdPrice: 1099,
      costRatio: 0.86,
      stock: 6,
      reorderLevel: 2,
      baseUnitLabel: 'Device',
      requiresSerialTracking: true,
      warrantyMonths: 12,
    },
    {
      skuSuffix: 'SAM-S25',
      name: 'Samsung Galaxy S25 256GB 5G',
      categoryIndex: 0,
      brandIndex: 1,
      usdPrice: 849,
      costRatio: 0.84,
      stock: 8,
      reorderLevel: 3,
      baseUnitLabel: 'Device',
      requiresSerialTracking: true,
      warrantyMonths: 12,
    },
    {
      skuSuffix: 'TAB-A9',
      name: 'Samsung Galaxy Tab A9+ 11-inch Wi-Fi 128GB',
      categoryIndex: 0,
      brandIndex: 1,
      usdPrice: 249,
      costRatio: 0.8,
      stock: 10,
      reorderLevel: 3,
      baseUnitLabel: 'Device',
      requiresSerialTracking: true,
      warrantyMonths: 12,
    },
    {
      skuSuffix: 'AUD-XM5',
      name: 'Sony WH-1000XM5 Wireless Noise-Canceling Headphones',
      categoryIndex: 1,
      brandIndex: 3,
      usdPrice: 349,
      costRatio: 0.78,
      stock: 9,
      reorderLevel: 3,
      baseUnitLabel: 'Unit',
      requiresSerialTracking: true,
      warrantyMonths: 12,
    },
    {
      skuSuffix: 'PB-20K',
      name: 'Anker 20,000mAh 65W USB-C Fast Power Bank',
      categoryIndex: 1,
      brandIndex: 2,
      usdPrice: 59,
      costRatio: 0.68,
      stock: 26,
      reorderLevel: 6,
      baseUnitLabel: 'Unit',
      warrantyMonths: 18,
    },
    {
      skuSuffix: 'CHG-67W',
      name: 'Anker GaN 67W Dual USB-C Wall Charger',
      categoryIndex: 1,
      brandIndex: 2,
      usdPrice: 39,
      costRatio: 0.64,
      stock: 35,
      reorderLevel: 8,
      baseUnitLabel: 'Unit',
      warrantyMonths: 18,
    },
    {
      skuSuffix: 'CBL-USBC',
      name: 'Braided 2m 100W USB-C Fast Charge Cable',
      categoryIndex: 1,
      brandIndex: 2,
      usdPrice: 14,
      costRatio: 0.55,
      stock: 60,
      reorderLevel: 15,
      baseUnitLabel: 'Unit',
    },
  ],
  boutique: [
    {
      skuSuffix: 'JKT-LIN',
      name: 'Atelier Tailored Linen Blazer — Sand (M)',
      categoryIndex: 0,
      brandIndex: 0,
      usdPrice: 145,
      costRatio: 0.55,
      stock: 14,
      reorderLevel: 4,
      baseUnitLabel: 'Piece',
    },
    {
      skuSuffix: 'DRS-SLK',
      name: 'Maison Vero Midi Silk Wrap Dress — Midnight (S)',
      categoryIndex: 0,
      brandIndex: 1,
      usdPrice: 128,
      costRatio: 0.54,
      stock: 12,
      reorderLevel: 3,
      baseUnitLabel: 'Piece',
    },
    {
      skuSuffix: 'SHRT-OX',
      name: 'Loom & Co Organic Cotton Oxford Shirt — White (L)',
      categoryIndex: 0,
      brandIndex: 3,
      usdPrice: 68,
      costRatio: 0.52,
      stock: 24,
      reorderLevel: 6,
      baseUnitLabel: 'Piece',
    },
    {
      skuSuffix: 'BAG-TOTE',
      name: 'Solis Structured Leather Tote Bag — Espresso',
      categoryIndex: 1,
      brandIndex: 2,
      usdPrice: 165,
      costRatio: 0.56,
      stock: 10,
      reorderLevel: 3,
      baseUnitLabel: 'Piece',
    },
    {
      skuSuffix: 'SNK-LOW',
      name: 'Atelier Minimalist Leather Low-Top Sneakers (EU 42)',
      categoryIndex: 1,
      brandIndex: 0,
      usdPrice: 135,
      costRatio: 0.58,
      stock: 16,
      reorderLevel: 4,
      baseUnitLabel: 'Pair',
    },
    {
      skuSuffix: 'SUN-ACE',
      name: 'Solis Polarized Acetate Sunglasses — Tortoise',
      categoryIndex: 1,
      brandIndex: 2,
      usdPrice: 78,
      costRatio: 0.5,
      stock: 22,
      reorderLevel: 5,
      baseUnitLabel: 'Piece',
    },
    {
      skuSuffix: 'KNT-CRW',
      name: 'Loom & Co Merino Wool Crewneck Knit — Charcoal (M)',
      categoryIndex: 0,
      brandIndex: 3,
      usdPrice: 92,
      costRatio: 0.54,
      stock: 18,
      reorderLevel: 4,
      baseUnitLabel: 'Piece',
    },
  ],
  general_retail: [
    {
      skuSuffix: 'BTL-750',
      name: 'Insulated Stainless Steel Water Bottle 750ml',
      categoryIndex: 0,
      brandIndex: 0,
      usdPrice: 24,
      costRatio: 0.58,
      stock: 42,
      reorderLevel: 10,
      baseUnitLabel: 'Unit',
    },
    {
      skuSuffix: 'BPK-20L',
      name: 'Everyday Water-Resistant Commuter Backpack 20L',
      categoryIndex: 1,
      brandIndex: 1,
      usdPrice: 48,
      costRatio: 0.6,
      stock: 22,
      reorderLevel: 6,
      baseUnitLabel: 'Unit',
    },
    {
      skuSuffix: 'LMP-LED',
      name: 'Studio Line Rechargeable LED Desk Lamp',
      categoryIndex: 1,
      brandIndex: 2,
      usdPrice: 32,
      costRatio: 0.62,
      stock: 28,
      reorderLevel: 6,
      baseUnitLabel: 'Unit',
      warrantyMonths: 12,
    },
    {
      skuSuffix: 'NTB-A5',
      name: 'Hardcover Lay-Flat A5 Dotted Notebook',
      categoryIndex: 0,
      brandIndex: 2,
      usdPrice: 12,
      costRatio: 0.52,
      stock: 75,
      reorderLevel: 15,
      baseUnitLabel: 'Unit',
      bulkUnitLabel: 'Box',
      unitsPerBulk: 10,
    },
    {
      skuSuffix: 'CND-SOY',
      name: 'Select Home Cedar & Bergamot Soy Candle 220g',
      categoryIndex: 1,
      brandIndex: 3,
      usdPrice: 18,
      costRatio: 0.54,
      stock: 36,
      reorderLevel: 8,
      baseUnitLabel: 'Unit',
    },
    {
      skuSuffix: 'UMB-CMP',
      name: 'Everyday Windproof Compact Travel Umbrella',
      categoryIndex: 0,
      brandIndex: 1,
      usdPrice: 19,
      costRatio: 0.56,
      stock: 34,
      reorderLevel: 8,
      baseUnitLabel: 'Unit',
    },
    {
      skuSuffix: 'MUG-CER',
      name: 'Select Home Matte Ceramic Coffee Mug Set (2-Pack)',
      categoryIndex: 0,
      brandIndex: 3,
      usdPrice: 22,
      costRatio: 0.55,
      stock: 30,
      reorderLevel: 8,
      baseUnitLabel: 'Set',
    },
  ],
  homeware: [],
  qsr_eatery: [],
};

SAMPLE_TEMPLATES_BY_TYPE.homeware = SAMPLE_TEMPLATES_BY_TYPE.general_retail;
SAMPLE_TEMPLATES_BY_TYPE.qsr_eatery = SAMPLE_TEMPLATES_BY_TYPE.supermarket;

const SUPPLIER_TEMPLATES_BY_TYPE: Record<
  BusinessVerticalType,
  Array<{ name: string; contactPerson: string; categoryIndex: 0 | 1; leadTimeDays: number }>
> = {
  solar_energy: [
    { name: 'Helios Clean Power Wholesale', contactPerson: 'David Mercer', categoryIndex: 0, leadTimeDays: 4 },
    { name: 'GridLine Solar Components Ltd', contactPerson: 'Amira Hassan', categoryIndex: 1, leadTimeDays: 3 },
  ],
  wholesale_fmcg: [
    { name: 'Continental Food & Beverage Supply', contactPerson: 'Marcus Reid', categoryIndex: 0, leadTimeDays: 2 },
    { name: 'PrimePack Bulk Distribution', contactPerson: 'Sofia Alvarez', categoryIndex: 1, leadTimeDays: 3 },
  ],
  liquor_drinks: [
    { name: 'Crown Cellars & Spirits Importers', contactPerson: 'Claire Beaumont', categoryIndex: 0, leadTimeDays: 2 },
    { name: 'NorthStar Craft Beverage Depot', contactPerson: 'Liam Gallagher', categoryIndex: 1, leadTimeDays: 1 },
  ],
  hardware_building: [
    { name: 'TitanBuild Materials Wholesale', contactPerson: 'Robert Vance', categoryIndex: 0, leadTimeDays: 2 },
    { name: 'ProCraft Tools & Electrical Supply', contactPerson: 'Priya Nair', categoryIndex: 1, leadTimeDays: 3 },
  ],
  supermarket: [
    { name: 'FreshRoute Pantry Distributors', contactPerson: 'Hannah Brooks', categoryIndex: 0, leadTimeDays: 2 },
    { name: 'GreenValley Wholesale Grocers', contactPerson: 'Daniel Osei', categoryIndex: 1, leadTimeDays: 1 },
  ],
  pharmacy: [
    { name: 'MediCare Certified Pharma Supply', contactPerson: 'Dr. Nadia Mansour', categoryIndex: 0, leadTimeDays: 1 },
    { name: 'VitaCore Health & Wellness Dist.', contactPerson: 'Thomas Lindqvist', categoryIndex: 1, leadTimeDays: 2 },
  ],
  phones_and_gadgets: [
    { name: 'Apex Mobility Distribution', contactPerson: 'Kenji Takahashi', categoryIndex: 0, leadTimeDays: 2 },
    { name: 'PulseTech Accessories Wholesale', contactPerson: 'Rachel Kim', categoryIndex: 1, leadTimeDays: 3 },
  ],
  boutique: [
    { name: 'Atelier Nord Garment House', contactPerson: 'Camille Laurent', categoryIndex: 0, leadTimeDays: 5 },
    { name: 'Solis Leather & Accessories Guild', contactPerson: 'Matteo Conti', categoryIndex: 1, leadTimeDays: 4 },
  ],
  general_retail: [
    { name: 'Nordic Goods Trade Supply', contactPerson: 'Emma Lind', categoryIndex: 0, leadTimeDays: 3 },
    { name: 'Select Home Merchandising Co.', contactPerson: 'Carlos Mendez', categoryIndex: 1, leadTimeDays: 4 },
  ],
  homeware: [
    { name: 'Select Home Merchandising Co.', contactPerson: 'Carlos Mendez', categoryIndex: 0, leadTimeDays: 4 },
    { name: 'Nordic Goods Trade Supply', contactPerson: 'Emma Lind', categoryIndex: 1, leadTimeDays: 3 },
  ],
  qsr_eatery: [
    { name: 'FreshRoute Pantry Distributors', contactPerson: 'Hannah Brooks', categoryIndex: 0, leadTimeDays: 1 },
    { name: 'GreenValley Wholesale Grocers', contactPerson: 'Daniel Osei', categoryIndex: 1, leadTimeDays: 1 },
  ],
};

function futureIsoDate(monthsAhead: number): string {
  const d = new Date();
  d.setMonth(d.getMonth() + monthsAhead);
  return d.toISOString().slice(0, 10);
}

function generateDeterministicBarcode(seedIdx: number, businessSlug: string): string {
  let hash = 0;
  for (let i = 0; i < businessSlug.length; i++) {
    hash = (hash * 31 + businessSlug.charCodeAt(i)) % 100000;
  }
  const body = `590${String(hash).padStart(5, '0')}${String(seedIdx + 101).padStart(4, '0')}`;
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const digit = Number(body[i]) || 0;
    sum += i % 2 === 0 ? digit : digit * 3;
  }
  const check = (10 - (sum % 10)) % 10;
  return `${body}${check}`;
}

function buildSampleSerialUnits(
  sku: string,
  count: number,
  isImei: boolean
): DeviceSerialUnit[] {
  const capped = Math.min(Math.max(count, 1), 12);
  const units: DeviceSerialUnit[] = [];
  for (let i = 0; i < capped; i++) {
    const suffix = String(1001 + i);
    if (isImei) {
      units.push({
        id: `sn-${sku}-${i + 1}`,
        imei: `358942110${String(100000 + i * 137).slice(-6)}`,
        status: 'available',
        addedAt: Date.now(),
      });
    } else {
      units.push({
        id: `sn-${sku}-${i + 1}`,
        serialNumber: `${sku.replace(/[^A-Z0-9]/g, '').slice(0, 6)}-${suffix}`,
        status: 'available',
        addedAt: Date.now(),
      });
    }
  }
  return units;
}

export interface GeneratedSampleCatalog {
  categories: [string, string];
  brands: string[];
  suppliers: Supplier[];
  products: Product[];
}

export function generateIndustrySampleCatalog(params: {
  businessType: BusinessVerticalType;
  businessId: string;
  branchId: string;
  currencyCode: string;
  countryIso2: string;
}): GeneratedSampleCatalog {
  const { businessType, businessId, branchId, currencyCode, countryIso2 } = params;
  const cfg = getOnboardingBusinessTypeConfig(businessType);
  const country = getCountryByIso2(countryIso2);
  const templates = SAMPLE_TEMPLATES_BY_TYPE[businessType] || SAMPLE_TEMPLATES_BY_TYPE.general_retail;
  const supTemplates =
    SUPPLIER_TEMPLATES_BY_TYPE[businessType] || SUPPLIER_TEMPLATES_BY_TYPE.general_retail;
  const minAge = getDefaultMinAgeForCountry(country.iso2);

  const suppliers: Supplier[] = supTemplates.map((st, idx) => {
    const emailDomain =
      st.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '')
        .slice(0, 18) + '.com';
    return {
      id: `sup-${businessId}-${idx + 1}`,
      businessId,
      name: st.name,
      contactPerson: st.contactPerson,
      phone: `${country.dialCode} 700 555 ${String(1040 + idx * 111)}`,
      email: `orders@${emailDomain}`,
      category: cfg.categories[st.categoryIndex],
      outstandingBalance: 0,
      overdueBalance: 0,
      totalSupplied: 0,
      leadTimeDays: st.leadTimeDays,
      notes: 'Sample trade supplier — replace or delete when adding your own suppliers.',
      isSampleData: true,
    };
  });

  const products: Product[] = templates.map((tpl, idx) => {
    const sellingPrice = convertUsdToLocalRetailPrice(tpl.usdPrice, currencyCode);
    const rawCost = convertUsdToLocalRetailPrice(tpl.usdPrice * tpl.costRatio, currencyCode);
    const costPrice =
      rawCost < sellingPrice
        ? rawCost
        : Number((sellingPrice * tpl.costRatio).toFixed(2));
    const wholesalePrice = convertUsdToLocalRetailPrice(tpl.usdPrice * 0.9, currencyCode);
    const bulkPrice =
      tpl.unitsPerBulk && tpl.unitsPerBulk > 1
        ? convertUsdToLocalRetailPrice(tpl.usdPrice * tpl.unitsPerBulk * 0.92, currencyCode)
        : undefined;
    const sku = `${businessType.slice(0, 3).toUpperCase()}-${tpl.skuSuffix}`;
    const sup = suppliers[tpl.categoryIndex] || suppliers[0];
    const isImei = businessType === 'phones_and_gadgets';

    const branchStock: Record<string, number> & { ikeja: number; alaba: number; uyo: number } = {
      ikeja: 0,
      alaba: 0,
      uyo: 0,
      [branchId]: tpl.stock,
    };

    return {
      id: `prod-${businessId}-${idx + 1}`,
      businessId,
      sku,
      barcode: generateDeterministicBarcode(idx, `${businessId}-${sku}`),
      name: tpl.name,
      category: cfg.categories[tpl.categoryIndex],
      costPrice,
      sellingPrice,
      price: sellingPrice,
      wholesalePrice,
      stock: tpl.stock,
      branchId,
      branchStock,
      reorderLevel: tpl.reorderLevel,
      reorderPoint: tpl.reorderLevel,
      unit: tpl.baseUnitLabel,
      baseUnitLabel: tpl.baseUnitLabel,
      allowDecimalQty: Boolean(tpl.allowDecimalQty),
      bulkUnitLabel: tpl.bulkUnitLabel,
      unitsPerBulk: tpl.unitsPerBulk,
      bulkPrice,
      warrantyMonths: tpl.warrantyMonths,
      warrantyPeriodMonths: tpl.warrantyMonths,
      expiryDate: tpl.expiryMonthsFromNow ? futureIsoDate(tpl.expiryMonthsFromNow) : 'N/A',
      requiresSerialTracking: Boolean(tpl.requiresSerialTracking),
      deviceUnits: tpl.requiresSerialTracking
        ? buildSampleSerialUnits(sku, tpl.stock, isImei)
        : undefined,
      brand: cfg.brands[tpl.brandIndex] || cfg.brands[0],
      supplierName: sup?.name,
      supplier: sup?.name,
      businessType,
      syncToStorefront: true,
      ageRestricted: Boolean(tpl.ageRestricted),
      minAgeRequired: tpl.ageRestricted ? minAge : undefined,
      isSampleData: true,
    };
  });

  return {
    categories: cfg.categories,
    brands: cfg.brands,
    suppliers,
    products,
  };
}

export interface OnboardingQuickProductDraft {
  id: string;
  name: string;
  sellingPrice: string;
  costPrice: string;
  openingStock: string;
  featureEnabled: boolean;
  unitsPerBulk?: string;
  expiryDate?: string;
}

export interface ParsedOnboardingImportRow {
  sku: string;
  name: string;
  category: string;
  sellingPrice: number;
  costPrice: number;
  stock: number;
  unit: string;
  bulkUnitLabel?: string;
  unitsPerBulk?: number;
  requiresSerialTracking?: boolean;
  allowDecimalQty?: boolean;
  expiryDate?: string;
}

function sanitizeSpreadsheetCell(value: unknown): string {
  const str = String(value ?? '').trim();
  if (/^[=+\-@]/.test(str)) {
    return str.replace(/^[=+\-@]+/, '').trim();
  }
  return str;
}

function parseNumericCell(value: unknown, fallback = 0): number {
  const cleaned = String(value ?? '')
    .replace(/[^0-9.-]/g, '')
    .trim();
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

export function buildIndustryCsvTemplate(
  businessType: BusinessVerticalType,
  currencyCode: string
): { filename: string; csvContent: string } {
  const cfg = getOnboardingBusinessTypeConfig(businessType);
  const templates = (SAMPLE_TEMPLATES_BY_TYPE[businessType] || SAMPLE_TEMPLATES_BY_TYPE.general_retail).slice(0, 3);

  const headers = [
    'SKU',
    'Product Name',
    'Category',
    'Selling Price',
    'Cost Price',
    'Opening Stock',
    'Unit',
    'Bulk Unit',
    'Units Per Bulk',
    'Serial Tracked (Yes/No)',
  ];

  const rows = templates.map((tpl) => {
    const sell = convertUsdToLocalRetailPrice(tpl.usdPrice, currencyCode);
    const cost = convertUsdToLocalRetailPrice(tpl.usdPrice * tpl.costRatio, currencyCode);
    return [
      `${businessType.slice(0, 3).toUpperCase()}-${tpl.skuSuffix}`,
      `"${tpl.name.replace(/"/g, '""')}"`,
      `"${cfg.categories[tpl.categoryIndex]}"`,
      String(sell),
      String(cost),
      String(tpl.stock),
      tpl.baseUnitLabel,
      tpl.bulkUnitLabel || '',
      tpl.unitsPerBulk ? String(tpl.unitsPerBulk) : '',
      tpl.requiresSerialTracking ? 'Yes' : 'No',
    ].join(',');
  });

  const csvContent = [headers.join(','), ...rows].join('\n');
  const filename = `mbiteos-${businessType.replace(/_/g, '-')}-template.csv`;
  return { filename, csvContent };
}

export function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseOnboardingSpreadsheetRows(
  rawRows: unknown[][],
  defaultCategory: string
): ParsedOnboardingImportRow[] {
  if (!Array.isArray(rawRows) || rawRows.length === 0) return [];

  const headerRow = rawRows[0].map((cell) => sanitizeSpreadsheetCell(cell).toLowerCase());
  const findCol = (keywords: string[]): number =>
    headerRow.findIndex((h) => keywords.some((kw) => h.includes(kw)));

  const hasHeader =
    findCol(['name', 'product', 'item', 'title']) !== -1 ||
    findCol(['price', 'selling']) !== -1;

  const dataRows = hasHeader ? rawRows.slice(1) : rawRows;
  const skuIdx = hasHeader ? findCol(['sku', 'code', 'barcode']) : 0;
  const nameIdx = hasHeader ? findCol(['product name', 'name', 'product', 'item', 'title']) : 1;
  const catIdx = hasHeader ? findCol(['category', 'group', 'dept']) : 2;
  const sellIdx = hasHeader ? findCol(['selling', 'retail', 'price']) : 3;
  const costIdx = hasHeader ? findCol(['cost', 'buy', 'purchase']) : 4;
  const stockIdx = hasHeader ? findCol(['stock', 'qty', 'quantity', 'opening']) : 5;
  const unitIdx = hasHeader ? findCol(['base unit', 'unit']) : 6;
  const bulkUnitIdx = hasHeader ? findCol(['bulk unit', 'pack', 'crate', 'carton']) : 7;
  const unitsPerBulkIdx = hasHeader ? findCol(['units per', 'ratio', 'per bulk', 'per crate']) : 8;
  const serialIdx = hasHeader ? findCol(['serial', 'imei']) : 9;

  const parsed: ParsedOnboardingImportRow[] = [];

  for (let r = 0; r < dataRows.length; r++) {
    const row = dataRows[r];
    if (!Array.isArray(row) || row.every((c) => String(c ?? '').trim() === '')) continue;

    const name = sanitizeSpreadsheetCell(nameIdx >= 0 ? row[nameIdx] : row[0]);
    if (!name) continue;

    const sellingPrice = parseNumericCell(sellIdx >= 0 ? row[sellIdx] : 0, 0);
    const rawCost = parseNumericCell(costIdx >= 0 ? row[costIdx] : 0, 0);
    const costPrice = rawCost > 0 ? rawCost : Number((sellingPrice * 0.72).toFixed(2));
    const stock = parseNumericCell(stockIdx >= 0 ? row[stockIdx] : 10, 10);
    const sku =
      sanitizeSpreadsheetCell(skuIdx >= 0 ? row[skuIdx] : '') ||
      `SKU-${String(r + 101).padStart(3, '0')}`;
    const category =
      sanitizeSpreadsheetCell(catIdx >= 0 ? row[catIdx] : '') || defaultCategory;
    const unit = sanitizeSpreadsheetCell(unitIdx >= 0 ? row[unitIdx] : '') || 'Unit';
    const bulkUnitLabel = sanitizeSpreadsheetCell(bulkUnitIdx >= 0 ? row[bulkUnitIdx] : '') || undefined;
    const unitsPerBulkRaw = parseNumericCell(unitsPerBulkIdx >= 0 ? row[unitsPerBulkIdx] : 0, 0);
    const unitsPerBulk = bulkUnitLabel && unitsPerBulkRaw > 1 ? Math.round(unitsPerBulkRaw) : undefined;
    const serialCell = sanitizeSpreadsheetCell(serialIdx >= 0 ? row[serialIdx] : '').toLowerCase();
    const requiresSerialTracking = serialCell === 'yes' || serialCell === 'true' || serialCell === '1';

    parsed.push({
      sku,
      name,
      category,
      sellingPrice,
      costPrice,
      stock,
      unit,
      bulkUnitLabel: unitsPerBulk ? bulkUnitLabel : undefined,
      unitsPerBulk,
      requiresSerialTracking,
    });
  }

  return parsed;
}

export function parseCsvTextToOnboardingRows(
  csvText: string,
  defaultCategory: string
): ParsedOnboardingImportRow[] {
  const lines = csvText
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  if (lines.length === 0) return [];
  const matrix = lines.map(parseCsvLine);
  return parseOnboardingSpreadsheetRows(matrix, defaultCategory);
}

export interface OnboardingDraftState {
  countryCode: string;
  currencyCode: string;
  uiLanguage: UiLanguageCode;
  businessType: BusinessVerticalType;
  workspaceMode?: 'pos_and_b2b' | 'b2b_invoicing_only' | 'retail_pos_only';
  businessName: string;
  branchName: string;
  branchAddress: string;
  businessPhone: string;
  logoDataUrl?: string;
  taxEnabled: boolean;
  taxLabel: string;
  taxRatePercent: number;
  taxMode: 'inclusive' | 'exclusive';
  taxRegistrationNumber: string;
  inventoryStartPath: 'quick_add' | 'import_csv' | 'sample_data';
  quickProducts: OnboardingQuickProductDraft[];
  importedProducts: ParsedOnboardingImportRow[];
}

export function validateOnboardingStep(
  step: 1 | 2 | 3 | 4,
  draft: OnboardingDraftState
): Record<string, string> {
  const errors: Record<string, string> = {};

  if (step === 1) {
    if (!draft.countryCode) errors.countryCode = 'Please select your country.';
    if (!draft.currencyCode) errors.currencyCode = 'Please select a primary currency.';
  } else if (step === 2) {
    if (!draft.businessType) errors.businessType = 'Choose the business type that best fits your store.';
  } else if (step === 3) {
    if (!draft.businessName.trim() || draft.businessName.trim().length < 2) {
      errors.businessName = 'Enter your business name (at least 2 characters).';
    }
    if (!draft.branchName.trim()) {
      errors.branchName = 'Enter a name for your first branch or shop.';
    }
    if (!draft.branchAddress.trim() || draft.branchAddress.trim().length < 4) {
      errors.branchAddress = 'Enter your branch street address and city.';
    }
    const digitsOnly = draft.businessPhone.replace(/[^0-9]/g, '');
    if (digitsOnly.length < 6) {
      errors.businessPhone = 'Enter a valid business phone number.';
    }
    if (draft.taxEnabled) {
      if (!draft.taxLabel.trim()) {
        errors.taxLabel = 'Enter a tax label (e.g. VAT, GST, or Sales Tax).';
      }
      if (!Number.isFinite(draft.taxRatePercent) || draft.taxRatePercent < 0 || draft.taxRatePercent > 50) {
        errors.taxRatePercent = 'Tax rate must be between 0% and 50%.';
      }
    }
  } else if (step === 4) {
    if (draft.inventoryStartPath === 'quick_add') {
      const filledRows = draft.quickProducts.filter((row) => row.name.trim().length > 0);
      if (filledRows.length === 0) {
        errors.quickProducts = 'Add at least 1 product below, or choose sample data to explore first.';
      } else {
        for (const row of filledRows) {
          const sell = Number(row.sellingPrice);
          if (!Number.isFinite(sell) || sell <= 0) {
            errors.quickProducts = `Enter a valid selling price for "${row.name.trim()}".`;
            break;
          }
        }
      }
    } else if (draft.inventoryStartPath === 'import_csv') {
      if (draft.importedProducts.length === 0) {
        errors.importedProducts = 'Upload a .xlsx or .csv file first, or switch to Quick-Add or Sample Data.';
      }
    }
  }

  return errors;
}

export function buildProductsFromQuickAdd(params: {
  drafts: OnboardingQuickProductDraft[];
  businessType: BusinessVerticalType;
  businessId: string;
  branchId: string;
  countryIso2: string;
}): Product[] {
  const { drafts, businessType, businessId, branchId, countryIso2 } = params;
  const cfg = getOnboardingBusinessTypeConfig(businessType);
  const minAge = getDefaultMinAgeForCountry(countryIso2);
  const isImei = businessType === 'phones_and_gadgets';

  return drafts
    .filter((d) => d.name.trim().length > 0)
    .map((d, idx) => {
      const sellingPrice = Math.max(0.01, Number(d.sellingPrice) || 0);
      const rawCost = Number(d.costPrice);
      const costPrice = Number.isFinite(rawCost) && rawCost > 0 ? rawCost : Number((sellingPrice * 0.72).toFixed(2));
      const stock = Math.max(0, Number(d.openingStock) || 0);
      const sku = `${businessType.slice(0, 3).toUpperCase()}-${String(101 + idx)}`;
      const wantsSerial = cfg.quickAddFeature.key === 'serial' && d.featureEnabled;
      const wantsPack = cfg.quickAddFeature.key === 'pack' && d.featureEnabled;
      const wantsDecimal = cfg.quickAddFeature.key === 'decimal' && d.featureEnabled;
      const unitsPerBulk = wantsPack ? Math.max(2, Number(d.unitsPerBulk) || cfg.quickAddFeature.defaultUnitsPerBulk || 12) : undefined;
      const bulkUnitLabel = wantsPack ? cfg.quickAddFeature.defaultBulkLabel || 'Carton' : undefined;

      const branchStock: Record<string, number> & { ikeja: number; alaba: number; uyo: number } = {
        ikeja: 0,
        alaba: 0,
        uyo: 0,
        [branchId]: stock,
      };

      return {
        id: `prod-${businessId}-qa-${idx + 1}`,
        businessId,
        sku,
        barcode: generateDeterministicBarcode(idx + 50, `${businessId}-${sku}`),
        name: d.name.trim(),
        category: cfg.categories[0],
        costPrice,
        sellingPrice,
        price: sellingPrice,
        wholesalePrice: Number((sellingPrice * 0.92).toFixed(2)),
        stock,
        branchId,
        branchStock,
        reorderLevel: Math.max(2, Math.floor(stock * 0.25)),
        reorderPoint: Math.max(2, Math.floor(stock * 0.25)),
        unit: cfg.quickAddFeature.defaultBaseUnit || 'Unit',
        baseUnitLabel: cfg.quickAddFeature.defaultBaseUnit || 'Unit',
        allowDecimalQty: wantsDecimal,
        bulkUnitLabel,
        unitsPerBulk,
        bulkPrice: unitsPerBulk ? Number((sellingPrice * unitsPerBulk * 0.95).toFixed(2)) : undefined,
        expiryDate:
          cfg.quickAddFeature.key === 'expiry' && d.featureEnabled && d.expiryDate
            ? d.expiryDate
            : 'N/A',
        requiresSerialTracking: wantsSerial,
        deviceUnits: wantsSerial ? buildSampleSerialUnits(sku, Math.max(1, Math.floor(stock)), isImei) : undefined,
        businessType,
        syncToStorefront: true,
        ageRestricted: businessType === 'liquor_drinks',
        minAgeRequired: businessType === 'liquor_drinks' ? minAge : undefined,
      };
    });
}

export function buildProductsFromImportedRows(params: {
  rows: ParsedOnboardingImportRow[];
  businessType: BusinessVerticalType;
  businessId: string;
  branchId: string;
  countryIso2: string;
}): Product[] {
  const { rows, businessType, businessId, branchId, countryIso2 } = params;
  const minAge = getDefaultMinAgeForCountry(countryIso2);
  const isImei = businessType === 'phones_and_gadgets';

  return rows.map((row, idx) => {
    const branchStock: Record<string, number> & { ikeja: number; alaba: number; uyo: number } = {
      ikeja: 0,
      alaba: 0,
      uyo: 0,
      [branchId]: row.stock,
    };

    return {
      id: `prod-${businessId}-imp-${idx + 1}`,
      businessId,
      sku: row.sku,
      barcode: generateDeterministicBarcode(idx + 200, `${businessId}-${row.sku}`),
      name: row.name,
      category: row.category,
      costPrice: row.costPrice,
      sellingPrice: row.sellingPrice,
      price: row.sellingPrice,
      wholesalePrice: Number((row.sellingPrice * 0.92).toFixed(2)),
      stock: row.stock,
      branchId,
      branchStock,
      reorderLevel: Math.max(2, Math.floor(row.stock * 0.2)),
      reorderPoint: Math.max(2, Math.floor(row.stock * 0.2)),
      unit: row.unit || 'Unit',
      baseUnitLabel: row.unit || 'Unit',
      allowDecimalQty: Boolean(row.allowDecimalQty),
      bulkUnitLabel: row.bulkUnitLabel,
      unitsPerBulk: row.unitsPerBulk,
      bulkPrice:
        row.unitsPerBulk && row.unitsPerBulk > 1
          ? Number((row.sellingPrice * row.unitsPerBulk * 0.94).toFixed(2))
          : undefined,
      expiryDate: row.expiryDate || 'N/A',
      requiresSerialTracking: Boolean(row.requiresSerialTracking),
      deviceUnits: row.requiresSerialTracking
        ? buildSampleSerialUnits(row.sku, Math.max(1, Math.floor(row.stock)), isImei)
        : undefined,
      businessType,
      syncToStorefront: true,
      ageRestricted: businessType === 'liquor_drinks',
      minAgeRequired: businessType === 'liquor_drinks' ? minAge : undefined,
    };
  });
}
