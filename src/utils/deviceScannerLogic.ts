import { useEffect, useState } from 'react';

export const HID_BURST_THRESHOLD_MS = 50;

const MOBILE_HANDSET_UA_RE = /Android|iPhone|iPod|BlackBerry|IEMobile|Opera Mini/i;
const TABLET_OR_IPAD_UA_RE = /iPad|Tablet|PlayBook|Silk|Kindle/i;
const DESKTOP_OS_UA_RE = /Windows NT|Macintosh|X11|CrOS/i;

/**
 * Returns `true` strictly for mobile phone handsets so desktop PCs, laptops,
 * and iPads/tablets rely exclusively on USB/Bluetooth HID scanners and manual entry.
 */
export function isMobilePhoneDevice(
  userAgentOverride?: string,
  viewportWidthOverride?: number
): boolean {
  const ua =
    userAgentOverride !== undefined
      ? userAgentOverride
      : typeof navigator !== 'undefined'
      ? navigator.userAgent || ''
      : '';

  const width =
    viewportWidthOverride !== undefined
      ? viewportWidthOverride
      : typeof window !== 'undefined'
      ? window.innerWidth
      : 1280;

  if (!ua) return false;
  if (TABLET_OR_IPAD_UA_RE.test(ua)) return false;
  if (DESKTOP_OS_UA_RE.test(ua) && !/iPhone|iPod|Android/i.test(ua)) return false;
  if (!MOBILE_HANDSET_UA_RE.test(ua)) return false;

  // Enforce mobile phone viewport ceiling (< 768px)
  return width < 768;
}

export function canUseCameraScannerForViewport(
  userAgentOverride?: string,
  viewportWidthOverride?: number
): boolean {
  return isMobilePhoneDevice(userAgentOverride, viewportWidthOverride);
}

export function useIsMobilePhone(): boolean {
  const [isMobilePhone, setIsMobilePhone] = useState<boolean>(() => isMobilePhoneDevice());

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const update = () => {
      setIsMobilePhone(isMobilePhoneDevice());
    };

    update();
    window.addEventListener('resize', update);

    let mediaQuery: MediaQueryList | null = null;
    if (typeof window.matchMedia === 'function') {
      mediaQuery = window.matchMedia('(max-width: 767px)');
      if (typeof mediaQuery.addEventListener === 'function') {
        mediaQuery.addEventListener('change', update);
      }
    }

    return () => {
      window.removeEventListener('resize', update);
      if (mediaQuery && typeof mediaQuery.removeEventListener === 'function') {
        mediaQuery.removeEventListener('change', update);
      }
    };
  }, []);

  return isMobilePhone;
}
