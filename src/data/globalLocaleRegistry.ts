/**
 * MbiteOS Global Country (ISO 3166-1 alpha-2) & Currency (ISO 4217) Registry
 * Covers all ~197 sovereign countries/territories and ~162 active world currencies.
 */

export type GlobalRegion =
  | 'Africa'
  | 'Europe'
  | 'North America'
  | 'Middle East'
  | 'Asia-Pacific'
  | 'Latin America';

export type DateFormatStyle = 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD';
export type PaperSizeFormat = 'A4' | 'LETTER';
export type TaxMode = 'inclusive' | 'exclusive';

export interface TaxComponent {
  id: string;
  name: string;
  ratePercent: number;
}

export interface GlobalCountryEntry {
  iso2: string;
  name: string;
  region: GlobalRegion;
  dialCode: string;
  flag: string;
  defaultCurrency: string;
  locale: string;
  dateFormat: DateFormatStyle;
  paperSize: PaperSizeFormat;
  taxLabel: string;
  taxIdLabel: string;
  taxAuthority: string;
  defaultTaxRate: number;
  defaultTaxMode: TaxMode;
  localPaymentLabels: string[];
}

export interface GlobalCurrencyEntry {
  code: string;
  name: string;
  symbol: string;
  decimals: 0 | 2 | 3;
  pdfSafeCode: string;
  usdRate: number;
}

export type PaymentRailGroupId = 'global' | 'africa' | 'mena' | 'asia_latam';

export interface GlobalPaymentRailProvider {
  id: string;
  name: string;
  group: PaymentRailGroupId;
  groupLabel: string;
  regionCoverage: string;
  supportedMethods: string[];
  defaultSettlementDays: string;
  sampleCredentialLabel: string;
  sampleCredentialPlaceholder: string;
  recommendedForRegions: GlobalRegion[];
  recommendedCountries?: string[];
}

/**
 * Converts an ISO 3166-1 alpha-2 code (e.g. 'US', 'NG', 'GB') to its Unicode flag emoji.
 */
export function iso2ToFlagEmoji(iso2: string): string {
  const clean = (iso2 || '').trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(clean)) return '🌐';
  return String.fromCodePoint(
    0x1f1e6 + clean.charCodeAt(0) - 65,
    0x1f1e6 + clean.charCodeAt(1) - 65
  );
}

// ============================================================================
// 1. ALL ACTIVE WORLD CURRENCIES (ISO 4217 — 162 Currencies)
// Strictly:
// - 0 decimals: JPY, KRW, XOF, XAF, UGX, RWF, VND, CLP, BIF, DJF, GNF, ISK, KMF, PYG, VUV, XPF
// - 3 decimals: KWD, BHD, OMR, JOD, TND, LYD, IQD
// - 2 decimals: All standard currencies
// ============================================================================

type RawCurrencyTuple = [
  code: string,
  name: string,
  symbol: string,
  decimals: 0 | 2 | 3,
  usdRate: number
];

const RAW_CURRENCIES: RawCurrencyTuple[] = [
  ['AED', 'UAE Dirham', 'AED', 2, 3.6725],
  ['AFN', 'Afghan Afghani', '؋', 2, 70.5],
  ['ALL', 'Albanian Lek', 'L', 2, 92.5],
  ['AMD', 'Armenian Dram', '֏', 2, 388.0],
  ['ANG', 'Netherlands Antillean Guilder', 'ƒ', 2, 1.79],
  ['AOA', 'Angolan Kwanza', 'Kz', 2, 912.0],
  ['ARS', 'Argentine Peso', '$', 2, 1020.0],
  ['AUD', 'Australian Dollar', 'A$', 2, 1.54],
  ['AWG', 'Aruban Florin', 'ƒ', 2, 1.79],
  ['AZN', 'Azerbaijani Manat', '₼', 2, 1.7],
  ['BAM', 'Bosnia-Herzegovina Convertible Mark', 'KM', 2, 1.81],
  ['BBD', 'Barbadian Dollar', 'Bds$', 2, 2.0],
  ['BDT', 'Bangladeshi Taka', '৳', 2, 119.5],
  ['BGN', 'Bulgarian Lev', 'лв', 2, 1.81],
  ['BHD', 'Bahraini Dinar', 'BHD', 3, 0.376],
  ['BIF', 'Burundian Franc', 'FBu', 0, 2900.0],
  ['BMD', 'Bermudian Dollar', '$', 2, 1.0],
  ['BND', 'Brunei Dollar', 'B$', 2, 1.34],
  ['BOB', 'Bolivian Boliviano', 'Bs.', 2, 6.91],
  ['BRL', 'Brazilian Real', 'R$', 2, 5.8],
  ['BSD', 'Bahamian Dollar', '$', 2, 1.0],
  ['BTN', 'Bhutanese Ngultrum', 'Nu.', 2, 84.5],
  ['BWP', 'Botswana Pula', 'P', 2, 13.6],
  ['BYN', 'Belarusian Ruble', 'Br', 2, 3.27],
  ['BZD', 'Belize Dollar', 'BZ$', 2, 2.0],
  ['CAD', 'Canadian Dollar', 'CA$', 2, 1.4],
  ['CDF', 'Congolese Franc', 'FC', 2, 2850.0],
  ['CHF', 'Swiss Franc', 'CHF', 2, 0.88],
  ['CLP', 'Chilean Peso', 'CLP$', 0, 975.0],
  ['CNY', 'Chinese Yuan Renminbi', '¥', 2, 7.24],
  ['COP', 'Colombian Peso', 'COP$', 2, 4380.0],
  ['CRC', 'Costa Rican Colón', '₡', 2, 512.0],
  ['CUP', 'Cuban Peso', '$', 2, 24.0],
  ['CVE', 'Cape Verdean Escudo', 'Esc', 2, 102.0],
  ['CZK', 'Czech Koruna', 'Kč', 2, 23.8],
  ['DJF', 'Djiboutian Franc', 'Fdj', 0, 177.7],
  ['DKK', 'Danish Krone', 'kr', 2, 6.92],
  ['DOP', 'Dominican Peso', 'RD$', 2, 60.2],
  ['DZD', 'Algerian Dinar', 'DZD', 2, 133.5],
  ['EGP', 'Egyptian Pound', 'E£', 2, 49.5],
  ['ERN', 'Eritrean Nakfa', 'Nfk', 2, 15.0],
  ['ETB', 'Ethiopian Birr', 'Br', 2, 124.0],
  ['EUR', 'Euro', '€', 2, 0.92],
  ['FJD', 'Fijian Dollar', 'FJ$', 2, 2.26],
  ['FKP', 'Falkland Islands Pound', '£', 2, 0.79],
  ['GBP', 'British Pound Sterling', '£', 2, 0.79],
  ['GEL', 'Georgian Lari', '₾', 2, 2.74],
  ['GHS', 'Ghanaian Cedi', 'GH₵', 2, 15.5],
  ['GIP', 'Gibraltar Pound', '£', 2, 0.79],
  ['GMD', 'Gambian Dalasi', 'D', 2, 71.0],
  ['GNF', 'Guinean Franc', 'FG', 0, 8600.0],
  ['GTQ', 'Guatemalan Quetzal', 'Q', 2, 7.72],
  ['GYD', 'Guyanese Dollar', 'G$', 2, 209.0],
  ['HKD', 'Hong Kong Dollar', 'HK$', 2, 7.78],
  ['HNL', 'Honduran Lempira', 'L', 2, 25.2],
  ['HTG', 'Haitian Gourde', 'G', 2, 131.0],
  ['HUF', 'Hungarian Forint', 'Ft', 2, 385.0],
  ['IDR', 'Indonesian Rupiah', 'Rp', 2, 15850.0],
  ['ILS', 'Israeli New Shekel', '₪', 2, 3.72],
  ['INR', 'Indian Rupee', '₹', 2, 84.5],
  ['IQD', 'Iraqi Dinar', 'IQD', 3, 1310.0],
  ['IRR', 'Iranian Rial', 'IRR', 2, 42000.0],
  ['ISK', 'Icelandic Króna', 'kr', 0, 138.0],
  ['JMD', 'Jamaican Dollar', 'J$', 2, 157.0],
  ['JOD', 'Jordanian Dinar', 'JOD', 3, 0.709],
  ['JPY', 'Japanese Yen', '¥', 0, 153.0],
  ['KES', 'Kenyan Shilling', 'KSh', 2, 129.0],
  ['KGS', 'Kyrgyzstani Som', 'с', 2, 86.5],
  ['KHR', 'Cambodian Riel', '៛', 2, 4050.0],
  ['KMF', 'Comorian Franc', 'CF', 0, 455.0],
  ['KPW', 'North Korean Won', '₩', 2, 900.0],
  ['KRW', 'South Korean Won', '₩', 0, 1395.0],
  ['KWD', 'Kuwaiti Dinar', 'KWD', 3, 0.307],
  ['KYD', 'Cayman Islands Dollar', 'CI$', 2, 0.833],
  ['KZT', 'Kazakhstani Tenge', '₸', 2, 495.0],
  ['LAK', 'Lao Kip', '₭', 2, 21900.0],
  ['LBP', 'Lebanese Pound', 'L£', 2, 89500.0],
  ['LKR', 'Sri Lankan Rupee', 'Rs', 2, 293.0],
  ['LRD', 'Liberian Dollar', 'L$', 2, 193.0],
  ['LSL', 'Lesotho Loti', 'L', 2, 18.2],
  ['LYD', 'Libyan Dinar', 'LYD', 3, 4.86],
  ['MAD', 'Moroccan Dirham', 'MAD', 2, 9.95],
  ['MDL', 'Moldovan Leu', 'L', 2, 18.1],
  ['MGA', 'Malagasy Ariary', 'Ar', 2, 4650.0],
  ['MKD', 'Macedonian Denar', 'ден', 2, 57.1],
  ['MMK', 'Myanmar Kyat', 'K', 2, 2100.0],
  ['MNT', 'Mongolian Tögrög', '₮', 2, 3420.0],
  ['MOP', 'Macanese Pataca', 'MOP$', 2, 8.01],
  ['MRU', 'Mauritanian Ouguiya', 'UM', 2, 39.8],
  ['MUR', 'Mauritian Rupee', '₨', 2, 46.5],
  ['MVR', 'Maldivian Rufiyaa', 'Rf', 2, 15.4],
  ['MWK', 'Malawian Kwacha', 'MK', 2, 1735.0],
  ['MXN', 'Mexican Peso', 'MX$', 2, 20.3],
  ['MYR', 'Malaysian Ringgit', 'RM', 2, 4.45],
  ['MZN', 'Mozambican Metical', 'MT', 2, 63.9],
  ['NAD', 'Namibian Dollar', 'N$', 2, 18.2],
  ['NGN', 'Nigerian Naira', '₦', 2, 1600.0],
  ['NIO', 'Nicaraguan Córdoba', 'C$', 2, 36.8],
  ['NOK', 'Norwegian Krone', 'kr', 2, 11.05],
  ['NPR', 'Nepalese Rupee', 'Rs', 2, 135.2],
  ['NZD', 'New Zealand Dollar', 'NZ$', 2, 1.69],
  ['OMR', 'Omani Rial', 'OMR', 3, 0.385],
  ['PAB', 'Panamanian Balboa', 'B/.', 2, 1.0],
  ['PEN', 'Peruvian Sol', 'S/', 2, 3.77],
  ['PGK', 'Papua New Guinean Kina', 'K', 2, 3.96],
  ['PHP', 'Philippine Peso', '₱', 2, 58.6],
  ['PKR', 'Pakistani Rupee', 'Rs', 2, 278.0],
  ['PLN', 'Polish Złoty', 'zł', 2, 4.08],
  ['PYG', 'Paraguayan Guaraní', '₲', 0, 7820.0],
  ['QAR', 'Qatari Riyal', 'QAR', 2, 3.64],
  ['RON', 'Romanian Leu', 'lei', 2, 4.62],
  ['RSD', 'Serbian Dinar', 'din', 2, 108.5],
  ['RUB', 'Russian Ruble', '₽', 2, 99.0],
  ['RWF', 'Rwandan Franc', 'FRw', 0, 1365.0],
  ['SAR', 'Saudi Riyal', 'SAR', 2, 3.75],
  ['SBD', 'Solomon Islands Dollar', 'SI$', 2, 8.45],
  ['SCR', 'Seychellois Rupee', '₨', 2, 13.7],
  ['SDG', 'Sudanese Pound', 'SDG', 2, 601.0],
  ['SEK', 'Swedish Krona', 'kr', 2, 10.9],
  ['SGD', 'Singapore Dollar', 'S$', 2, 1.34],
  ['SHP', 'Saint Helena Pound', '£', 2, 0.79],
  ['SLE', 'Sierra Leonean Leone', 'Le', 2, 22.6],
  ['SOS', 'Somali Shilling', 'Sh', 2, 571.0],
  ['SRD', 'Surinamese Dollar', '$', 2, 35.2],
  ['SSP', 'South Sudanese Pound', 'SSP', 2, 3500.0],
  ['STN', 'São Tomé and Príncipe Dobra', 'Db', 2, 22.7],
  ['SYP', 'Syrian Pound', 'S£', 2, 13000.0],
  ['SZL', 'Eswatini Lilangeni', 'E', 2, 18.2],
  ['THB', 'Thai Baht', '฿', 2, 34.6],
  ['TJS', 'Tajikistani Somoni', 'SM', 2, 10.7],
  ['TMT', 'Turkmenistani Manat', 'm', 2, 3.5],
  ['TND', 'Tunisian Dinar', 'TND', 3, 3.12],
  ['TOP', 'Tongan Paʻanga', 'T$', 2, 2.36],
  ['TRY', 'Turkish Lira', '₺', 2, 34.6],
  ['TTD', 'Trinidad and Tobago Dollar', 'TT$', 2, 6.79],
  ['TWD', 'New Taiwan Dollar', 'NT$', 2, 32.5],
  ['TZS', 'Tanzanian Shilling', 'TSh', 2, 2650.0],
  ['UAH', 'Ukrainian Hryvnia', '₴', 2, 41.3],
  ['UGX', 'Ugandan Shilling', 'USh', 0, 3680.0],
  ['USD', 'US Dollar', '$', 2, 1.0],
  ['UYU', 'Uruguayan Peso', '$U', 2, 42.5],
  ['UZS', 'Uzbekistani Som', "so'm", 2, 12800.0],
  ['VES', 'Venezuelan Bolívar', 'Bs.S', 2, 46.5],
  ['VND', 'Vietnamese Đồng', '₫', 0, 25400.0],
  ['VUV', 'Vanuatu Vatu', 'VT', 0, 120.0],
  ['WST', 'Samoan Tālā', 'WS$', 2, 2.75],
  ['XAF', 'Central African CFA Franc', 'FCFA', 0, 606.0],
  ['XCD', 'East Caribbean Dollar', 'EC$', 2, 2.7],
  ['XOF', 'West African CFA Franc', 'CFA', 0, 606.0],
  ['XPF', 'CFP Franc', 'CFPF', 0, 110.5],
  ['YER', 'Yemeni Rial', 'YER', 2, 250.0],
  ['ZAR', 'South African Rand', 'R', 2, 18.2],
  ['ZMW', 'Zambian Kwacha', 'ZK', 2, 27.1],
  ['ZWL', 'Zimbabwean Gold / Dollar', 'ZiG', 2, 25.5],
  // Widely traded regional / additional ISO 4217 entries
  ['CUC', 'Cuban Convertible Peso', 'CUC$', 2, 1.0],
  ['GGP', 'Guernsey Pound', '£', 2, 0.79],
  ['IMP', 'Isle of Man Pound', '£', 2, 0.79],
  ['JEP', 'Jersey Pound', '£', 2, 0.79],
  ['SVC', 'Salvadoran Colón', '₡', 2, 8.75],
  ['XDR', 'IMF Special Drawing Rights', 'XDR', 2, 0.76],
  ['USDT', 'Tether USD (Digital Settlement)', 'USDT', 2, 1.0],
  ['USDC', 'USD Coin (Digital Settlement)', 'USDC', 2, 1.0],
];

export const GLOBAL_CURRENCIES_LIST: GlobalCurrencyEntry[] = RAW_CURRENCIES.map(
  ([code, name, symbol, decimals, usdRate]) => ({
    code,
    name,
    symbol,
    decimals,
    pdfSafeCode: code.toUpperCase(),
    usdRate,
  })
);

export const GLOBAL_CURRENCIES_MAP: Record<string, GlobalCurrencyEntry> = Object.fromEntries(
  GLOBAL_CURRENCIES_LIST.map((c) => [c.code, c])
);

// ============================================================================
// 2. ALL SOVEREIGN COUNTRIES & TERRITORIES (ISO 3166-1 alpha-2 — 199 Entries)
// ============================================================================

type RawCountryTuple = [
  iso2: string,
  name: string,
  region: GlobalRegion,
  dialCode: string,
  defaultCurrency: string,
  dateFormat: DateFormatStyle,
  paperSize: PaperSizeFormat,
  taxLabel: string,
  taxIdLabel: string,
  defaultTaxRate: number,
  defaultTaxMode: TaxMode,
  taxAuthority?: string,
  locale?: string
];

const COUNTRY_PAYMENT_OVERRIDES: Record<string, string[]> = {
  US: ['Cash', 'Card / Tap to Pay', 'ACH / Zelle', 'Digital Wallet'],
  GB: ['Cash', 'Card / Contactless', 'Faster Payments', 'Apple / Google Pay'],
  NG: ['Cash', 'Bank Transfer', 'Card / POS Terminal', 'Mobile Money'],
  KE: ['Cash', 'M-Pesa', 'Card / POS', 'Bank Transfer'],
  GH: ['Cash', 'Mobile Money (MoMo)', 'Card / POS', 'Instant Bank Transfer'],
  ZA: ['Cash', 'Card / Tap to Pay', 'Instant EFT', 'SnapScan / QR'],
  IN: ['Cash', 'UPI', 'Card / POS', 'Bank Transfer'],
  AE: ['Cash', 'Card / Contactless', 'Apple / Google Pay', 'Bank Transfer'],
  SA: ['Cash', 'Mada / Card', 'STC Pay / Apple Pay', 'Bank Transfer'],
  DE: ['Cash', 'EC / Girocard', 'SEPA Instant', 'Apple / Google Pay'],
  FR: ['Cash', 'Carte Bancaire', 'SEPA Transfer', 'Apple / Google Pay'],
  CA: ['Cash', 'Card / Interac Tap', 'Interac e-Transfer', 'Digital Wallet'],
  AU: ['Cash', 'EFTPOS / Card', 'PayID / Osko', 'Apple / Google Pay'],
  JP: ['Cash', 'Card / Contactless', 'PayPay / Suica', 'Bank Transfer'],
  BR: ['Cash', 'Pix', 'Credit / Debit Card', 'Boleto / Transfer'],
  SG: ['Cash', 'PayNow QR', 'Card / Contactless', 'GrabPay / Wallet'],
  CN: ['Cash', 'Alipay', 'WeChat Pay', 'UnionPay Card'],
  KR: ['Cash', 'Card / Contactless', 'KakaoPay / Naver Pay', 'Bank Transfer'],
  MX: ['Cash', 'Card / Contactless', 'SPEI / CoDi', 'Digital Wallet'],
  NL: ['Cash', 'iDEAL', 'Card / Contactless', 'SEPA Transfer'],
  SE: ['Cash', 'Swish', 'Card / Contactless', 'Bank Transfer'],
  PL: ['Cash', 'BLIK', 'Card / Contactless', 'Bank Transfer'],
  EG: ['Cash', 'InstaPay', 'Card / Meeza', 'Vodafone Cash'],
  TZ: ['Cash', 'M-Pesa / Tigo Pesa', 'Card / POS', 'Bank Transfer'],
  UG: ['Cash', 'MTN / Airtel MoMo', 'Card / POS', 'Bank Transfer'],
  RW: ['Cash', 'MTN MoMo', 'Card / POS', 'Bank Transfer'],
  PH: ['Cash', 'GCash / Maya', 'Card / POS', 'InstaPay Transfer'],
  ID: ['Cash', 'QRIS / GoPay', 'Card / POS', 'Bank Transfer'],
  TH: ['Cash', 'PromptPay QR', 'Card / Contactless', 'Bank Transfer'],
  MY: ['Cash', 'DuitNow QR', 'Card / Contactless', 'Bank Transfer'],
  PK: ['Cash', 'JazzCash / EasyPaisa', 'RAAST Transfer', 'Card / POS'],
};

function defaultPaymentsForRegion(region: GlobalRegion): string[] {
  switch (region) {
    case 'Africa':
      return ['Cash', 'Mobile Money', 'Card / POS Terminal', 'Bank Transfer'];
    case 'Europe':
      return ['Cash', 'Card / Contactless', 'SEPA / Instant Transfer', 'Digital Wallet'];
    case 'North America':
      return ['Cash', 'Card / Tap to Pay', 'Bank Transfer', 'Digital Wallet'];
    case 'Middle East':
      return ['Cash', 'Card / Contactless', 'Instant Transfer', 'Digital Wallet'];
    case 'Asia-Pacific':
      return ['Cash', 'QR / Instant Pay', 'Card / Contactless', 'Bank Transfer'];
    case 'Latin America':
      return ['Cash', 'Card / Contactless', 'Instant Transfer', 'Digital Wallet'];
  }
}

const RAW_COUNTRIES: RawCountryTuple[] = [
  // Key featured & global markets + complete alphabetical ISO 3166-1 alpha-2 catalog
  ['AF', 'Afghanistan', 'Asia-Pacific', '+93', 'AFN', 'DD/MM/YYYY', 'A4', 'BRT / Tax', 'TIN', 4, 'exclusive', 'Afghanistan Revenue Department', 'en-US'],
  ['AL', 'Albania', 'Europe', '+355', 'ALL', 'DD/MM/YYYY', 'A4', 'VAT', 'NUIS / VAT No.', 20, 'inclusive', 'General Directorate of Taxation', 'en-GB'],
  ['DZ', 'Algeria', 'Africa', '+213', 'DZD', 'DD/MM/YYYY', 'A4', 'TVA', 'NIF', 19, 'inclusive', 'Direction Générale des Impôts', 'fr-DZ'],
  ['AD', 'Andorra', 'Europe', '+376', 'EUR', 'DD/MM/YYYY', 'A4', 'IGI', 'NRT', 4.5, 'inclusive', 'Departament de Tributs', 'ca-AD'],
  ['AO', 'Angola', 'Africa', '+244', 'AOA', 'DD/MM/YYYY', 'A4', 'IVA', 'NIF', 14, 'inclusive', 'Administração Geral Tributária', 'pt-AO'],
  ['AG', 'Antigua and Barbuda', 'Latin America', '+1-268', 'XCD', 'DD/MM/YYYY', 'LETTER', 'ABST', 'TIN', 15, 'inclusive', 'Inland Revenue Department', 'en-AG'],
  ['AR', 'Argentina', 'Latin America', '+54', 'ARS', 'DD/MM/YYYY', 'A4', 'IVA', 'CUIT', 21, 'inclusive', 'ARCA / AFIP', 'es-AR'],
  ['AM', 'Armenia', 'Europe', '+374', 'AMD', 'DD/MM/YYYY', 'A4', 'VAT', 'TIN', 20, 'inclusive', 'State Revenue Committee', 'hy-AM'],
  ['AU', 'Australia', 'Asia-Pacific', '+61', 'AUD', 'DD/MM/YYYY', 'A4', 'GST', 'ABN', 10, 'inclusive', 'Australian Taxation Office (ATO)', 'en-AU'],
  ['AT', 'Austria', 'Europe', '+43', 'EUR', 'DD/MM/YYYY', 'A4', 'USt / VAT', 'UID', 20, 'inclusive', 'Bundesministerium für Finanzen', 'de-AT'],
  ['AZ', 'Azerbaijan', 'Asia-Pacific', '+994', 'AZN', 'DD/MM/YYYY', 'A4', 'VAT', 'VÖEN / TIN', 18, 'inclusive', 'State Tax Service', 'az-AZ'],
  ['BS', 'Bahamas', 'Latin America', '+1-242', 'BSD', 'DD/MM/YYYY', 'LETTER', 'VAT', 'TIN', 10, 'exclusive', 'Department of Inland Revenue', 'en-BS'],
  ['BH', 'Bahrain', 'Middle East', '+973', 'BHD', 'DD/MM/YYYY', 'A4', 'VAT', 'TRN', 10, 'inclusive', 'National Bureau for Revenue (NBR)', 'en-BH'],
  ['BD', 'Bangladesh', 'Asia-Pacific', '+880', 'BDT', 'DD/MM/YYYY', 'A4', 'VAT', 'BIN', 15, 'exclusive', 'National Board of Revenue', 'en-BD'],
  ['BB', 'Barbados', 'Latin America', '+1-246', 'BBD', 'DD/MM/YYYY', 'LETTER', 'VAT', 'TIN', 17.5, 'inclusive', 'Barbados Revenue Authority', 'en-BB'],
  ['BY', 'Belarus', 'Europe', '+375', 'BYN', 'DD/MM/YYYY', 'A4', 'VAT', 'UNP', 20, 'inclusive', 'Ministry of Taxes and Duties', 'ru-BY'],
  ['BE', 'Belgium', 'Europe', '+32', 'EUR', 'DD/MM/YYYY', 'A4', 'TVA / BTW', 'VAT No.', 21, 'inclusive', 'FPS Finance', 'fr-BE'],
  ['BZ', 'Belize', 'Latin America', '+501', 'BZD', 'DD/MM/YYYY', 'LETTER', 'GST', 'TIN', 12.5, 'inclusive', 'Belize Tax Service', 'en-BZ'],
  ['BJ', 'Benin', 'Africa', '+229', 'XOF', 'DD/MM/YYYY', 'A4', 'TVA', 'IFU', 18, 'inclusive', 'Direction Générale des Impôts', 'fr-BJ'],
  ['BT', 'Bhutan', 'Asia-Pacific', '+975', 'BTN', 'DD/MM/YYYY', 'A4', 'Sales Tax', 'TPN', 5, 'exclusive', 'Department of Revenue and Customs', 'en-BT'],
  ['BO', 'Bolivia', 'Latin America', '+591', 'BOB', 'DD/MM/YYYY', 'LETTER', 'IVA', 'NIT', 13, 'inclusive', 'Servicio de Impuestos Nacionales', 'es-BO'],
  ['BA', 'Bosnia and Herzegovina', 'Europe', '+387', 'BAM', 'DD/MM/YYYY', 'A4', 'PDV / VAT', 'JIB / VAT No.', 17, 'inclusive', 'Indirect Taxation Authority', 'bs-BA'],
  ['BW', 'Botswana', 'Africa', '+267', 'BWP', 'DD/MM/YYYY', 'A4', 'VAT', 'TIN', 14, 'inclusive', 'Botswana Unified Revenue Service', 'en-BW'],
  ['BR', 'Brazil', 'Latin America', '+55', 'BRL', 'DD/MM/YYYY', 'A4', 'ICMS / Tax', 'CNPJ', 17, 'inclusive', 'Receita Federal do Brasil', 'pt-BR'],
  ['BN', 'Brunei', 'Asia-Pacific', '+673', 'BND', 'DD/MM/YYYY', 'A4', 'Tax', 'ROC / TIN', 0, 'exclusive', 'Revenue Division MOF', 'en-BN'],
  ['BG', 'Bulgaria', 'Europe', '+359', 'BGN', 'DD/MM/YYYY', 'A4', 'VAT', 'VAT No.', 20, 'inclusive', 'National Revenue Agency', 'bg-BG'],
  ['BF', 'Burkina Faso', 'Africa', '+226', 'XOF', 'DD/MM/YYYY', 'A4', 'TVA', 'IFU', 18, 'inclusive', 'Direction Générale des Impôts', 'fr-BF'],
  ['BI', 'Burundi', 'Africa', '+257', 'BIF', 'DD/MM/YYYY', 'A4', 'TVA', 'NIF', 18, 'inclusive', 'Office Burundais des Recettes', 'fr-BI'],
  ['CV', 'Cabo Verde', 'Africa', '+238', 'CVE', 'DD/MM/YYYY', 'A4', 'IVA', 'NIF', 15, 'inclusive', 'Direção Nacional de Receitas', 'pt-CV'],
  ['KH', 'Cambodia', 'Asia-Pacific', '+855', 'KHR', 'DD/MM/YYYY', 'A4', 'VAT', 'TIN', 10, 'exclusive', 'General Department of Taxation', 'km-KH'],
  ['CM', 'Cameroon', 'Africa', '+237', 'XAF', 'DD/MM/YYYY', 'A4', 'TVA', 'NIU', 19.25, 'exclusive', 'Direction Générale des Impôts', 'fr-CM'],
  ['CA', 'Canada', 'North America', '+1', 'CAD', 'YYYY-MM-DD', 'LETTER', 'GST / HST', 'BN / GST No.', 5, 'exclusive', 'Canada Revenue Agency (CRA)', 'en-CA'],
  ['CF', 'Central African Republic', 'Africa', '+236', 'XAF', 'DD/MM/YYYY', 'A4', 'TVA', 'NIF', 19, 'exclusive', 'Direction Générale des Impôts', 'fr-CF'],
  ['TD', 'Chad', 'Africa', '+235', 'XAF', 'DD/MM/YYYY', 'A4', 'TVA', 'NIF', 18, 'exclusive', 'Direction Générale des Impôts', 'fr-TD'],
  ['CL', 'Chile', 'Latin America', '+56', 'CLP', 'DD/MM/YYYY', 'LETTER', 'IVA', 'RUT', 19, 'inclusive', 'Servicio de Impuestos Internos (SII)', 'es-CL'],
  ['CN', 'China', 'Asia-Pacific', '+86', 'CNY', 'YYYY-MM-DD', 'A4', 'VAT', 'USCC / Tax ID', 13, 'inclusive', 'State Taxation Administration', 'zh-CN'],
  ['CO', 'Colombia', 'Latin America', '+57', 'COP', 'DD/MM/YYYY', 'LETTER', 'IVA', 'NIT', 19, 'inclusive', 'DIAN', 'es-CO'],
  ['KM', 'Comoros', 'Africa', '+269', 'KMF', 'DD/MM/YYYY', 'A4', 'Tax', 'NIF', 10, 'exclusive', 'Administration Générale des Impôts', 'fr-KM'],
  ['CG', 'Congo (Republic)', 'Africa', '+242', 'XAF', 'DD/MM/YYYY', 'A4', 'TVA', 'NIU', 18, 'exclusive', 'Direction Générale des Impôts', 'fr-CG'],
  ['CD', 'Congo (DR)', 'Africa', '+243', 'CDF', 'DD/MM/YYYY', 'A4', 'TVA', 'NIF', 16, 'exclusive', 'Direction Générale des Impôts', 'fr-CD'],
  ['CR', 'Costa Rica', 'Latin America', '+506', 'CRC', 'DD/MM/YYYY', 'LETTER', 'IVA', 'Cédula Jurídica', 13, 'inclusive', 'Ministerio de Hacienda', 'es-CR'],
  ['CI', "Côte d'Ivoire", 'Africa', '+225', 'XOF', 'DD/MM/YYYY', 'A4', 'TVA', 'NCC', 18, 'inclusive', 'Direction Générale des Impôts', 'fr-CI'],
  ['HR', 'Croatia', 'Europe', '+385', 'EUR', 'DD/MM/YYYY', 'A4', 'PDV / VAT', 'OIB / VAT No.', 25, 'inclusive', 'Porezna uprava', 'hr-HR'],
  ['CU', 'Cuba', 'Latin America', '+53', 'CUP', 'DD/MM/YYYY', 'LETTER', 'Sales Tax', 'NIT', 10, 'inclusive', 'ONAT', 'es-CU'],
  ['CY', 'Cyprus', 'Europe', '+357', 'EUR', 'DD/MM/YYYY', 'A4', 'VAT', 'VAT No.', 19, 'inclusive', 'Tax Department Cyprus', 'en-CY'],
  ['CZ', 'Czechia', 'Europe', '+420', 'CZK', 'DD/MM/YYYY', 'A4', 'DPH / VAT', 'DIČ / VAT No.', 21, 'inclusive', 'Financial Administration', 'cs-CZ'],
  ['DK', 'Denmark', 'Europe', '+45', 'DKK', 'DD/MM/YYYY', 'A4', 'Moms / VAT', 'CVR / VAT No.', 25, 'inclusive', 'Skattestyrelsen', 'da-DK'],
  ['DJ', 'Djibouti', 'Africa', '+253', 'DJF', 'DD/MM/YYYY', 'A4', 'TVA', 'NIF', 10, 'exclusive', 'Direction Générale des Impôts', 'fr-DJ'],
  ['DM', 'Dominica', 'Latin America', '+1-767', 'XCD', 'DD/MM/YYYY', 'LETTER', 'VAT', 'TIN', 15, 'inclusive', 'Inland Revenue Division', 'en-DM'],
  ['DO', 'Dominican Republic', 'Latin America', '+1-809', 'DOP', 'DD/MM/YYYY', 'LETTER', 'ITBIS', 'RNC', 18, 'exclusive', 'DGII', 'es-DO'],
  ['EC', 'Ecuador', 'Latin America', '+593', 'USD', 'DD/MM/YYYY', 'A4', 'IVA', 'RUC', 15, 'exclusive', 'Servicio de Rentas Internas (SRI)', 'es-EC'],
  ['EG', 'Egypt', 'Middle East', '+20', 'EGP', 'DD/MM/YYYY', 'A4', 'VAT', 'Tax Reg. No.', 14, 'exclusive', 'Egyptian Tax Authority (ETA)', 'en-EG'],
  ['SV', 'El Salvador', 'Latin America', '+503', 'USD', 'DD/MM/YYYY', 'LETTER', 'IVA', 'NIT', 13, 'inclusive', 'Ministerio de Hacienda', 'es-SV'],
  ['GQ', 'Equatorial Guinea', 'Africa', '+240', 'XAF', 'DD/MM/YYYY', 'A4', 'IVA', 'NIF', 15, 'exclusive', 'Dirección General de Impuestos', 'es-GQ'],
  ['ER', 'Eritrea', 'Africa', '+291', 'ERN', 'DD/MM/YYYY', 'A4', 'Sales Tax', 'TIN', 5, 'exclusive', 'Inland Revenue Department', 'en-ER'],
  ['EE', 'Estonia', 'Europe', '+372', 'EUR', 'DD/MM/YYYY', 'A4', 'KM / VAT', 'KMKR / VAT No.', 22, 'inclusive', 'Estonian Tax and Customs Board', 'et-EE'],
  ['SZ', 'Eswatini', 'Africa', '+268', 'SZL', 'DD/MM/YYYY', 'A4', 'VAT', 'TIN', 15, 'inclusive', 'Eswatini Revenue Service', 'en-SZ'],
  ['ET', 'Ethiopia', 'Africa', '+251', 'ETB', 'DD/MM/YYYY', 'A4', 'VAT', 'TIN', 15, 'exclusive', 'Ministry of Revenues', 'en-ET'],
  ['FJ', 'Fiji', 'Asia-Pacific', '+679', 'FJD', 'DD/MM/YYYY', 'A4', 'VAT', 'TIN', 15, 'inclusive', 'Fiji Revenue and Customs Service', 'en-FJ'],
  ['FI', 'Finland', 'Europe', '+358', 'EUR', 'DD/MM/YYYY', 'A4', 'ALV / VAT', 'Y-tunnus / VAT No.', 25.5, 'inclusive', 'Vero Skatt', 'fi-FI'],
  ['FR', 'France', 'Europe', '+33', 'EUR', 'DD/MM/YYYY', 'A4', 'TVA', 'N° TVA / SIRET', 20, 'inclusive', 'Direction Générale des Finances Publiques', 'fr-FR'],
  ['GA', 'Gabon', 'Africa', '+241', 'XAF', 'DD/MM/YYYY', 'A4', 'TVA', 'NIF', 18, 'exclusive', 'Direction Générale des Impôts', 'fr-GA'],
  ['GM', 'Gambia', 'Africa', '+220', 'GMD', 'DD/MM/YYYY', 'A4', 'VAT', 'TIN', 15, 'exclusive', 'Gambia Revenue Authority', 'en-GM'],
  ['GE', 'Georgia', 'Europe', '+995', 'GEL', 'DD/MM/YYYY', 'A4', 'VAT', 'TIN', 18, 'inclusive', 'Revenue Service of Georgia', 'ka-GE'],
  ['DE', 'Germany', 'Europe', '+49', 'EUR', 'DD/MM/YYYY', 'A4', 'MwSt / VAT', 'USt-IdNr.', 19, 'inclusive', 'Bundeszentralamt für Steuern (BZSt)', 'de-DE'],
  ['GH', 'Ghana', 'Africa', '+233', 'GHS', 'DD/MM/YYYY', 'A4', 'VAT', 'TIN', 15, 'exclusive', 'Ghana Revenue Authority (GRA)', 'en-GH'],
  ['GR', 'Greece', 'Europe', '+30', 'EUR', 'DD/MM/YYYY', 'A4', 'FPA / VAT', 'AFM / VAT No.', 24, 'inclusive', 'Independent Authority for Public Revenue', 'el-GR'],
  ['GD', 'Grenada', 'Latin America', '+1-473', 'XCD', 'DD/MM/YYYY', 'LETTER', 'VAT', 'TIN', 15, 'inclusive', 'Inland Revenue Division', 'en-GD'],
  ['GT', 'Guatemala', 'Latin America', '+502', 'GTQ', 'DD/MM/YYYY', 'LETTER', 'IVA', 'NIT', 12, 'inclusive', 'SAT Guatemala', 'es-GT'],
  ['GN', 'Guinea', 'Africa', '+224', 'GNF', 'DD/MM/YYYY', 'A4', 'TVA', 'NIF', 18, 'exclusive', 'Direction Nationale des Impôts', 'fr-GN'],
  ['GW', 'Guinea-Bissau', 'Africa', '+245', 'XOF', 'DD/MM/YYYY', 'A4', 'IGV / VAT', 'NIF', 19, 'exclusive', 'Direção Geral das Contribuições', 'pt-GW'],
  ['GY', 'Guyana', 'Latin America', '+592', 'GYD', 'DD/MM/YYYY', 'LETTER', 'VAT', 'TIN', 14, 'inclusive', 'Guyana Revenue Authority', 'en-GY'],
  ['HT', 'Haiti', 'Latin America', '+509', 'HTG', 'DD/MM/YYYY', 'LETTER', 'TCA', 'NIF', 10, 'exclusive', 'Direction Générale des Impôts', 'fr-HT'],
  ['HN', 'Honduras', 'Latin America', '+504', 'HNL', 'DD/MM/YYYY', 'LETTER', 'ISV', 'RTN', 15, 'exclusive', 'Servicio de Administración de Rentas', 'es-HN'],
  ['HK', 'Hong Kong SAR', 'Asia-Pacific', '+852', 'HKD', 'DD/MM/YYYY', 'A4', 'Tax', 'BR No.', 0, 'exclusive', 'Inland Revenue Department', 'en-HK'],
  ['HU', 'Hungary', 'Europe', '+36', 'HUF', 'YYYY-MM-DD', 'A4', 'ÁFA / VAT', 'Adószám / VAT No.', 27, 'inclusive', 'NAV Hungary', 'hu-HU'],
  ['IS', 'Iceland', 'Europe', '+354', 'ISK', 'DD/MM/YYYY', 'A4', 'VSK / VAT', 'VSK No.', 24, 'inclusive', 'Skatturinn', 'is-IS'],
  ['IN', 'India', 'Asia-Pacific', '+91', 'INR', 'DD/MM/YYYY', 'A4', 'GST', 'GSTIN', 18, 'exclusive', 'Central Board of Indirect Taxes (GST)', 'en-IN'],
  ['ID', 'Indonesia', 'Asia-Pacific', '+62', 'IDR', 'DD/MM/YYYY', 'A4', 'PPN / VAT', 'NPWP', 11, 'exclusive', 'Directorate General of Taxes', 'id-ID'],
  ['IR', 'Iran', 'Middle East', '+98', 'IRR', 'YYYY-MM-DD', 'A4', 'VAT', 'TIN', 10, 'exclusive', 'Iranian National Tax Administration', 'fa-IR'],
  ['IQ', 'Iraq', 'Middle East', '+964', 'IQD', 'DD/MM/YYYY', 'A4', 'Sales Tax', 'TIN', 0, 'exclusive', 'General Commission for Taxes', 'ar-IQ'],
  ['IE', 'Ireland', 'Europe', '+353', 'EUR', 'DD/MM/YYYY', 'A4', 'VAT', 'VAT No.', 23, 'inclusive', 'Revenue Commissioners', 'en-IE'],
  ['IL', 'Israel', 'Middle East', '+972', 'ILS', 'DD/MM/YYYY', 'A4', 'VAT', 'VAT / Company ID', 17, 'inclusive', 'Israel Tax Authority', 'he-IL'],
  ['IT', 'Italy', 'Europe', '+39', 'EUR', 'DD/MM/YYYY', 'A4', 'IVA', 'Partita IVA', 22, 'inclusive', 'Agenzia delle Entrate', 'it-IT'],
  ['JM', 'Jamaica', 'Latin America', '+1-876', 'JMD', 'DD/MM/YYYY', 'LETTER', 'GCT', 'TRN', 15, 'exclusive', 'Tax Administration Jamaica', 'en-JM'],
  ['JP', 'Japan', 'Asia-Pacific', '+81', 'JPY', 'YYYY-MM-DD', 'A4', 'Consumption Tax', 'Invoice Reg. No.', 10, 'inclusive', 'National Tax Agency (NTA)', 'ja-JP'],
  ['JO', 'Jordan', 'Middle East', '+962', 'JOD', 'DD/MM/YYYY', 'A4', 'GST', 'Tax No.', 16, 'inclusive', 'Income and Sales Tax Department', 'ar-JO'],
  ['KZ', 'Kazakhstan', 'Asia-Pacific', '+7', 'KZT', 'DD/MM/YYYY', 'A4', 'VAT', 'BIN / IIN', 12, 'inclusive', 'State Revenue Committee', 'ru-KZ'],
  ['KE', 'Kenya', 'Africa', '+254', 'KES', 'DD/MM/YYYY', 'A4', 'VAT', 'KRA PIN', 16, 'exclusive', 'Kenya Revenue Authority (KRA)', 'en-KE'],
  ['KI', 'Kiribati', 'Asia-Pacific', '+686', 'AUD', 'DD/MM/YYYY', 'A4', 'VAT', 'TIN', 12.5, 'inclusive', 'Internal Revenue Board', 'en-AU'],
  ['KP', 'Korea (North)', 'Asia-Pacific', '+850', 'KPW', 'YYYY-MM-DD', 'A4', 'Turnover Tax', 'Tax ID', 0, 'exclusive', 'Central Tax Authority', 'ko-KP'],
  ['KR', 'South Korea', 'Asia-Pacific', '+82', 'KRW', 'YYYY-MM-DD', 'A4', 'VAT', 'BRN', 10, 'inclusive', 'National Tax Service (NTS)', 'ko-KR'],
  ['XK', 'Kosovo', 'Europe', '+383', 'EUR', 'DD/MM/YYYY', 'A4', 'VAT', 'Fiscal No.', 18, 'inclusive', 'Tax Administration of Kosovo', 'sq-XK'],
  ['KW', 'Kuwait', 'Middle East', '+965', 'KWD', 'DD/MM/YYYY', 'A4', 'Tax', 'Commercial Reg.', 0, 'exclusive', 'Ministry of Finance Kuwait', 'en-KW'],
  ['KG', 'Kyrgyzstan', 'Asia-Pacific', '+996', 'KGS', 'DD/MM/YYYY', 'A4', 'VAT', 'TIN', 12, 'inclusive', 'State Tax Service', 'ru-KG'],
  ['LA', 'Laos', 'Asia-Pacific', '+856', 'LAK', 'DD/MM/YYYY', 'A4', 'VAT', 'TIN', 10, 'inclusive', 'Tax Department Laos', 'lo-LA'],
  ['LV', 'Latvia', 'Europe', '+371', 'EUR', 'DD/MM/YYYY', 'A4', 'PVN / VAT', 'VAT No.', 21, 'inclusive', 'State Revenue Service (VID)', 'lv-LV'],
  ['LB', 'Lebanon', 'Middle East', '+961', 'LBP', 'DD/MM/YYYY', 'A4', 'VAT', 'MOF / VAT No.', 11, 'exclusive', 'Ministry of Finance Lebanon', 'en-LB'],
  ['LS', 'Lesotho', 'Africa', '+266', 'LSL', 'DD/MM/YYYY', 'A4', 'VAT', 'TIN', 15, 'inclusive', 'Revenue Services Lesotho', 'en-LS'],
  ['LR', 'Liberia', 'Africa', '+231', 'LRD', 'DD/MM/YYYY', 'A4', 'GST', 'TIN', 10, 'exclusive', 'Liberia Revenue Authority', 'en-LR'],
  ['LY', 'Libya', 'Africa', '+218', 'LYD', 'DD/MM/YYYY', 'A4', 'Tax', 'Tax No.', 0, 'exclusive', 'Tax Authority of Libya', 'ar-LY'],
  ['LI', 'Liechtenstein', 'Europe', '+423', 'CHF', 'DD/MM/YYYY', 'A4', 'MwSt / VAT', 'UID / VAT No.', 8.1, 'inclusive', 'Steuerverwaltung Liechtenstein', 'de-LI'],
  ['LT', 'Lithuania', 'Europe', '+370', 'EUR', 'YYYY-MM-DD', 'A4', 'PVM / VAT', 'VAT No.', 21, 'inclusive', 'State Tax Inspectorate (VMI)', 'lt-LT'],
  ['LU', 'Luxembourg', 'Europe', '+352', 'EUR', 'DD/MM/YYYY', 'A4', 'TVA', 'VAT No.', 17, 'inclusive', 'Administration de l’Enregistrement', 'fr-LU'],
  ['MO', 'Macao SAR', 'Asia-Pacific', '+853', 'MOP', 'DD/MM/YYYY', 'A4', 'Tax', 'Tax No.', 0, 'exclusive', 'Financial Services Bureau', 'en-MO'],
  ['MG', 'Madagascar', 'Africa', '+261', 'MGA', 'DD/MM/YYYY', 'A4', 'TVA', 'NIF', 20, 'exclusive', 'Direction Générale des Impôts', 'fr-MG'],
  ['MW', 'Malawi', 'Africa', '+265', 'MWK', 'DD/MM/YYYY', 'A4', 'VAT', 'TPIN', 16.5, 'inclusive', 'Malawi Revenue Authority', 'en-MW'],
  ['MY', 'Malaysia', 'Asia-Pacific', '+60', 'MYR', 'DD/MM/YYYY', 'A4', 'SST', 'SST / TIN', 8, 'exclusive', 'Royal Malaysian Customs / LHDN', 'en-MY'],
  ['MV', 'Maldives', 'Asia-Pacific', '+960', 'MVR', 'DD/MM/YYYY', 'A4', 'GST', 'TIN', 8, 'exclusive', 'Maldives Inland Revenue Authority', 'en-MV'],
  ['ML', 'Mali', 'Africa', '+223', 'XOF', 'DD/MM/YYYY', 'A4', 'TVA', 'NIF', 18, 'exclusive', 'Direction Générale des Impôts', 'fr-ML'],
  ['MT', 'Malta', 'Europe', '+356', 'EUR', 'DD/MM/YYYY', 'A4', 'VAT', 'VAT No.', 18, 'inclusive', 'Malta Tax and Customs Administration', 'en-MT'],
  ['MH', 'Marshall Islands', 'Asia-Pacific', '+692', 'USD', 'MM/DD/YYYY', 'LETTER', 'GRT', 'TIN', 3, 'exclusive', 'Division of Revenue and Taxation', 'en-US'],
  ['MR', 'Mauritania', 'Africa', '+222', 'MRU', 'DD/MM/YYYY', 'A4', 'TVA', 'NIF', 16, 'exclusive', 'Direction Générale des Impôts', 'fr-MR'],
  ['MU', 'Mauritius', 'Africa', '+230', 'MUR', 'DD/MM/YYYY', 'A4', 'VAT', 'VAT / BRN', 15, 'inclusive', 'Mauritius Revenue Authority', 'en-MU'],
  ['MX', 'Mexico', 'Latin America', '+52', 'MXN', 'DD/MM/YYYY', 'LETTER', 'IVA', 'RFC', 16, 'inclusive', 'Servicio de Administración Tributaria (SAT)', 'es-MX'],
  ['FM', 'Micronesia', 'Asia-Pacific', '+691', 'USD', 'MM/DD/YYYY', 'LETTER', 'GRT', 'TIN', 3, 'exclusive', 'Department of Finance FSM', 'en-US'],
  ['MD', 'Moldova', 'Europe', '+373', 'MDL', 'DD/MM/YYYY', 'A4', 'TVA / VAT', 'IDNO', 20, 'inclusive', 'State Tax Service Moldova', 'ro-MD'],
  ['MC', 'Monaco', 'Europe', '+377', 'EUR', 'DD/MM/YYYY', 'A4', 'TVA', 'VAT No.', 20, 'inclusive', 'Direction des Services Fiscaux', 'fr-MC'],
  ['MN', 'Mongolia', 'Asia-Pacific', '+976', 'MNT', 'YYYY-MM-DD', 'A4', 'VAT', 'TIN', 10, 'inclusive', 'General Department of Taxation', 'mn-MN'],
  ['ME', 'Montenegro', 'Europe', '+382', 'EUR', 'DD/MM/YYYY', 'A4', 'PDV / VAT', 'PIB / VAT No.', 21, 'inclusive', 'Revenue and Customs Administration', 'sr-ME'],
  ['MA', 'Morocco', 'Africa', '+212', 'MAD', 'DD/MM/YYYY', 'A4', 'TVA', 'ICE / IF', 20, 'inclusive', 'Direction Générale des Impôts', 'fr-MA'],
  ['MZ', 'Mozambique', 'Africa', '+258', 'MZN', 'DD/MM/YYYY', 'A4', 'IVA', 'NUIT', 16, 'inclusive', 'Autoridade Tributária', 'pt-MZ'],
  ['MM', 'Myanmar', 'Asia-Pacific', '+95', 'MMK', 'DD/MM/YYYY', 'A4', 'Commercial Tax', 'TIN', 5, 'exclusive', 'Internal Revenue Department', 'en-MM'],
  ['NA', 'Namibia', 'Africa', '+264', 'NAD', 'DD/MM/YYYY', 'A4', 'VAT', 'TIN', 15, 'inclusive', 'NamRA', 'en-NA'],
  ['NR', 'Nauru', 'Asia-Pacific', '+674', 'AUD', 'DD/MM/YYYY', 'A4', 'Tax', 'TIN', 0, 'exclusive', 'Nauru Revenue Office', 'en-AU'],
  ['NP', 'Nepal', 'Asia-Pacific', '+977', 'NPR', 'DD/MM/YYYY', 'A4', 'VAT', 'PAN / VAT No.', 13, 'exclusive', 'Inland Revenue Department', 'en-NP'],
  ['NL', 'Netherlands', 'Europe', '+31', 'EUR', 'DD/MM/YYYY', 'A4', 'BTW / VAT', 'BTW-id', 21, 'inclusive', 'Belastingdienst', 'nl-NL'],
  ['NZ', 'New Zealand', 'Asia-Pacific', '+64', 'NZD', 'DD/MM/YYYY', 'A4', 'GST', 'IRD / GST No.', 15, 'inclusive', 'Inland Revenue (IRD)', 'en-NZ'],
  ['NI', 'Nicaragua', 'Latin America', '+505', 'NIO', 'DD/MM/YYYY', 'LETTER', 'IVA', 'RUC', 15, 'exclusive', 'Dirección General de Ingresos', 'es-NI'],
  ['NE', 'Niger', 'Africa', '+227', 'XOF', 'DD/MM/YYYY', 'A4', 'TVA', 'NIF', 19, 'exclusive', 'Direction Générale des Impôts', 'fr-NE'],
  ['NG', 'Nigeria', 'Africa', '+234', 'NGN', 'DD/MM/YYYY', 'A4', 'VAT', 'TIN', 7.5, 'exclusive', 'National Revenue Service', 'en-NG'],
  ['MK', 'North Macedonia', 'Europe', '+389', 'MKD', 'DD/MM/YYYY', 'A4', 'DDV / VAT', 'EDB', 18, 'inclusive', 'Public Revenue Office', 'mk-MK'],
  ['NO', 'Norway', 'Europe', '+47', 'NOK', 'DD/MM/YYYY', 'A4', 'MVA / VAT', 'Org. Nr.', 25, 'inclusive', 'Skatteetaten', 'nb-NO'],
  ['OM', 'Oman', 'Middle East', '+968', 'OMR', 'DD/MM/YYYY', 'A4', 'VAT', 'VATIN', 5, 'inclusive', 'Oman Tax Authority', 'en-OM'],
  ['PK', 'Pakistan', 'Asia-Pacific', '+92', 'PKR', 'DD/MM/YYYY', 'A4', 'GST', 'NTN / STRN', 18, 'exclusive', 'Federal Board of Revenue (FBR)', 'en-PK'],
  ['PW', 'Palau', 'Asia-Pacific', '+680', 'USD', 'MM/DD/YYYY', 'LETTER', 'PGST', 'TIN', 10, 'exclusive', 'Bureau of Revenue and Taxation', 'en-US'],
  ['PS', 'Palestine', 'Middle East', '+970', 'ILS', 'DD/MM/YYYY', 'A4', 'VAT', 'Tax ID', 16, 'inclusive', 'Ministry of Finance', 'ar-PS'],
  ['PA', 'Panama', 'Latin America', '+507', 'PAB', 'DD/MM/YYYY', 'LETTER', 'ITBMS', 'RUC', 7, 'exclusive', 'DGI Panama', 'es-PA'],
  ['PG', 'Papua New Guinea', 'Asia-Pacific', '+675', 'PGK', 'DD/MM/YYYY', 'A4', 'GST', 'TIN', 10, 'exclusive', 'Internal Revenue Commission', 'en-PG'],
  ['PY', 'Paraguay', 'Latin America', '+595', 'PYG', 'DD/MM/YYYY', 'A4', 'IVA', 'RUC', 10, 'inclusive', 'DNIT Paraguay', 'es-PY'],
  ['PE', 'Peru', 'Latin America', '+51', 'PEN', 'DD/MM/YYYY', 'A4', 'IGV', 'RUC', 18, 'inclusive', 'SUNAT', 'es-PE'],
  ['PH', 'Philippines', 'Asia-Pacific', '+63', 'PHP', 'MM/DD/YYYY', 'LETTER', 'VAT', 'TIN', 12, 'inclusive', 'Bureau of Internal Revenue (BIR)', 'en-PH'],
  ['PL', 'Poland', 'Europe', '+48', 'PLN', 'DD/MM/YYYY', 'A4', 'VAT', 'NIP', 23, 'inclusive', 'Krajowa Administracja Skarbowa', 'pl-PL'],
  ['PT', 'Portugal', 'Europe', '+351', 'EUR', 'DD/MM/YYYY', 'A4', 'IVA', 'NIF', 23, 'inclusive', 'Autoridade Tributária', 'pt-PT'],
  ['PR', 'Puerto Rico', 'North America', '+1-787', 'USD', 'MM/DD/YYYY', 'LETTER', 'IVU / Sales Tax', 'EIN / Merchant ID', 11.5, 'exclusive', 'Departamento de Hacienda', 'en-US'],
  ['QA', 'Qatar', 'Middle East', '+974', 'QAR', 'DD/MM/YYYY', 'A4', 'Tax', 'Tax Card No.', 0, 'exclusive', 'General Tax Authority (GTA)', 'en-QA'],
  ['RO', 'Romania', 'Europe', '+40', 'RON', 'DD/MM/YYYY', 'A4', 'TVA / VAT', 'CUI / CIF', 19, 'inclusive', 'ANAF', 'ro-RO'],
  ['RU', 'Russia', 'Europe', '+7', 'RUB', 'DD/MM/YYYY', 'A4', 'VAT', 'INN', 20, 'inclusive', 'Federal Tax Service', 'ru-RU'],
  ['RW', 'Rwanda', 'Africa', '+250', 'RWF', 'DD/MM/YYYY', 'A4', 'VAT', 'TIN', 18, 'inclusive', 'Rwanda Revenue Authority (RRA)', 'en-RW'],
  ['KN', 'Saint Kitts and Nevis', 'Latin America', '+1-869', 'XCD', 'DD/MM/YYYY', 'LETTER', 'VAT', 'TIN', 17, 'inclusive', 'Inland Revenue Department', 'en-KN'],
  ['LC', 'Saint Lucia', 'Latin America', '+1-758', 'XCD', 'DD/MM/YYYY', 'LETTER', 'VAT', 'TIN', 12.5, 'inclusive', 'Inland Revenue Department', 'en-LC'],
  ['VC', 'Saint Vincent and the Grenadines', 'Latin America', '+1-784', 'XCD', 'DD/MM/YYYY', 'LETTER', 'VAT', 'TIN', 16, 'inclusive', 'Inland Revenue Department', 'en-VC'],
  ['WS', 'Samoa', 'Asia-Pacific', '+685', 'WST', 'DD/MM/YYYY', 'A4', 'VAGST', 'TIN', 15, 'inclusive', 'Ministry for Revenue', 'en-WS'],
  ['SM', 'San Marino', 'Europe', '+378', 'EUR', 'DD/MM/YYYY', 'A4', 'Monofase', 'COE', 17, 'exclusive', 'Ufficio Tributario', 'it-SM'],
  ['ST', 'São Tomé and Príncipe', 'Africa', '+239', 'STN', 'DD/MM/YYYY', 'A4', 'IVA', 'NIF', 15, 'inclusive', 'Direção dos Impostos', 'pt-ST'],
  ['SA', 'Saudi Arabia', 'Middle East', '+966', 'SAR', 'DD/MM/YYYY', 'A4', 'VAT', 'VAT Reg. No.', 15, 'inclusive', 'ZATCA', 'en-SA'],
  ['SN', 'Senegal', 'Africa', '+221', 'XOF', 'DD/MM/YYYY', 'A4', 'TVA', 'NINEA', 18, 'exclusive', 'DGID Senegal', 'fr-SN'],
  ['RS', 'Serbia', 'Europe', '+381', 'RSD', 'DD/MM/YYYY', 'A4', 'PDV / VAT', 'PIB', 20, 'inclusive', 'Tax Administration Serbia', 'sr-RS'],
  ['SC', 'Seychelles', 'Africa', '+248', 'SCR', 'DD/MM/YYYY', 'A4', 'VAT', 'TIN', 15, 'inclusive', 'Seychelles Revenue Commission', 'en-SC'],
  ['SL', 'Sierra Leone', 'Africa', '+232', 'SLE', 'DD/MM/YYYY', 'A4', 'GST', 'TIN', 15, 'exclusive', 'National Revenue Authority', 'en-SL'],
  ['SG', 'Singapore', 'Asia-Pacific', '+65', 'SGD', 'DD/MM/YYYY', 'A4', 'GST', 'UEN / GST Reg.', 9, 'inclusive', 'Inland Revenue Authority of Singapore (IRAS)', 'en-SG'],
  ['SK', 'Slovakia', 'Europe', '+421', 'EUR', 'DD/MM/YYYY', 'A4', 'DPH / VAT', 'IČ DPH', 20, 'inclusive', 'Financial Directorate', 'sk-SK'],
  ['SI', 'Slovenia', 'Europe', '+386', 'EUR', 'DD/MM/YYYY', 'A4', 'DDV / VAT', 'ID za DDV', 22, 'inclusive', 'Financial Administration (FURS)', 'sl-SI'],
  ['SB', 'Solomon Islands', 'Asia-Pacific', '+677', 'SBD', 'DD/MM/YYYY', 'A4', 'Goods Tax', 'TIN', 10, 'exclusive', 'Inland Revenue Division', 'en-SB'],
  ['SO', 'Somalia', 'Africa', '+252', 'SOS', 'DD/MM/YYYY', 'A4', 'Sales Tax', 'TIN', 5, 'exclusive', 'Ministry of Finance Somalia', 'en-SO'],
  ['ZA', 'South Africa', 'Africa', '+27', 'ZAR', 'YYYY-MM-DD', 'A4', 'VAT', 'VAT Reg. No.', 15, 'inclusive', 'South African Revenue Service (SARS)', 'en-ZA'],
  ['SS', 'South Sudan', 'Africa', '+211', 'SSP', 'DD/MM/YYYY', 'A4', 'Sales Tax', 'TIN', 18, 'exclusive', 'National Revenue Authority', 'en-SS'],
  ['ES', 'Spain', 'Europe', '+34', 'EUR', 'DD/MM/YYYY', 'A4', 'IVA', 'NIF / CIF', 21, 'inclusive', 'Agencia Tributaria (AEAT)', 'es-ES'],
  ['LK', 'Sri Lanka', 'Asia-Pacific', '+94', 'LKR', 'DD/MM/YYYY', 'A4', 'VAT', 'TIN', 18, 'exclusive', 'Inland Revenue Department', 'en-LK'],
  ['SD', 'Sudan', 'Africa', '+249', 'SDG', 'DD/MM/YYYY', 'A4', 'VAT', 'TIN', 17, 'exclusive', 'Sudan Taxation Chamber', 'ar-SD'],
  ['SR', 'Suriname', 'Latin America', '+597', 'SRD', 'DD/MM/YYYY', 'A4', 'BTW / VAT', 'FIN', 10, 'exclusive', 'Belastingdienst Suriname', 'nl-SR'],
  ['SE', 'Sweden', 'Europe', '+46', 'SEK', 'YYYY-MM-DD', 'A4', 'Moms / VAT', 'Org.nr / VAT No.', 25, 'inclusive', 'Skatteverket', 'sv-SE'],
  ['CH', 'Switzerland', 'Europe', '+41', 'CHF', 'DD/MM/YYYY', 'A4', 'MwSt / TVA', 'UID / MWST', 8.1, 'inclusive', 'Federal Tax Administration (ESTV)', 'de-CH'],
  ['SY', 'Syria', 'Middle East', '+963', 'SYP', 'DD/MM/YYYY', 'A4', 'Consumption Tax', 'Tax No.', 10, 'exclusive', 'Syrian Commission for Taxes', 'ar-SY'],
  ['TW', 'Taiwan', 'Asia-Pacific', '+886', 'TWD', 'YYYY-MM-DD', 'A4', 'VAT', 'Unified Business No.', 5, 'inclusive', 'National Taxation Bureau', 'zh-TW'],
  ['TJ', 'Tajikistan', 'Asia-Pacific', '+992', 'TJS', 'DD/MM/YYYY', 'A4', 'VAT', 'TIN', 14, 'inclusive', 'Tax Committee Tajikistan', 'tg-TJ'],
  ['TZ', 'Tanzania', 'Africa', '+255', 'TZS', 'DD/MM/YYYY', 'A4', 'VAT', 'TIN / VRN', 18, 'inclusive', 'Tanzania Revenue Authority (TRA)', 'en-TZ'],
  ['TH', 'Thailand', 'Asia-Pacific', '+66', 'THB', 'DD/MM/YYYY', 'A4', 'VAT', 'Tax ID', 7, 'inclusive', 'Revenue Department Thailand', 'th-TH'],
  ['TL', 'Timor-Leste', 'Asia-Pacific', '+670', 'USD', 'DD/MM/YYYY', 'A4', 'Sales Tax', 'TIN', 2.5, 'exclusive', 'Autoridade Tributária', 'pt-TL'],
  ['TG', 'Togo', 'Africa', '+228', 'XOF', 'DD/MM/YYYY', 'A4', 'TVA', 'NIF', 18, 'exclusive', 'Office Togolais des Recettes', 'fr-TG'],
  ['TO', 'Tonga', 'Asia-Pacific', '+676', 'TOP', 'DD/MM/YYYY', 'A4', 'CT', 'TIN', 15, 'inclusive', 'Ministry of Revenue and Customs', 'en-TO'],
  ['TT', 'Trinidad and Tobago', 'Latin America', '+1-868', 'TTD', 'DD/MM/YYYY', 'LETTER', 'VAT', 'BIR / VAT No.', 12.5, 'exclusive', 'Board of Inland Revenue', 'en-TT'],
  ['TN', 'Tunisia', 'Africa', '+216', 'TND', 'DD/MM/YYYY', 'A4', 'TVA', 'Matricule Fiscal', 19, 'inclusive', 'Direction Générale des Impôts', 'fr-TN'],
  ['TR', 'Turkey', 'Europe', '+90', 'TRY', 'DD/MM/YYYY', 'A4', 'KDV / VAT', 'VKN / Tax ID', 20, 'inclusive', 'Revenue Administration (GİB)', 'tr-TR'],
  ['TM', 'Turkmenistan', 'Asia-Pacific', '+993', 'TMT', 'DD/MM/YYYY', 'A4', 'VAT', 'TIN', 15, 'exclusive', 'Ministry of Finance', 'tk-TM'],
  ['TV', 'Tuvalu', 'Asia-Pacific', '+688', 'AUD', 'DD/MM/YYYY', 'A4', 'TCT', 'TIN', 7, 'inclusive', 'Inland Revenue Department', 'en-AU'],
  ['UG', 'Uganda', 'Africa', '+256', 'UGX', 'DD/MM/YYYY', 'A4', 'VAT', 'TIN', 18, 'inclusive', 'Uganda Revenue Authority (URA)', 'en-UG'],
  ['UA', 'Ukraine', 'Europe', '+380', 'UAH', 'DD/MM/YYYY', 'A4', 'PDV / VAT', 'EDRPOU / TIN', 20, 'inclusive', 'State Tax Service of Ukraine', 'uk-UA'],
  ['AE', 'United Arab Emirates', 'Middle East', '+971', 'AED', 'DD/MM/YYYY', 'A4', 'VAT', 'TRN', 5, 'inclusive', 'Federal Tax Authority (FTA)', 'en-AE'],
  ['GB', 'United Kingdom', 'Europe', '+44', 'GBP', 'DD/MM/YYYY', 'A4', 'VAT', 'VAT No.', 20, 'inclusive', 'HM Revenue & Customs (HMRC)', 'en-GB'],
  ['US', 'United States', 'North America', '+1', 'USD', 'MM/DD/YYYY', 'LETTER', 'Sales Tax', 'EIN', 0, 'exclusive', 'State & Local Dept. of Revenue', 'en-US'],
  ['UY', 'Uruguay', 'Latin America', '+598', 'UYU', 'DD/MM/YYYY', 'A4', 'IVA', 'RUT', 22, 'inclusive', 'Dirección General Impositiva', 'es-UY'],
  ['UZ', 'Uzbekistan', 'Asia-Pacific', '+998', 'UZS', 'DD/MM/YYYY', 'A4', 'VAT', 'INN / PINFL', 12, 'inclusive', 'State Tax Committee', 'uz-UZ'],
  ['VU', 'Vanuatu', 'Asia-Pacific', '+678', 'VUV', 'DD/MM/YYYY', 'A4', 'VAT', 'VAT Reg. No.', 15, 'inclusive', 'Department of Customs & Inland Revenue', 'en-VU'],
  ['VA', 'Vatican City', 'Europe', '+379', 'EUR', 'DD/MM/YYYY', 'A4', 'Tax', 'Reg. No.', 0, 'exclusive', 'Governorate of Vatican City', 'it-VA'],
  ['VE', 'Venezuela', 'Latin America', '+58', 'VES', 'DD/MM/YYYY', 'LETTER', 'IVA', 'RIF', 16, 'exclusive', 'SENIAT', 'es-VE'],
  ['VN', 'Vietnam', 'Asia-Pacific', '+84', 'VND', 'DD/MM/YYYY', 'A4', 'VAT', 'MST / Tax Code', 10, 'inclusive', 'General Department of Taxation', 'vi-VN'],
  ['YE', 'Yemen', 'Middle East', '+967', 'YER', 'DD/MM/YYYY', 'A4', 'GST', 'TIN', 5, 'exclusive', 'Yemen Tax Authority', 'ar-YE'],
  ['ZM', 'Zambia', 'Africa', '+260', 'ZMW', 'DD/MM/YYYY', 'A4', 'VAT', 'TPIN', 16, 'inclusive', 'Zambia Revenue Authority (ZRA)', 'en-ZM'],
  ['ZW', 'Zimbabwe', 'Africa', '+263', 'ZWL', 'DD/MM/YYYY', 'A4', 'VAT', 'BP / TIN', 15, 'inclusive', 'Zimbabwe Revenue Authority (ZIMRA)', 'en-ZW'],
];

export const GLOBAL_COUNTRIES: GlobalCountryEntry[] = RAW_COUNTRIES.map(
  ([
    iso2,
    name,
    region,
    dialCode,
    defaultCurrency,
    dateFormat,
    paperSize,
    taxLabel,
    taxIdLabel,
    defaultTaxRate,
    defaultTaxMode,
    taxAuthority,
    locale,
  ]) => ({
    iso2,
    name,
    region,
    dialCode,
    flag: iso2ToFlagEmoji(iso2),
    defaultCurrency,
    locale: locale || 'en-US',
    dateFormat,
    paperSize,
    taxLabel,
    taxIdLabel,
    taxAuthority: taxAuthority || `${name} Tax Authority`,
    defaultTaxRate,
    defaultTaxMode,
    localPaymentLabels: COUNTRY_PAYMENT_OVERRIDES[iso2] || defaultPaymentsForRegion(region),
  })
);

export const GLOBAL_COUNTRIES_MAP: Record<string, GlobalCountryEntry> = Object.fromEntries(
  GLOBAL_COUNTRIES.map((c) => [c.iso2, c])
);

// ============================================================================
// 3. GLOBAL PAYMENT RAILS DIRECTORY (GROUPED BY REGION)
// ============================================================================

export const GLOBAL_PAYMENT_RAIL_PROVIDERS: GlobalPaymentRailProvider[] = [
  // Global
  {
    id: 'stripe',
    name: 'Stripe',
    group: 'global',
    groupLabel: 'Global',
    regionCoverage: '46+ Countries · Cards, Tap to Pay, Wallets, ACH & SEPA',
    supportedMethods: ['Visa / Mastercard', 'Apple & Google Pay', 'Stripe Terminal', 'ACH / SEPA'],
    defaultSettlementDays: 'T+2 business days',
    sampleCredentialLabel: 'Publishable / Account ID',
    sampleCredentialPlaceholder: 'acct_1Nzk98382Global',
    recommendedForRegions: ['North America', 'Europe', 'Asia-Pacific'],
  },
  {
    id: 'adyen',
    name: 'Adyen',
    group: 'global',
    groupLabel: 'Global',
    regionCoverage: 'Global Enterprise · Unified POS & Omnichannel Acquiring',
    supportedMethods: ['POS Terminals', 'iDEAL / Klarna', 'Contactless Cards', 'Local Schemes'],
    defaultSettlementDays: 'T+1 to T+2 business days',
    sampleCredentialLabel: 'Merchant Account Code',
    sampleCredentialPlaceholder: 'MbiteRetailCOM',
    recommendedForRegions: ['Europe', 'North America', 'Asia-Pacific'],
  },
  {
    id: 'square',
    name: 'Square',
    group: 'global',
    groupLabel: 'Global',
    regionCoverage: 'US, Canada, UK, Australia, Japan, EU',
    supportedMethods: ['Square Reader / Terminal', 'Tap to Pay', 'Online Checkout', 'Gift Cards'],
    defaultSettlementDays: 'Next business day',
    sampleCredentialLabel: 'Location ID',
    sampleCredentialPlaceholder: 'L8X9Q2M4V1N0P',
    recommendedForRegions: ['North America', 'Europe', 'Asia-Pacific'],
    recommendedCountries: ['US', 'CA', 'GB', 'AU', 'JP', 'FR', 'ES', 'IE'],
  },
  {
    id: 'paypal',
    name: 'PayPal / Zettle',
    group: 'global',
    groupLabel: 'Global',
    regionCoverage: '200+ Markets · Online Checkout, Venmo & Zettle POS',
    supportedMethods: ['PayPal Wallet', 'Venmo (US)', 'Zettle Card Reader', 'Pay Later'],
    defaultSettlementDays: 'Instant to T+1',
    sampleCredentialLabel: 'Merchant Client ID',
    sampleCredentialPlaceholder: 'AYSq3RDGsmBLJE-otTkBtM-jBcU',
    recommendedForRegions: ['North America', 'Europe', 'Latin America', 'Asia-Pacific'],
  },

  // Africa
  {
    id: 'paystack',
    name: 'Paystack',
    group: 'africa',
    groupLabel: 'Africa',
    regionCoverage: 'Nigeria, Ghana, South Africa, Kenya, Côte d’Ivoire',
    supportedMethods: ['Cards', 'Bank Transfer', 'Apple Pay', 'Mobile Money & QR'],
    defaultSettlementDays: 'T+1 business day',
    sampleCredentialLabel: 'Merchant Public Key',
    sampleCredentialPlaceholder: 'pk_live_paystack_992817',
    recommendedForRegions: ['Africa'],
    recommendedCountries: ['NG', 'GH', 'ZA', 'KE', 'CI'],
  },
  {
    id: 'monnify',
    name: 'Monnify',
    group: 'africa',
    groupLabel: 'Africa',
    regionCoverage: 'Nigeria · Virtual Accounts, Instant Transfers & POS Terminals',
    supportedMethods: ['Virtual Accounts', 'Instant Bank Transfer', 'POS Terminal Sync', 'Cards'],
    defaultSettlementDays: 'Instant / T+0',
    sampleCredentialLabel: 'Contract Code',
    sampleCredentialPlaceholder: '4938291042',
    recommendedForRegions: ['Africa'],
    recommendedCountries: ['NG'],
  },
  {
    id: 'flutterwave',
    name: 'Flutterwave',
    group: 'africa',
    groupLabel: 'Africa',
    regionCoverage: '34+ African Countries · Multi-Currency Pan-African Rails',
    supportedMethods: ['Cards', 'Mobile Money', 'Bank Transfer', 'USSD & Barter'],
    defaultSettlementDays: 'T+1 business day',
    sampleCredentialLabel: 'Merchant Public Key',
    sampleCredentialPlaceholder: 'FLWPUBK-8829104829-X',
    recommendedForRegions: ['Africa'],
  },
  {
    id: 'mpesa',
    name: 'M-Pesa',
    group: 'africa',
    groupLabel: 'Africa',
    regionCoverage: 'Kenya, Tanzania, Mozambique, DRC, Ghana, Ethiopia',
    supportedMethods: ['STK Push Prompt', 'Till / Buy Goods', 'Paybill', 'B2B Settlement'],
    defaultSettlementDays: 'Instant / Real-Time',
    sampleCredentialLabel: 'Shortcode / Till Number',
    sampleCredentialPlaceholder: '600992',
    recommendedForRegions: ['Africa'],
    recommendedCountries: ['KE', 'TZ', 'MZ', 'CD', 'ET', 'EG'],
  },

  // MENA
  {
    id: 'telr',
    name: 'Telr',
    group: 'mena',
    groupLabel: 'MENA',
    regionCoverage: 'UAE, Saudi Arabia, Bahrain, Kuwait, Oman, Jordan',
    supportedMethods: ['Visa / Mastercard', 'Mada', 'Apple Pay', 'Tabby / Tamara'],
    defaultSettlementDays: 'T+2 business days',
    sampleCredentialLabel: 'Store ID',
    sampleCredentialPlaceholder: 'TELR-29104',
    recommendedForRegions: ['Middle East'],
  },
  {
    id: 'tap',
    name: 'Tap Payments',
    group: 'mena',
    groupLabel: 'MENA',
    regionCoverage: 'GCC & Egypt · KNET, Benefit, Mada, OmanNet & Cards',
    supportedMethods: ['KNET (Kuwait)', 'Benefit (Bahrain)', 'Mada (KSA)', 'Apple Pay'],
    defaultSettlementDays: 'T+1 to T+2 business days',
    sampleCredentialLabel: 'Merchant ID',
    sampleCredentialPlaceholder: 'tap_merch_883920',
    recommendedForRegions: ['Middle East'],
  },
  {
    id: 'moyasar',
    name: 'Moyasar',
    group: 'mena',
    groupLabel: 'MENA',
    regionCoverage: 'Saudi Arabia & GCC · Mada, STC Pay & Instant POS',
    supportedMethods: ['Mada Cards', 'STC Pay', 'Apple Pay', 'Visa / Mastercard'],
    defaultSettlementDays: 'T+1 business day',
    sampleCredentialLabel: 'Publishable API Key',
    sampleCredentialPlaceholder: 'pk_live_moyasar_77182',
    recommendedForRegions: ['Middle East'],
    recommendedCountries: ['SA', 'AE', 'BH', 'KW', 'QA', 'OM'],
  },

  // Asia / LATAM
  {
    id: 'razorpay',
    name: 'Razorpay',
    group: 'asia_latam',
    groupLabel: 'Asia / LATAM',
    regionCoverage: 'India & Malaysia · UPI, RuPay, Cards, POS & NetBanking',
    supportedMethods: ['UPI / QR', 'RuPay / Cards', 'NetBanking', 'Razorpay POS'],
    defaultSettlementDays: 'T+1 business day',
    sampleCredentialLabel: 'Key ID',
    sampleCredentialPlaceholder: 'rzp_live_8K9m2NpQ4x',
    recommendedForRegions: ['Asia-Pacific'],
    recommendedCountries: ['IN', 'MY'],
  },
  {
    id: 'mercado_pago',
    name: 'Mercado Pago',
    group: 'asia_latam',
    groupLabel: 'Asia / LATAM',
    regionCoverage: 'Brazil, Mexico, Argentina, Chile, Colombia, Peru, Uruguay',
    supportedMethods: ['Pix (Brazil)', 'Point POS Terminals', 'QR Checkout', 'Installment Cards'],
    defaultSettlementDays: 'Instant to T+1',
    sampleCredentialLabel: 'Public Key',
    sampleCredentialPlaceholder: 'APP_USR-99281746-mp',
    recommendedForRegions: ['Latin America'],
  },
];

// ============================================================================
// 4. LOOKUP, SEARCH & DATE FORMATTING HELPERS
// ============================================================================

export function normalizeCountryIso2(input?: string): string {
  const upper = (input || 'NG').trim().toUpperCase();
  if (upper === 'UK') return 'GB';
  if (upper === 'GLOBAL') return 'US';
  if (upper === 'EU') return 'DE';
  if (GLOBAL_COUNTRIES_MAP[upper]) return upper;
  return 'US';
}

export function getCountryByIso2(iso2?: string): GlobalCountryEntry {
  const normalized = normalizeCountryIso2(iso2);
  return GLOBAL_COUNTRIES_MAP[normalized] || GLOBAL_COUNTRIES_MAP.US;
}

export function getCurrencyByCode(code?: string): GlobalCurrencyEntry {
  const clean = (code || 'USD').trim().toUpperCase();
  return GLOBAL_CURRENCIES_MAP[clean] || GLOBAL_CURRENCIES_MAP.USD;
}

export function searchCountries(query: string): GlobalCountryEntry[] {
  const q = (query || '').trim().toLowerCase();
  if (!q) return GLOBAL_COUNTRIES;
  return GLOBAL_COUNTRIES.filter(
    (c) =>
      c.name.toLowerCase().includes(q) ||
      c.iso2.toLowerCase().includes(q) ||
      c.dialCode.toLowerCase().includes(q) ||
      c.defaultCurrency.toLowerCase().includes(q) ||
      c.region.toLowerCase().includes(q) ||
      c.taxLabel.toLowerCase().includes(q)
  );
}

export function searchCurrencies(query: string): GlobalCurrencyEntry[] {
  const q = (query || '').trim().toLowerCase();
  if (!q) return GLOBAL_CURRENCIES_LIST;
  return GLOBAL_CURRENCIES_LIST.filter(
    (c) =>
      c.code.toLowerCase().includes(q) ||
      c.name.toLowerCase().includes(q) ||
      c.symbol.toLowerCase().includes(q)
  );
}

export function formatDateByFormat(
  input: Date | number | string,
  format: DateFormatStyle = 'DD/MM/YYYY',
  includeTime: boolean = false
): string {
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return String(input || '');
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');

  let datePart = `${dd}/${mm}/${yyyy}`;
  if (format === 'MM/DD/YYYY') {
    datePart = `${mm}/${dd}/${yyyy}`;
  } else if (format === 'YYYY-MM-DD') {
    datePart = `${yyyy}-${mm}-${dd}`;
  }

  if (!includeTime) return datePart;
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${datePart} ${hh}:${min}`;
}
