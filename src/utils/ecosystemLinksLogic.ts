export const MBITE_STOREFRONT_URL_STORAGE_KEY = 'mbite_storefront_standalone_url';
export const MBITEOS_URL_STORAGE_KEY = 'mbiteos_external_url';

export const DEFAULT_MBITE_STOREFRONT_URL = 'https://YOUR-MBITE-STOREFRONT-URL';
export const DEFAULT_MBITEOS_URL = 'https://YOUR-MBITEOS-URL';

export interface SsoMerchantPayload {
  businessName?: string;
  bankName?: string;
  accountNumber?: string;
  accountName?: string;
  email?: string;
  phone?: string;
  countryCode?: string;
  currencyCode?: string;
}

const MAX_SSO_PARAM_LENGTH = 2400;

function readEnvValue(
  key: string,
  envOverride?: Record<string, string | undefined>
): string {
  if (envOverride && typeof envOverride[key] === 'string') {
    return envOverride[key]!.trim();
  }
  try {
    const metaEnv = (import.meta as unknown as { env?: Record<string, unknown> })?.env;
    if (metaEnv && typeof metaEnv[key] === 'string') {
      return (metaEnv[key] as string).trim();
    }
  } catch {
    // Ignore when running outside Vite
  }
  try {
    const proc = (globalThis as { process?: { env?: Record<string, string | undefined> } })
      ?.process;
    if (proc?.env && typeof proc.env[key] === 'string') {
      return proc.env[key]!.trim();
    }
  } catch {
    // Ignore when process is unavailable
  }
  return '';
}

function readBrowserStorage(key: string): string {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return (window.localStorage.getItem(key) || '').trim();
    }
  } catch {
    // Ignore storage quota or sandbox restrictions
  }
  return '';
}

function writeBrowserStorage(key: string, value: string): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      if (!value) {
        window.localStorage.removeItem(key);
      } else {
        window.localStorage.setItem(key, value);
      }
    }
  } catch {
    // Ignore storage write errors
  }
}

/**
 * Validates that a user-provided or env-configured app URL uses http: or https:
 * and rejects dangerous schemes (javascript:, data:, vbscript:, file:) or relative paths.
 */
export function sanitizeExternalAppUrl(raw?: string | null): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || /[\u0000-\u001F\u007F]/.test(trimmed)) return null;
  if (!/^https?:\/\//i.test(trimmed)) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    if (!parsed.hostname || parsed.hostname.length > 253) {
      return null;
    }
    // Strip embedded credentials in URL authority
    if (parsed.username || parsed.password) {
      return null;
    }
    // Return clean string without forcing a trailing slash on bare origins if not needed
    const normalized = parsed.toString();
    return parsed.pathname === '/' && !parsed.search && !parsed.hash && !trimmed.endsWith('/')
      ? normalized.replace(/\/$/, '')
      : normalized;
  } catch {
    return null;
  }
}

export function isPlaceholderEcosystemUrl(url?: string | null): boolean {
  if (!url) return true;
  const upper = url.trim().toUpperCase();
  return (
    upper.includes('YOUR-MBITE-STOREFRONT-URL') ||
    upper.includes('YOUR-MBITEOS-URL')
  );
}

export function isStandaloneStorefrontBootEnabled(
  envOverride?: Record<string, string | undefined>
): boolean {
  const val =
    readEnvValue('VITE_STANDALONE_STOREFRONT', envOverride) ||
    readEnvValue('NEXT_PUBLIC_STANDALONE_STOREFRONT', envOverride);
  return val.toLowerCase() === 'true' || val === '1';
}

function stripUnsafeChars(value: unknown, maxLen: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  const cleaned = value
    .replace(/[\u0000-\u001F\u007F<>]/g, '')
    .trim()
    .slice(0, maxLen);
  return cleaned || undefined;
}

export function sanitizeSsoMerchantPayload(
  input: Partial<SsoMerchantPayload> | null | undefined
): SsoMerchantPayload | null {
  if (!input || typeof input !== 'object') return null;

  const accountNumberRaw =
    typeof input.accountNumber === 'string'
      ? input.accountNumber.replace(/[^\d]/g, '').slice(0, 20)
      : undefined;

  const clean: SsoMerchantPayload = {};
  const businessName = stripUnsafeChars(input.businessName, 120);
  const bankName = stripUnsafeChars(input.bankName, 80);
  const accountName = stripUnsafeChars(input.accountName, 120);
  const email = stripUnsafeChars(input.email, 120)?.toLowerCase();
  const phone = stripUnsafeChars(input.phone, 32);
  const countryCode = stripUnsafeChars(input.countryCode, 8)?.toUpperCase();
  const currencyCode = stripUnsafeChars(input.currencyCode, 8)?.toUpperCase();

  if (businessName) clean.businessName = businessName;
  if (bankName) clean.bankName = bankName;
  if (accountNumberRaw) clean.accountNumber = accountNumberRaw;
  if (accountName) clean.accountName = accountName;
  if (email) clean.email = email;
  if (phone) clean.phone = phone;
  if (countryCode) clean.countryCode = countryCode;
  if (currencyCode) clean.currencyCode = currencyCode;

  return Object.keys(clean).length > 0 ? clean : null;
}

function utf8ToBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToUtf8(b64Url: string): string {
  const padded = b64Url.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64Url.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function encodeSsoMerchantPayload(
  payload?: Partial<SsoMerchantPayload> | null
): string | null {
  const clean = sanitizeSsoMerchantPayload(payload);
  if (!clean) return null;
  try {
    const encoded = utf8ToBase64Url(JSON.stringify(clean));
    return encoded.length <= MAX_SSO_PARAM_LENGTH ? encoded : null;
  } catch {
    return null;
  }
}

export function parseSsoMerchantParam(
  searchOrUrl?: string | null
): SsoMerchantPayload | null {
  if (!searchOrUrl || typeof searchOrUrl !== 'string') return null;
  try {
    let queryString = searchOrUrl.trim();
    if (queryString.includes('?')) {
      queryString = queryString.slice(queryString.indexOf('?'));
    }
    const params = new URLSearchParams(queryString.startsWith('?') ? queryString.slice(1) : queryString);
    const raw = params.get('sso_merchant');
    if (!raw || raw.length > MAX_SSO_PARAM_LENGTH) return null;
    const decoded = base64UrlToUtf8(raw);
    const parsed = JSON.parse(decoded) as Partial<SsoMerchantPayload>;
    return sanitizeSsoMerchantPayload(parsed);
  } catch {
    return null;
  }
}

export function getEnvMbiteStorefrontUrl(
  envOverride?: Record<string, string | undefined>
): string | null {
  const candidate =
    readEnvValue('VITE_MBITE_STOREFRONT_URL', envOverride) ||
    readEnvValue('NEXT_PUBLIC_MBITE_STOREFRONT_URL', envOverride) ||
    readEnvValue('VITE_STANDALONE_STOREFRONT_URL', envOverride);
  return sanitizeExternalAppUrl(candidate);
}

export function getEnvMbiteOsUrl(
  envOverride?: Record<string, string | undefined>
): string | null {
  const candidate =
    readEnvValue('VITE_MBITEOS_URL', envOverride) ||
    readEnvValue('NEXT_PUBLIC_MBITEOS_URL', envOverride);
  return sanitizeExternalAppUrl(candidate);
}

export function loadSavedStorefrontUrl(): string {
  return sanitizeExternalAppUrl(readBrowserStorage(MBITE_STOREFRONT_URL_STORAGE_KEY)) || '';
}

export function saveStorefrontUrlOverride(rawUrl: string): {
  ok: boolean;
  savedUrl: string;
  error?: string;
} {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    writeBrowserStorage(MBITE_STOREFRONT_URL_STORAGE_KEY, '');
    return { ok: true, savedUrl: '' };
  }
  const clean = sanitizeExternalAppUrl(trimmed);
  if (!clean) {
    return {
      ok: false,
      savedUrl: loadSavedStorefrontUrl(),
      error: 'Enter a valid http:// or https:// URL (e.g. https://mbite-storefront.web.app).',
    };
  }
  writeBrowserStorage(MBITE_STOREFRONT_URL_STORAGE_KEY, clean);
  return { ok: true, savedUrl: clean };
}

export function loadSavedMbiteOsUrl(): string {
  return sanitizeExternalAppUrl(readBrowserStorage(MBITEOS_URL_STORAGE_KEY)) || '';
}

export function saveMbiteOsUrlOverride(rawUrl: string): {
  ok: boolean;
  savedUrl: string;
  error?: string;
} {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    writeBrowserStorage(MBITEOS_URL_STORAGE_KEY, '');
    return { ok: true, savedUrl: '' };
  }
  const clean = sanitizeExternalAppUrl(trimmed);
  if (!clean) {
    return {
      ok: false,
      savedUrl: loadSavedMbiteOsUrl(),
      error: 'Enter a valid http:// or https:// URL (e.g. https://mbiteos.web.app).',
    };
  }
  writeBrowserStorage(MBITEOS_URL_STORAGE_KEY, clean);
  return { ok: true, savedUrl: clean };
}

export function resolveMbiteStorefrontUrl(options?: {
  env?: Record<string, string | undefined>;
  overrideUrl?: string | null;
  includeSso?: boolean;
  ssoMerchant?: Partial<SsoMerchantPayload> | null;
}): string {
  const envUrl = getEnvMbiteStorefrontUrl(options?.env);
  const overrideRaw =
    options?.overrideUrl !== undefined
      ? options.overrideUrl
      : loadSavedStorefrontUrl();
  const savedUrl = sanitizeExternalAppUrl(overrideRaw);

  let baseUrl: string;
  if (envUrl && !isPlaceholderEcosystemUrl(envUrl)) {
    baseUrl = envUrl;
  } else if (savedUrl) {
    baseUrl = savedUrl;
  } else if (envUrl) {
    baseUrl = envUrl;
  } else {
    baseUrl = DEFAULT_MBITE_STOREFRONT_URL;
  }

  if (options?.includeSso && options?.ssoMerchant) {
    const token = encodeSsoMerchantPayload(options.ssoMerchant);
    if (token) {
      try {
        const parsed = new URL(baseUrl);
        parsed.searchParams.set('sso_merchant', token);
        return parsed.toString();
      } catch {
        return baseUrl;
      }
    }
  }

  return baseUrl;
}

export function resolveMbiteOsUrl(options?: {
  env?: Record<string, string | undefined>;
  overrideUrl?: string | null;
}): string {
  const envUrl = getEnvMbiteOsUrl(options?.env);
  const overrideRaw =
    options?.overrideUrl !== undefined ? options.overrideUrl : loadSavedMbiteOsUrl();
  const savedUrl = sanitizeExternalAppUrl(overrideRaw);

  if (envUrl && !isPlaceholderEcosystemUrl(envUrl)) {
    return envUrl;
  }
  if (savedUrl) {
    return savedUrl;
  }
  if (envUrl) {
    return envUrl;
  }
  return DEFAULT_MBITEOS_URL;
}
