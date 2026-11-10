import { BusinessVerticalType, Product } from '../types/paysync';

export interface VerticalProfileConfig {
  id: BusinessVerticalType;
  label: string;
  shortTag: string;
  badgeColor: string;
  description: string;
  posCatalogSubtitle: string;
  skuAttributeLabel: string;
  skuAttributePlaceholder: string;
  defaultCategories: string[];
  defaultBrands: string[];
  sampleCsvHeader: string;
  sampleCsvRows: string[];
  suggestedUpgrades: Array<{
    title: string;
    description: string;
    impactMetric: string;
    category: string;
  }>;
}

export const BUSINESS_VERTICAL_CONFIGS: Record<BusinessVerticalType, VerticalProfileConfig> = {
  supermarket: {
    id: 'supermarket',
    label: 'Supermarket & Grocery Chain',
    shortTag: 'SUPERMARKET & FMCG',
    badgeColor: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    description:
      'High-velocity barcode scanning, single-vs-carton wholesale pricing, FMCG batch tracking, and multi-till cash float control.',
    posCatalogSubtitle: 'FMCG Barcode & Carton-Break Catalog • Instant NIBSS & POS Terminal Sync',
    skuAttributeLabel: 'Packing / Carton Ratio',
    skuAttributePlaceholder: 'e.g. Carton of 40 pcs • Fast Moving',
    defaultCategories: [
      'Provisions & Dairy',
      'Bulk Cartons & Grains',
      'Beverages & Drinks',
      'Toiletries & Household',
      'Snacks & Bakery',
    ],
    defaultBrands: [
      'Dufil Prima / Indomie',
      'FrieslandCampina Peak',
      'Dangote Refinery',
      'Golden Penny',
      'Nestle Nigeria',
      'Nigerian Breweries',
    ],
    sampleCsvHeader: 'sku_code,item_name,category,brand,cost_price,selling_price,stock_quantity,variant_meta',
    sampleCsvRows: [
      'SUP-IND-40,Indomie Super Pack Carton (40 pcs),Bulk Cartons & Grains,Dufil Prima / Indomie,12400,14500,45,Carton of 40x120g',
      'SUP-PEAK-400,Peak Full Cream Milk Refill 400g,Provisions & Dairy,FrieslandCampina Peak,4100,4800,80,Pouch 400g',
      'SUP-GP-SEMO5,Golden Penny Semovita 5kg,Bulk Cartons & Grains,Golden Penny,7800,8900,50,5kg Sealed Bag',
    ],
    suggestedUpgrades: [
      {
        title: 'Automated Carton-to-Single Unit Auto-Break',
        description:
          'Automatically splits 1 wholesale carton into retail units when shelf singles hit zero, preventing false stockouts at the till.',
        impactMetric: '+14% Checkout Speed',
        category: 'Inventory Automation',
      },
      {
        title: 'Supplier Inflation Margin Guard',
        description:
          'Flags GRN restock invoices when supplier cost prices rise >5% and auto-suggests new retail shelf prices to protect net margin.',
        impactMetric: 'Protects +4.2% Net Margin',
        category: 'Pricing Intelligence',
      },
    ],
  },
  pharmacy: {
    id: 'pharmacy',
    label: 'Pharmacy & Clinical Diagnostics',
    shortTag: 'PHARMACY & HEALTHCARE',
    badgeColor: 'bg-blue-50 text-blue-800 border-blue-200',
    description:
      'FEFO (First-Expired, First-Out) batch control, NAFDAC registration tracking, dosage instructions on thermal receipts, and controlled drug audit logs.',
    posCatalogSubtitle: 'Clinical FEFO & Dosage Catalog • NAFDAC Batch & Expiry Guard',
    skuAttributeLabel: 'Dosage / NAFDAC & Expiry',
    skuAttributePlaceholder: 'e.g. 625mg BD • Exp: 11/2027 • NAFDAC A4-0921',
    defaultCategories: [
      'Antibiotics & Analgesics',
      'Vitamins & Supplements',
      'Diagnostics & BP Monitors',
      'Antimalarials & Prescription',
      'Maternal & Infant Care',
    ],
    defaultBrands: [
      'GSK / Fidson Healthcare',
      'Emzor Pharmaceutical',
      'May & Baker Nigeria',
      'Omron Healthcare',
      'Pfizer Specialties',
      'Swipha Nigeria',
    ],
    sampleCsvHeader: 'sku_code,item_name,category,brand,cost_price,selling_price,stock_quantity,variant_meta',
    sampleCsvRows: [
      'PHM-AUG-625,Augmentin 625mg Duo Tablets (14s),Antibiotics & Analgesics,GSK / Fidson Healthcare,14200,18500,44,Dosage: 1 tab BD • Exp: 11/2027 • NAFDAC A4-0921',
      'PHM-LON-DS,Lonart DS Antimalarial 80/480mg (6s),Antimalarials & Prescription,GSK / Fidson Healthcare,3400,4500,95,Dosage: 1 tab BD x 3d • Exp: 05/2028',
      'PHM-OMR-M3,Omron M3 Comfort Digital BP Monitor,Diagnostics & BP Monitors,Omron Healthcare,42000,56000,15,Cuff 22-42cm • 3Yr Clinical Warranty',
    ],
    suggestedUpgrades: [
      {
        title: '90-Day FEFO Expiry Quarantine Sentinel',
        description:
          'Automatically locks batches within 60 days of expiration from POS checkout and triggers supplier return credit notes.',
        impactMetric: 'Zero Expired Drug Liability',
        category: 'Clinical Compliance',
      },
      {
        title: 'Chronic Refill WhatsApp Autopilot',
        description:
          'Schedules automated 28-day refill reminders via WhatsApp for hypertension and diabetes patients with 1-click loyalty discounts.',
        impactMetric: '+38% Patient Retention',
        category: 'Patient Retention',
      },
    ],
  },
  boutique: {
    id: 'boutique',
    label: 'Fashion Boutique & Luxury Apparel',
    shortTag: 'BOUTIQUE & APPAREL',
    badgeColor: 'bg-purple-50 text-purple-800 border-purple-200',
    description:
      'Size/color matrix SKU variants, seasonal collection lookbooks, VIP clienteling & gift card vouchers, and zero-leakage branch transfers.',
    posCatalogSubtitle: 'Apparel Size/Color Matrix • VIP Clienteling & Gift Card Redemption',
    skuAttributeLabel: 'Size / Color & Fabric Matrix',
    skuAttributePlaceholder: 'e.g. Size: L • Color: Emerald Indigo • 100% Silk',
    defaultCategories: [
      'Luxury Ready-to-Wear',
      'Footwear & Leather Goods',
      'Agbada & Bespoke Native',
      'Handbags & Accessories',
      'Perfumery & Cosmetics',
    ],
    defaultBrands: [
      'UrbanVibe Lagos Atelier',
      'Zara / Massimo Selection',
      'Adire Heritage Studio',
      'Aldo / Italian Calfskin',
      'Amouage & Lattafa Perfumes',
    ],
    sampleCsvHeader: 'sku_code,item_name,category,brand,cost_price,selling_price,stock_quantity,variant_meta',
    sampleCsvRows: [
      'BTQ-ADIRE-L,Adire Silk Two-Piece Resort Set,Luxury Ready-to-Wear,UrbanVibe Lagos Atelier,38000,65000,18,Size: L • Color: Emerald Indigo • 100% Silk',
      'BTQ-LOAF-43,Handcrafted Italian Calfskin Loafers,Footwear & Leather Goods,Aldo / Italian Calfskin,52000,88000,11,Size: EU 43 • Color: Espresso Brown',
      'BTQ-OUD-100,Lattafa Khamrah Eau De Parfum 100ml,Perfumery & Cosmetics,Amouage & Lattafa Perfumes,24000,38500,26,100ml Sealed Box • Unisex',
    ],
    suggestedUpgrades: [
      {
        title: 'Size/Color Matrix Barcode Generator',
        description:
          'Prints garment hang-tag barcodes encoding size, color, and branch code so cashiers never ring the wrong variant.',
        impactMetric: '100% Stock Accuracy',
        category: 'Apparel Matrix',
      },
      {
        title: 'VIP Lookbook & Birthday Gift Card Drop',
        description:
          'Automatically issues branded ₦15,000 gift card codes via WhatsApp to top-tier boutique shoppers ahead of new collection drops.',
        impactMetric: '+31% VIP Repeat Spend',
        category: 'VIP Clienteling',
      },
    ],
  },
  phones_and_gadgets: {
    id: 'phones_and_gadgets',
    label: 'Phones, Gadgets & Electronics',
    shortTag: 'GADGETS & IMEI TRACKING',
    badgeColor: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    description:
      'Mandatory IMEI / Serial number capture on ESC/POS receipts, warranty lookup, high-value split-tender checkout, and anti-swap audit trails.',
    posCatalogSubtitle: 'IMEI & Serial Verified Catalog • High-Value Split Tender & Warranty Print',
    skuAttributeLabel: 'IMEI / Serial & Warranty',
    skuAttributePlaceholder: 'e.g. IMEI Tracked • 24M Warranty • 256GB Titanium',
    defaultCategories: [
      'Smartphones & Tablets',
      'Laptops & Workstations',
      'Audio & Wearables',
      'Power Banks & Fast Chargers',
      'Screen Guards & Cases',
    ],
    defaultBrands: [
      'Apple Authorized Selection',
      'Samsung Nigeria',
      'Oraimo Smart Accessories',
      'Anker Power Systems',
      'HP & Dell Enterprise',
    ],
    sampleCsvHeader: 'sku_code,item_name,category,brand,cost_price,selling_price,stock_quantity,variant_meta',
    sampleCsvRows: [
      'GAD-S24U-256,Samsung Galaxy S24 Ultra 5G (256GB),Smartphones & Tablets,Samsung Nigeria,1420000,1650000,7,IMEI Tracked • 24M Carlcare Warranty • Titanium',
      'GAD-AIRP-P2,Apple AirPods Pro (2nd Gen USB-C),Audio & Wearables,Apple Authorized Selection,265000,325000,19,Serial Verified • 1Yr Apple Warranty',
      'GAD-ORM-27K,Oraimo Traveler 3 Lit 27000mAh PowerBank,Power Banks & Fast Chargers,Oraimo Smart Accessories,21000,29500,42,15W Type-C PD • 365-Day Swap Warranty',
    ],
    suggestedUpgrades: [
      {
        title: 'ESC/POS IMEI & Warranty Certificate Printing',
        description:
          'Binds device IMEI/Serial number directly to the customer phone number and prints tamper-proof warranty terms on the thermal receipt.',
        impactMetric: 'Eliminates Return Fraud',
        category: 'Anti-Fraud Serialization',
      },
      {
        title: 'Trade-In & Split-Payment Valuation Calculator',
        description:
          'Allows cashiers to log device trade-in credit alongside POS card + bank transfer split tenders in one atomic receipt.',
        impactMetric: '+22% High-Ticket Conversion',
        category: 'Checkout Financing',
      },
    ],
  },
  homeware: {
    id: 'homeware',
    label: 'Homeware, Appliances & Decor',
    shortTag: 'HOMEWARE & APPLIANCES',
    badgeColor: 'bg-amber-50 text-amber-800 border-amber-200',
    description:
      'Showroom-to-warehouse stock dispatch, appliance warranty registration, wedding/bridal gift cards, and multi-branch showroom reconciliation.',
    posCatalogSubtitle: 'Appliance & Decor Catalog • Showroom-to-Depot Fulfillment',
    skuAttributeLabel: 'Specs / Wattage & Warranty',
    skuAttributePlaceholder: 'e.g. 1500W Copper Motor • 2Yr Warranty',
    defaultCategories: [
      'Kitchen & Small Appliances',
      'Cookware & Dining Sets',
      'Bedding & Luxury Linens',
      'Lighting & Interior Decor',
      'Inverters & Home Power',
    ],
    defaultBrands: [
      'Binatone / Scanfrost',
      'Thermocool Haier',
      'Tefal & Prestige Cookware',
      'Luminous Power Tech',
      'Nordic Casa Decor',
    ],
    sampleCsvHeader: 'sku_code,item_name,category,brand,cost_price,selling_price,stock_quantity,variant_meta',
    sampleCsvRows: [
      'HOM-BLND-1500,Binatone Heavy-Duty Commercial Blender 2.0L,Kitchen & Small Appliances,Binatone / Scanfrost,58000,79500,22,1500W Copper Motor • Unbreakable Jar • 2Yr Warranty',
      'HOM-TEF-10PC,Tefal Non-Stick Induction Cookware Set (10pc),Cookware & Dining Sets,Tefal & Prestige Cookware,95000,132000,14,10-Piece Titanium Coating • Thermo-Signal',
    ],
    suggestedUpgrades: [
      {
        title: 'Showroom Sale → Warehouse Gate-Pass Dispatch',
        description:
          'Prints a dual ESC/POS customer receipt and warehouse collection gate-pass when bulky appliances are paid for on the showroom floor.',
        impactMetric: 'Zero Warehouse Pilferage',
        category: 'Fulfillment Control',
      },
    ],
  },
  general_retail: {
    id: 'general_retail',
    label: 'General Retail, QSR & Multi-Store',
    shortTag: 'GENERAL RETAIL & QSR',
    badgeColor: 'bg-slate-100 text-slate-800 border-slate-300',
    description:
      'Flexible SKU catalog, recipe/bundle stock depletion, shift-bound POS terminal reconciliation, and multi-branch manager oversight.',
    posCatalogSubtitle: 'Universal Multi-Branch Retail Catalog • Shift Vault & Loyalty Sync',
    skuAttributeLabel: 'Variant / Specification',
    skuAttributePlaceholder: 'e.g. Standard Retail Unit • Fast Moving',
    defaultCategories: ['General Merchandise', 'Fast-Moving Bundles', 'Accessories', 'Seasonal Specials'],
    defaultBrands: ['Store House Brand', 'Premium Import', 'Direct Wholesale'],
    sampleCsvHeader: 'sku_code,item_name,category,brand,cost_price,selling_price,stock_quantity,variant_meta',
    sampleCsvRows: [
      'GEN-ITEM-01,Premium Retail Starter Bundle,Fast-Moving Bundles,Store House Brand,8500,12000,50,Standard Pack',
    ],
    suggestedUpgrades: [
      {
        title: 'Multi-Branch Stock Rebalancing Autopilot',
        description:
          'Identifies SKUs selling 3x faster in one branch vs. another and drafts 1-click inter-branch transfer manifests.',
        impactMetric: '-28% Dead Stock Capital',
        category: 'Multi-Branch Ops',
      },
    ],
  },
};

export interface ParsedCsvInventoryRow {
  skuCode: string;
  itemName: string;
  category: string;
  brand: string;
  costPrice: number;
  sellingPrice: number;
  stockQuantity: number;
  variantMeta: string;
  businessType: BusinessVerticalType;
}

/**
 * Parses CSV or TSV spreadsheet text into structured inventory items, categories, and brands.
 */
export function parseInventoryCsvContent(
  rawCsv: string,
  businessType: BusinessVerticalType = 'supermarket'
): {
  items: ParsedCsvInventoryRow[];
  categories: string[];
  brands: string[];
  errors: string[];
} {
  const lines = rawCsv
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) {
    return { items: [], categories: [], brands: [], errors: ['CSV input is empty.'] };
  }

  const items: ParsedCsvInventoryRow[] = [];
  const categorySet = new Set<string>();
  const brandSet = new Set<string>();
  const errors: string[] = [];

  // Detect if first row is a header
  const firstLower = lines[0].toLowerCase();
  const hasHeader =
    firstLower.includes('sku') ||
    firstLower.includes('item_name') ||
    firstLower.includes('product') ||
    firstLower.includes('selling_price');

  const startIndex = hasHeader ? 1 : 0;

  for (let i = startIndex; i < lines.length; i++) {
    const rawLine = lines[i];
    const cols = rawLine.split(',').map((c) => c.trim().replace(/^"|"$/g, ''));

    if (cols.length < 2) {
      errors.push(`Row ${i + 1}: Insufficient columns (expected at least SKU and Item Name).`);
      continue;
    }

    const skuCode = cols[0] || `SKU-${businessType.toUpperCase().slice(0, 3)}-${100 + i}`;
    const itemName = cols[1] || '';
    if (!itemName) {
      errors.push(`Row ${i + 1}: Missing item_name.`);
      continue;
    }

    const category = cols[2] || BUSINESS_VERTICAL_CONFIGS[businessType].defaultCategories[0] || 'General';
    const brand = cols[3] || BUSINESS_VERTICAL_CONFIGS[businessType].defaultBrands[0] || 'Generic';
    const costPrice = Math.max(0, Number(cols[4]?.replace(/[^0-9.]/g, '')) || 0);
    const sellingPrice = Math.max(0, Number(cols[5]?.replace(/[^0-9.]/g, '')) || costPrice * 1.25);
    const stockQuantity = Math.max(0, Number(cols[6]?.replace(/[^0-9.]/g, '')) || 10);
    const variantMeta = cols.slice(7).join(', ') || '';

    categorySet.add(category);
    brandSet.add(brand);

    items.push({
      skuCode,
      itemName,
      category,
      brand,
      costPrice,
      sellingPrice,
      stockQuantity,
      variantMeta,
      businessType,
    });
  }

  return {
    items,
    categories: Array.from(categorySet),
    brands: Array.from(brandSet),
    errors,
  };
}

/**
 * Validates branch creation or update form fields, including person-in-charge (branch manager) details.
 */
export function validateBranchFormInput(input: {
  branchName: string;
  locationAddress: string;
  managerName: string;
  managerPhone: string;
}): { valid: boolean; error?: string } {
  if (!input.branchName || input.branchName.trim().length < 3) {
    return { valid: false, error: 'Branch name must be at least 3 characters long.' };
  }
  if (!input.locationAddress || input.locationAddress.trim().length < 5) {
    return { valid: false, error: 'Physical location address is required (min 5 characters).' };
  }
  if (!input.managerName || input.managerName.trim().length < 3) {
    return { valid: false, error: 'Please enter the full name of the Branch Manager in charge.' };
  }
  const cleanPhone = input.managerPhone.replace(/[\s\-()]/g, '');
  if (!cleanPhone || cleanPhone.length < 10) {
    return { valid: false, error: 'Please enter a valid phone number for the Branch Manager in charge.' };
  }
  return { valid: true };
}

/**
 * Computes branch-specific inventory valuation, margin potential, and SKU velocity metrics.
 */
export function computeBranchInventoryPerformance(
  products: Product[],
  branchId: string | 'all'
): {
  totalSkus: number;
  totalUnitsInStock: number;
  totalCostValuation: number;
  totalRetailValuation: number;
  projectedGrossMargin: number;
  lowStockCount: number;
  outOfStockCount: number;
  branchRows: Array<{
    product: Product;
    branchQty: number;
    costValuation: number;
    retailValuation: number;
    unitMargin: number;
    marginPercent: number;
    velocityTag: 'Fast-Moving' | 'Steady' | 'Reorder Soon';
  }>;
} {
  let totalUnitsInStock = 0;
  let totalCostValuation = 0;
  let totalRetailValuation = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;

  const branchRows = products.map((product) => {
    let branchQty = product.stock;
    if (branchId !== 'all') {
      if (product.branchStock && branchId in product.branchStock) {
        branchQty = (product.branchStock as Record<string, number>)[branchId] ?? product.stock;
      } else if (product.branchId && product.branchId === branchId) {
        branchQty = product.stock;
      } else if (product.branchId && product.branchId !== branchId) {
        branchQty = Math.max(4, Math.floor(product.stock * 0.35));
      }
    }

    const costVal = branchQty * product.costPrice;
    const retailVal = branchQty * product.sellingPrice;
    const unitMargin = product.sellingPrice - product.costPrice;
    const marginPercent =
      product.sellingPrice > 0 ? Number(((unitMargin / product.sellingPrice) * 100).toFixed(1)) : 0;

    totalUnitsInStock += branchQty;
    totalCostValuation += costVal;
    totalRetailValuation += retailVal;

    if (branchQty <= 0) {
      outOfStockCount += 1;
    } else if (branchQty <= product.reorderLevel) {
      lowStockCount += 1;
    }

    const velocityTag: 'Fast-Moving' | 'Steady' | 'Reorder Soon' =
      branchQty <= product.reorderLevel
        ? 'Reorder Soon'
        : marginPercent >= 18 || product.sellingPrice >= 10000
          ? 'Fast-Moving'
          : 'Steady';

    return {
      product,
      branchQty,
      costValuation: costVal,
      retailValuation: retailVal,
      unitMargin,
      marginPercent,
      velocityTag,
    };
  });

  return {
    totalSkus: products.length,
    totalUnitsInStock,
    totalCostValuation,
    totalRetailValuation,
    projectedGrossMargin: Math.max(0, totalRetailValuation - totalCostValuation),
    lowStockCount,
    outOfStockCount,
    branchRows,
  };
}
