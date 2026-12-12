export type AnalyticsConsentStatus = 'granted' | 'denied';

export type AnalyticsEventName =
  | 'page_view'
  | 'cta_click'
  | 'workspace_mode_preview'
  | 'vertical_tab_select'
  | 'pricing_currency_change'
  | 'pricing_billing_toggle'
  | 'pricing_plan_click'
  | 'faq_expand'
  | 'onboarding_step_view'
  | 'onboarding_business_launched'
  | 'support_hub_open'
  | 'social_link_click'
  | 'explainer_play_toggle'
  | 'explainer_chapter_jump';

const CONSENT_STORAGE_KEY = 'mbite_analytics_consent';
const GTAG_SCRIPT_ID = 'mbite-ga4-gtag-script';

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

let analyticsInitialized = false;

function getMeasurementId(): string {
  try {
    const id = (import.meta.env?.VITE_GA_MEASUREMENT_ID || '').trim();
    return id;
  } catch {
    return '';
  }
}

export function getSavedAnalyticsConsent(): AnalyticsConsentStatus | null {
  if (typeof window === 'undefined') return null;
  try {
    const val = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    if (val === 'granted' || val === 'denied') return val;
  } catch {
    // ignore storage errors
  }
  return null;
}

function ensureGtagShim(): void {
  if (typeof window === 'undefined') return;
  window.dataLayer = window.dataLayer || [];
  if (typeof window.gtag !== 'function') {
    window.gtag = function gtag(...args: unknown[]) {
      window.dataLayer?.push(args);
    };
  }
}

export function initAnalytics(): void {
  if (typeof window === 'undefined' || analyticsInitialized) return;
  analyticsInitialized = true;

  const measurementId = getMeasurementId();
  const savedConsent = getSavedAnalyticsConsent();

  ensureGtagShim();

  // Strictly invoke Consent Mode v2 default BEFORE loading gtag/js
  window.gtag?.('consent', 'default', {
    analytics_storage: 'denied',
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
    wait_for_update: 500,
  });

  if (savedConsent === 'granted') {
    window.gtag?.('consent', 'update', {
      analytics_storage: 'granted',
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
    });
  }

  // Graceful no-op for external network script if measurement ID is not configured
  if (!measurementId) return;

  window.gtag?.('js', new Date());
  window.gtag?.('config', measurementId, {
    send_page_view: false,
    anonymize_ip: true,
  });

  if (!document.getElementById(GTAG_SCRIPT_ID)) {
    const script = document.createElement('script');
    script.id = GTAG_SCRIPT_ID;
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
    document.head.appendChild(script);
  }
}

export function setAnalyticsConsent(choice: AnalyticsConsentStatus): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CONSENT_STORAGE_KEY, choice);
  } catch {
    // ignore storage errors
  }

  initAnalytics();

  window.gtag?.('consent', 'update', {
    analytics_storage: choice,
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
  });

  if (choice === 'granted') {
    trackPageView(window.location.pathname || '/', document.title);
  }
}

export function trackEvent(
  eventName: AnalyticsEventName,
  params: Record<string, string | number | boolean | undefined> = {}
): void {
  if (typeof window === 'undefined') return;
  const measurementId = getMeasurementId();
  const cleanedParams: Record<string, string | number | boolean> = {};
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined) cleanedParams[k] = v;
  }

  if (!measurementId) return;

  initAnalytics();
  if (getSavedAnalyticsConsent() !== 'granted') return;

  window.gtag?.('event', eventName, cleanedParams);
}

export function trackPageView(pagePath: string, pageTitle?: string): void {
  trackEvent('page_view', {
    page_path: pagePath,
    page_title: pageTitle || (typeof document !== 'undefined' ? document.title : 'MbiteOS'),
  });
}
