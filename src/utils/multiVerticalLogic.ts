import { BusinessVerticalType, Product } from '../types/paysync';

export interface VerticalFeatureFlags {
  enableBatchAndExpiry: boolean;
  enablePosExpiryLockout: boolean;
  enableSerialImeiCapture: boolean;
  enableSizeColorVariants: boolean;
  enableRecipeBomDepletion: boolean;
}

export interface VerticalProfileConfig {
  id: BusinessVerticalType;
  label: string;
  shortTag: string;
  badgeColor: string;
  description: string;
  posCatalogSubtitle: string;
  skuAttributeLabel: string;
  skuAttributePlaceholder: string;
  featureFlags: VerticalFeatureFlags;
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
      'High-velocity barcode scanning, single-vs-carton wholesale pricing, FMCG batch & expiry lockout, and multi-till cash float control.',
    posCatalogSubtitle: 'FMCG Barcode & Carton-Break Catalog • Batch & Expiry Lockout Active',
    skuAttributeLabel: 'Packing / Batch & Expiry',
    skuAttributePlaceholder: 'e.g. Batch #B-904 • Carton of 40 pcs',
    featureFlags: {
      enableBatchAndExpiry: true,
      enablePosExpiryLockout: true,
      enableSerialImeiCapture: false,
      enableSizeColorVariants: false,
      enableRecipeBomDepletion: false,
    },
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
      'SUP-IND-40,Indomie Super Pack Carton (40 pcs),Bulk Cartons & Grains,Dufil Prima / Indomie,12400,14500,45,Batch #IND-092 • Carton of 40x120g',
      'SUP-PEAK-400,Peak Full Cream Milk Refill 400g,Provisions & Dairy,FrieslandCampina Peak,4100,4800,80,Batch #PK-441 • Pouch 400g',
      'SUP-GP-SEMO5,Golden Penny Semovita 5kg,Bulk Cartons & Grains,Golden Penny,7800,8900,50,Batch #GP-118 • 5kg Sealed Bag',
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
      'FEFO (First-Expired, First-Out) batch control, POS expired drug lockout, NAFDAC registration tracking, and dosage labels on thermal receipts.',
    posCatalogSubtitle: 'Clinical FEFO & Dosage Catalog • NAFDAC Batch & Expiry Lockout Active',
    skuAttributeLabel: 'Dosage / NAFDAC & Expiry',
    skuAttributePlaceholder: 'e.g. 625mg BD • Batch #AUG-204 • NAFDAC A4-0921',
    featureFlags: {
      enableBatchAndExpiry: true,
      enablePosExpiryLockout: true,
      enableSerialImeiCapture: false,
      enableSizeColorVariants: false,
      enableRecipeBomDepletion: false,
    },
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
        title: '60-Day FEFO Expiry Quarantine Sentinel',
        description:
          'Automatically locks expired batches from POS checkout and triggers 15% WhatsApp clearance campaigns for stock expiring within 60 days.',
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
      'Size/color matrix SKU variant tags, seasonal collection lookbooks, VIP clienteling & gift card vouchers, and zero-leakage branch transfers.',
    posCatalogSubtitle: 'Apparel Size/Color Matrix • VIP Clienteling & Gift Card Redemption',
    skuAttributeLabel: 'Size / Color & Fabric Matrix',
    skuAttributePlaceholder: 'e.g. Size: L • Color: Emerald Indigo • 100% Silk',
    featureFlags: {
      enableBatchAndExpiry: false,
      enablePosExpiryLockout: false,
      enableSerialImeiCapture: false,
      enableSizeColorVariants: true,
      enableRecipeBomDepletion: false,
    },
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
      'Mandatory 15-digit IMEI / Serial number capture at POS checkout, ESC/POS warranty receipt printing, high-value split-tender checkout, and anti-swap audit trails.',
    posCatalogSubtitle: 'IMEI & Serial Verified Catalog • Mandatory 15-Digit IMEI Checkout Guard',
    skuAttributeLabel: 'IMEI / Serial & Warranty',
    skuAttributePlaceholder: 'e.g. IMEI Tracked • 24M Warranty • 256GB Titanium',
    featureFlags: {
      enableBatchAndExpiry: false,
      enablePosExpiryLockout: false,
      enableSerialImeiCapture: true,
      enableSizeColorVariants: false,
      enableRecipeBomDepletion: false,
    },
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
      'GAD-IP16PM-256,Apple iPhone 16 Pro Max (256GB),Smartphones & Tablets,Apple Authorized Selection,1850000,2150000,5,IMEI Tracked • 1Yr Apple Warranty • Natural Titanium',
      'GAD-ORM-27K,Oraimo Traveler 3 Lit 27000mAh PowerBank,Power Banks & Fast Chargers,Oraimo Smart Accessories,21000,29500,42,15W Type-C PD • 365-Day Swap Warranty',
    ],
    suggestedUpgrades: [
      {
        title: 'ESC/POS IMEI & Warranty Certificate Printing',
        description:
          'Binds device 15-digit IMEI/Serial number directly to the customer receipt in JetBrains Mono for anti-swap warranty verification.',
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
      'Mandatory appliance serial number capture at POS checkout, showroom-to-warehouse stock dispatch, wedding/bridal gift cards, and multi-branch showroom reconciliation.',
    posCatalogSubtitle: 'Appliance & Decor Catalog • Serial Warranty & Showroom Fulfillment',
    skuAttributeLabel: 'Specs / Serial & Warranty',
    skuAttributePlaceholder: 'e.g. Serial Tracked • 1500W Copper Motor • 2Yr Warranty',
    featureFlags: {
      enableBatchAndExpiry: false,
      enablePosExpiryLockout: false,
      enableSerialImeiCapture: true,
      enableSizeColorVariants: false,
      enableRecipeBomDepletion: false,
    },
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
      'HOM-BLND-1500,Binatone Heavy-Duty Commercial Blender 2.0L,Kitchen & Small Appliances,Binatone / Scanfrost,58000,79500,22,Serial Tracked • 1500W Copper Motor • 2Yr Warranty',
      'HOM-TEF-10PC,Tefal Non-Stick Induction Cookware Set (10pc),Cookware & Dining Sets,Tefal & Prestige Cookware,95000,132000,14,10-Piece Titanium Coating • Thermo-Signal',
    ],
    suggestedUpgrades: [
      {
        title: 'Showroom Sale → Warehouse Gate-Pass Dispatch',
        description:
          'Prints a dual ESC/POS customer receipt with serial number and warehouse collection gate-pass when bulky appliances are paid for.',
        impactMetric: 'Zero Warehouse Pilferage',
        category: 'Fulfillment Control',
      },
    ],
  },
  qsr_eatery: {
    id: 'qsr_eatery',
    label: 'QSR, Restaurant & Lounge Eatery',
    shortTag: 'QSR & RECIPE BOM',
    badgeColor: 'bg-rose-50 text-rose-800 border-rose-200',
    description:
      'Automated Recipe Bill-of-Materials (BOM) raw ingredient depletion on every POS order, dine-in vs. takeaway ticket routing, and kitchen variance guardrails.',
    posCatalogSubtitle: 'QSR & Hospitality POS • Automated Recipe BOM Raw Ingredient Depletion',
    skuAttributeLabel: 'Recipe BOM / Portion Yield',
    skuAttributePlaceholder: 'e.g. BOM: 250g Basmati + 180g Grilled Chicken + 1 Pack',
    featureFlags: {
      enableBatchAndExpiry: true,
      enablePosExpiryLockout: true,
      enableSerialImeiCapture: false,
      enableSizeColorVariants: false,
      enableRecipeBomDepletion: true,
    },
    defaultCategories: [
      'Signature Rice & Combos',
      'Grills, Shawarma & Burgers',
      'Pastries & Fresh Bakery',
      'Chilled Drinks & Smoothies',
      'Raw Kitchen Ingredients (BOM)',
    ],
    defaultBrands: [
      'Chef Kitchen Signature',
      'FreshGrills Smokehouse',
      'Artisan Bakery',
      'Coca-Cola / Monster Beverage',
    ],
    sampleCsvHeader: 'sku_code,item_name,category,brand,cost_price,selling_price,stock_quantity,variant_meta',
    sampleCsvRows: [
      'QSR-JOL-CMB,Smoky Party Jollof & Quarter Grilled Chicken Combo,Signature Rice & Combos,Chef Kitchen Signature,2400,5500,120,BOM: 250g Rice + 220g Chicken + 50ml Oil + 1 Takeaway Pack',
      'QSR-SHW-SPL,Double Sausage Beef Shawarma Wrap,Grills, Shawarma & Burgers,FreshGrills Smokehouse,1800,4200,85,BOM: 1 Lebanon Bread + 150g Beef + 2 Sausages + Cream',
    ],
    suggestedUpgrades: [
      {
        title: 'Live Recipe BOM Kitchen Variance Sentinel',
        description:
          'Compares theoretical raw ingredient usage (kg of rice, chicken, cooking oil) against physical kitchen closing counts to catch portion theft.',
        impactMetric: '-32% Kitchen Food Cost Leakage',
        category: 'Recipe BOM Control',
      },
    ],
  },
  general_retail: {
    id: 'general_retail',
    label: 'General Retail & Multi-Store',
    shortTag: 'GENERAL RETAIL',
    badgeColor: 'bg-slate-100 text-slate-800 border-slate-300',
    description:
      'Flexible SKU catalog, batch/serial hybrid support, shift-bound POS terminal reconciliation, and multi-branch manager oversight.',
    posCatalogSubtitle: 'Universal Multi-Branch Retail Catalog • Shift Vault & Loyalty Sync',
    skuAttributeLabel: 'Variant / Specification',
    skuAttributePlaceholder: 'e.g. Standard Retail Unit • Fast Moving',
    featureFlags: {
      enableBatchAndExpiry: true,
      enablePosExpiryLockout: true,
      enableSerialImeiCapture: true,
      enableSizeColorVariants: true,
      enableRecipeBomDepletion: false,
    },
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
  solar_energy: {
    id: 'solar_energy',
    label: 'Solar & Energy Dealers',
    shortTag: 'SOLAR & ENERGY',
    badgeColor: 'bg-blue-50 text-blue-800 border-blue-200',
    description:
      'Inverters, lithium batteries, solar panels, DC cables sold per meter or full roll, serial number warranty receipts, proforma quotes, and delivery waybills.',
    posCatalogSubtitle: 'Solar & Energy Catalog • Serial Number Warranty & Roll-to-Meter Selling',
    skuAttributeLabel: 'Capacity / Serial & Warranty',
    skuAttributePlaceholder: 'e.g. 5kVA 48V Hybrid • 24M Warranty • Serial Tracked',
    featureFlags: {
      enableBatchAndExpiry: false,
      enablePosExpiryLockout: false,
      enableSerialImeiCapture: true,
      enableSizeColorVariants: false,
      enableRecipeBomDepletion: false,
    },
    defaultCategories: [
      'Solar & Energy',
      'Inverters & Hybrid',
      'Lithium Batteries',
      'Solar Panels',
      'Cables & Breakers',
    ],
    defaultBrands: [
      'Felicity Solar',
      'Luminous Power Tech',
      'Deye Hybrid Systems',
      'Jinko Solar',
      'Canadian Solar',
    ],
    sampleCsvHeader: 'sku_code,item_name,category,brand,cost_price,selling_price,stock_quantity,variant_meta',
    sampleCsvRows: [
      'SOL-FEL-5KVA,Felicity 5kVA 48V Hybrid Solar Inverter,Inverters & Hybrid,Felicity Solar,485000,590000,12,Serial Tracked • 24M Warranty',
      'SOL-CBL-6MM,6mm Armored Solar DC Cable,Cables & Breakers,Luminous Power Tech,1750,2400,300,Sold by Meter or 100m Roll',
    ],
    suggestedUpgrades: [
      {
        title: 'Automated Serial Number & Warranty Expiry Printing',
        description:
          'Prints exact inverter and lithium battery serial numbers with calculated warranty valid-until dates on every A4 & thermal receipt.',
        impactMetric: '100% Warranty Traceability',
        category: 'Solar Serialization',
      },
    ],
  },
  wholesale_fmcg: {
    id: 'wholesale_fmcg',
    label: 'B2B / FMCG Distributors',
    shortTag: 'WHOLESALE & FMCG',
    badgeColor: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    description:
      'Carton-to-unit dual stock tracking, 1-click Retail vs. Wholesale price tier switcher, B2B credit limit guardrails, and price-free driver waybills.',
    posCatalogSubtitle: 'B2B Wholesale & FMCG Catalog • Carton/Unit Dual Stock & Trade Credit Guard',
    skuAttributeLabel: 'Pack / Carton & Batch',
    skuAttributePlaceholder: 'e.g. Carton of 40 • Wholesale Trade Tier',
    featureFlags: {
      enableBatchAndExpiry: true,
      enablePosExpiryLockout: true,
      enableSerialImeiCapture: false,
      enableSizeColorVariants: false,
      enableRecipeBomDepletion: false,
    },
    defaultCategories: [
      'Bulk Cartons & Grains',
      'Provisions & Dairy',
      'Beverages & Drinks',
      'Food & Grains',
      'Toiletries & Household',
    ],
    defaultBrands: [
      'Dangote Group',
      'Dufil Prima / Indomie',
      'Golden Penny',
      'FrieslandCampina Peak',
      'Nestle Nigeria',
    ],
    sampleCsvHeader: 'sku_code,item_name,category,brand,cost_price,selling_price,stock_quantity,variant_meta',
    sampleCsvRows: [
      'FMCG-IND-40,Indomie Super Pack (Carton of 40),Bulk Cartons & Grains,Dufil Prima / Indomie,310,400,480,Carton of 40 Packs',
    ],
    suggestedUpgrades: [
      {
        title: 'B2B Trade Credit Limit & Part-Payment Guard',
        description:
          'Automatically enforces per-distributor credit ceilings at POS checkout and requires Manager approval when exceeded.',
        impactMetric: 'Zero Bad Debt Leakage',
        category: 'Trade Credit Control',
      },
    ],
  },
  liquor_drinks: {
    id: 'liquor_drinks',
    label: 'Wholesale & Liquor Stores',
    shortTag: 'LIQUOR & DRINKS',
    badgeColor: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    description:
      'Live Crate + Bottle dual inventory breakdown (e.g. 14 Crates, 5 Bottles), instant POS Crate/Bottle pill toggle, and lounge/event proforma quotes.',
    posCatalogSubtitle: 'Wholesale Liquor & Beverage Catalog • Crate-to-Bottle Dual Pool Active',
    skuAttributeLabel: 'Bottle / Crate Ratio',
    skuAttributePlaceholder: 'e.g. 60cl Bottle • Crate of 12',
    featureFlags: {
      enableBatchAndExpiry: true,
      enablePosExpiryLockout: false,
      enableSerialImeiCapture: false,
      enableSizeColorVariants: false,
      enableRecipeBomDepletion: false,
    },
    defaultCategories: [
      'Drinks & Alcohol',
      'Beverages & Drinks',
      'Spirits & Wine',
      'Soft Drinks & Malt',
      'Bulk Crates',
    ],
    defaultBrands: [
      'Nigerian Breweries',
      'Guinness / Diageo',
      'International Breweries',
      'Hennessy / Moet',
      'Coca-Cola HBC',
    ],
    sampleCsvHeader: 'sku_code,item_name,category,brand,cost_price,selling_price,stock_quantity,variant_meta',
    sampleCsvRows: [
      'LIQ-TRP-60,Trophy Lager Beer 60cl,Drinks & Alcohol,International Breweries,650,900,173,Crate of 12 Bottles',
    ],
    suggestedUpgrades: [
      {
        title: 'Single-Pool Crate & Bottle Depletion',
        description:
          'Deducts 12 bottles when 1 Crate is sold and 1 bottle when a single is sold from one unified stock pool.',
        impactMetric: '100% Crate Reconciliation',
        category: 'Beverage Logistics',
      },
    ],
  },
  hardware_building: {
    id: 'hardware_building',
    label: 'Hardware & Building Materials',
    shortTag: 'HARDWARE & BUILDING',
    badgeColor: 'bg-slate-100 text-slate-800 border-slate-300',
    description:
      'Cement bags/pallets, decimal quantities for cables/pipes/paint (e.g. 2.5m), power tool serial warranties, formal contractor quotes, and price-free waybills.',
    posCatalogSubtitle: 'Hardware & Building Materials • Fractional Qty, Pallets & Waybills Active',
    skuAttributeLabel: 'Unit / Pack & Warranty',
    skuAttributePlaceholder: 'e.g. 50kg Bag • Pallet of 50 • Contractor Wholesale',
    featureFlags: {
      enableBatchAndExpiry: false,
      enablePosExpiryLockout: false,
      enableSerialImeiCapture: true,
      enableSizeColorVariants: false,
      enableRecipeBomDepletion: false,
    },
    defaultCategories: [
      'Building Materials',
      'Electrical & Cables',
      'Plumbing & Pipes',
      'Power Tools',
      'Paints & Finishes',
    ],
    defaultBrands: [
      'Dangote Cement',
      'Lafarge Africa',
      'Bosch Professional',
      'Coleman Wires & Cables',
      'Berger Paints',
    ],
    sampleCsvHeader: 'sku_code,item_name,category,brand,cost_price,selling_price,stock_quantity,variant_meta',
    sampleCsvRows: [
      'HRD-DNG-50,Dangote 3X Portland Cement 50kg,Building Materials,Dangote Cement,7600,8800,250,50kg Bag • Pallet of 50',
    ],
    suggestedUpgrades: [
      {
        title: 'Price-Free Warehouse Delivery Waybill',
        description:
          'Prints an A4 warehouse dispatch waybill with item quantities and serial numbers while hiding all prices from drivers and site loaders.',
        impactMetric: 'Secure Site Dispatch',
        category: 'Contractor Logistics',
      },
    ],
  },
};

export function getVerticalFeatureFlags(businessType: BusinessVerticalType): VerticalFeatureFlags {
  return (
    BUSINESS_VERTICAL_CONFIGS[businessType]?.featureFlags ||
    BUSINESS_VERTICAL_CONFIGS.supermarket.featureFlags
  );
}

/**
 * Checks if a product's expiryDate is strictly in the past relative to referenceDate.
 */
export function isProductExpired(expiryDate?: string, referenceDate: Date = new Date()): boolean {
  if (!expiryDate || expiryDate === 'N/A' || expiryDate.trim() === '') return false;
  const parsed = new Date(expiryDate);
  if (Number.isNaN(parsed.getTime())) return false;
  // Compare end of expiry day against referenceDate
  const expiryEnd = new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate(), 23, 59, 59, 999);
  return expiryEnd.getTime() < referenceDate.getTime();
}

/**
 * Computes days until expiry (negative if already expired, null if no valid expiry date).
 */
export function getDaysUntilExpiry(expiryDate?: string, referenceDate: Date = new Date()): number | null {
  if (!expiryDate || expiryDate === 'N/A' || expiryDate.trim() === '') return null;
  const parsed = new Date(expiryDate);
  if (Number.isNaN(parsed.getTime())) return null;
  const diffMs = parsed.getTime() - referenceDate.getTime();
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

/**
 * Checks if a product is not yet expired, but expiring within `daysThreshold` days (default 60 days).
 */
export function isProductNearExpiry(
  expiryDate?: string,
  daysThreshold = 60,
  referenceDate: Date = new Date()
): boolean {
  if (isProductExpired(expiryDate, referenceDate)) return false;
  const days = getDaysUntilExpiry(expiryDate, referenceDate);
  if (days === null) return false;
  return days >= 0 && days <= daysThreshold;
}

/**
 * Validates a 15-digit IMEI or appliance Serial Number captured at POS checkout.
 */
export function validateSerialOrImei(rawInput: string): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  const normalized = (rawInput || '').trim().toUpperCase().replace(/\s+/g, '');
  if (!normalized) {
    return {
      valid: false,
      normalized: '',
      error: 'IMEI or Serial Number is required before adding this serialized item to the cart.',
    };
  }
  const digitsOnly = normalized.replace(/[^0-9]/g, '');
  if (digitsOnly.length === 15) {
    return { valid: true, normalized: digitsOnly };
  }
  if (normalized.length >= 8 && /^[A-Z0-9-]+$/.test(normalized)) {
    return { valid: true, normalized };
  }
  return {
    valid: false,
    normalized,
    error: 'Enter a valid 15-digit IMEI (e.g. 358920104829104) or alphanumeric appliance Serial Number (min 8 chars).',
  };
}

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
  managerEmail?: string;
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
  if (input.managerEmail && input.managerEmail.trim().length > 0 && !input.managerEmail.includes('@')) {
    return { valid: false, error: 'Please enter a valid email address for the Branch Manager.' };
  }
  return { valid: true };
}

/**
 * Computes branch-specific inventory valuation, margin potential, SKU performance KPIs, and expiry alerts.
 */
export function computeBranchInventoryPerformance(
  products: Product[],
  branchId: string | 'all',
  referenceDate: Date = new Date()
): {
  totalSkus: number;
  totalUnitsInStock: number;
  totalCostValuation: number;
  totalRetailValuation: number;
  projectedGrossMargin: number;
  lowStockCount: number;
  outOfStockCount: number;
  nearExpiryCount: number;
  expiredCount: number;
  deadSlowStockCount: number;
  topPerformingByRevenue: Array<{
    product: Product;
    branchQty: number;
    unitsSold: number;
    revenueGenerated: number;
    marginPercent: number;
  }>;
  fastestMovingByUnits: Array<{
    product: Product;
    branchQty: number;
    unitsSold: number;
    revenueGenerated: number;
  }>;
  deadSlowStockSkus: Array<{
    product: Product;
    branchQty: number;
    unitsSold: number;
    capitalTiedUp: number;
  }>;
  nearExpirySkus: Array<{
    product: Product;
    branchQty: number;
    daysLeft: number;
    isExpired: boolean;
  }>;
  branchRows: Array<{
    product: Product;
    branchQty: number;
    costValuation: number;
    retailValuation: number;
    unitMargin: number;
    marginPercent: number;
    unitsSold: number;
    revenueGenerated: number;
    daysUntilExpiry: number | null;
    isExpired: boolean;
    isNearExpiry: boolean;
    velocityTag: 'Fast-Moving' | 'Steady' | 'Dead/Slow Stock' | 'Reorder Soon';
  }>;
} {
  let totalUnitsInStock = 0;
  let totalCostValuation = 0;
  let totalRetailValuation = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;
  let nearExpiryCount = 0;
  let expiredCount = 0;
  let deadSlowStockCount = 0;

  const branchMultiplier =
    branchId === 'all' ? 1 : branchId === 'ikeja' ? 0.52 : branchId === 'alaba' ? 0.31 : 0.17;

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

    const baseUnitsSold =
      product.totalUnitsSold !== undefined
        ? product.totalUnitsSold
        : Math.max(2, Math.round((120 - Math.min(100, product.stock)) * 1.4));
    const unitsSold = Math.max(1, Math.round(baseUnitsSold * branchMultiplier));
    const baseRevenue =
      product.totalRevenueGenerated !== undefined
        ? product.totalRevenueGenerated
        : baseUnitsSold * product.sellingPrice;
    const revenueGenerated = Math.round(baseRevenue * branchMultiplier);

    const expired = isProductExpired(product.expiryDate, referenceDate);
    const nearExpiry = isProductNearExpiry(product.expiryDate, 60, referenceDate);
    const daysUntilExpiry = getDaysUntilExpiry(product.expiryDate, referenceDate);

    if (expired) expiredCount += 1;
    if (nearExpiry) nearExpiryCount += 1;

    totalUnitsInStock += branchQty;
    totalCostValuation += costVal;
    totalRetailValuation += retailVal;

    if (branchQty <= 0) {
      outOfStockCount += 1;
    } else if (branchQty <= product.reorderLevel) {
      lowStockCount += 1;
    }

    const isDeadSlow = branchQty > product.reorderLevel * 2 && unitsSold <= 12;
    if (isDeadSlow) {
      deadSlowStockCount += 1;
    }

    const velocityTag: 'Fast-Moving' | 'Steady' | 'Dead/Slow Stock' | 'Reorder Soon' =
      branchQty <= product.reorderLevel
        ? 'Reorder Soon'
        : isDeadSlow
          ? 'Dead/Slow Stock'
          : unitsSold >= 45 || marginPercent >= 22
            ? 'Fast-Moving'
            : 'Steady';

    return {
      product,
      branchQty,
      costValuation: costVal,
      retailValuation: retailVal,
      unitMargin,
      marginPercent,
      unitsSold,
      revenueGenerated,
      daysUntilExpiry,
      isExpired: expired,
      isNearExpiry: nearExpiry,
      velocityTag,
    };
  });

  const topPerformingByRevenue = [...branchRows]
    .sort((a, b) => b.revenueGenerated - a.revenueGenerated)
    .slice(0, 6)
    .map((r) => ({
      product: r.product,
      branchQty: r.branchQty,
      unitsSold: r.unitsSold,
      revenueGenerated: r.revenueGenerated,
      marginPercent: r.marginPercent,
    }));

  const fastestMovingByUnits = [...branchRows]
    .sort((a, b) => b.unitsSold - a.unitsSold)
    .slice(0, 6)
    .map((r) => ({
      product: r.product,
      branchQty: r.branchQty,
      unitsSold: r.unitsSold,
      revenueGenerated: r.revenueGenerated,
    }));

  const deadSlowStockSkus = [...branchRows]
    .filter((r) => r.velocityTag === 'Dead/Slow Stock' || r.unitsSold <= 18)
    .sort((a, b) => a.unitsSold - b.unitsSold)
    .slice(0, 6)
    .map((r) => ({
      product: r.product,
      branchQty: r.branchQty,
      unitsSold: r.unitsSold,
      capitalTiedUp: r.costValuation,
    }));

  const nearExpirySkus = [...branchRows]
    .filter((r) => r.isExpired || r.isNearExpiry)
    .sort((a, b) => (a.daysUntilExpiry ?? 999) - (b.daysUntilExpiry ?? 999))
    .map((r) => ({
      product: r.product,
      branchQty: r.branchQty,
      daysLeft: r.daysUntilExpiry ?? 0,
      isExpired: r.isExpired,
    }));

  return {
    totalSkus: products.length,
    totalUnitsInStock,
    totalCostValuation,
    totalRetailValuation,
    projectedGrossMargin: Math.max(0, totalRetailValuation - totalCostValuation),
    lowStockCount,
    outOfStockCount,
    nearExpiryCount,
    expiredCount,
    deadSlowStockCount,
    topPerformingByRevenue,
    fastestMovingByUnits,
    deadSlowStockSkus,
    nearExpirySkus,
    branchRows,
  };
}
