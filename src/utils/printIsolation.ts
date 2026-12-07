export type ReceiptPrintPaperFormat = '58mm' | '80mm' | 'A4';

const PRINT_STYLE_ID = 'mbite-isolated-print-style';
const PRINT_PORTAL_ID = 'mbite-print-portal';
const PRINT_BODY_CLASS = 'mbite-print-isolated';

export function getReceiptPrintPageCssRule(format: ReceiptPrintPaperFormat): string {
  if (format === '58mm') {
    return '@page { size: 58mm auto; margin: 0; }';
  }
  if (format === 'A4') {
    return '@page { size: A4 portrait; margin: 12mm; }';
  }
  return '@page { size: 80mm auto; margin: 0; }';
}

export function cleanupIsolatedPrintPortal(): void {
  if (typeof document === 'undefined') return;
  document.body.classList.remove(PRINT_BODY_CLASS);
  const existingPortal = document.getElementById(PRINT_PORTAL_ID);
  if (existingPortal) {
    existingPortal.remove();
  }
}

/**
 * Waits for every <img> inside a printable DOM container to finish loading/decoding,
 * gracefully hiding broken images so broken-image icons never appear on printed receipts.
 */
export async function waitForContainerImagesReady(
  container: HTMLElement,
  timeoutMs = 1500
): Promise<void> {
  const images = Array.from(container.querySelectorAll('img'));
  if (images.length === 0) return;

  const waitSingle = (img: HTMLImageElement) =>
    new Promise<void>((resolve) => {
      const finish = () => {
        if (img.naturalWidth === 0) {
          img.style.display = 'none';
        }
        resolve();
      };

      const onError = () => {
        img.style.display = 'none';
        resolve();
      };

      if (img.complete) {
        if (img.naturalWidth === 0) {
          img.style.display = 'none';
          resolve();
          return;
        }
        if (typeof img.decode === 'function') {
          img.decode().then(() => resolve()).catch(() => resolve());
        } else {
          resolve();
        }
        return;
      }

      img.addEventListener('load', finish, { once: true });
      img.addEventListener('error', onError, { once: true });
    });

  await Promise.race([
    Promise.all(images.map(waitSingle)),
    new Promise<void>((resolve) => {
      if (typeof window !== 'undefined') {
        window.setTimeout(resolve, timeoutMs);
      } else {
        setTimeout(resolve, timeoutMs);
      }
    }),
  ]);
}

/**
 * Isolates a single DOM node into a body-level print portal so sidebars, modals,
 * navbars, and buttons are hidden (`display: none`) during `window.print()`,
 * supporting 58mm thermal rolls, 80mm thermal rolls, and A4 sheets without blank pages.
 */
export function triggerIsolatedDomPrint(options: {
  sourceElement: HTMLElement | null;
  pageCssRule: string;
  contentWidthCss?: string;
  contentPaddingCss?: string;
}): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined' || !options.sourceElement) {
    return false;
  }

  cleanupIsolatedPrintPortal();

  let styleEl = document.getElementById(PRINT_STYLE_ID) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = PRINT_STYLE_ID;
    document.head.appendChild(styleEl);
  }

  const widthCss = options.contentWidthCss || '100%';
  const paddingCss = options.contentPaddingCss || '0';

  styleEl.textContent = `
    @media print {
      ${options.pageCssRule}
      html, body {
        margin: 0 !important;
        padding: 0 !important;
        background: #ffffff !important;
        color: #09090b !important;
        height: auto !important;
        min-height: 0 !important;
        overflow: visible !important;
      }
      body.${PRINT_BODY_CLASS} > *:not(#${PRINT_PORTAL_ID}) {
        display: none !important;
      }
      #${PRINT_PORTAL_ID} {
        display: block !important;
        width: ${widthCss} !important;
        max-width: ${widthCss} !important;
        margin: 0 auto !important;
        padding: ${paddingCss} !important;
        background: #ffffff !important;
        color: #09090b !important;
      }
      #${PRINT_PORTAL_ID} img {
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      #${PRINT_PORTAL_ID} .mbite-receipt-logo,
      #${PRINT_PORTAL_ID} img.mbite-receipt-logo {
        max-height: 44px !important;
        width: auto !important;
        max-width: 160px !important;
        object-fit: contain !important;
        display: block !important;
        margin: 0 auto 6px !important;
      }
      #${PRINT_PORTAL_ID} .mbite-print-page-break,
      #${PRINT_PORTAL_ID} .paysync-print-page-break {
        page-break-after: always !important;
        break-after: page !important;
      }
      #${PRINT_PORTAL_ID} .mbite-print-page-break:last-child,
      #${PRINT_PORTAL_ID} .paysync-print-page-break:last-child {
        page-break-after: auto !important;
        break-after: auto !important;
      }
      #${PRINT_PORTAL_ID} .print\\:hidden {
        display: none !important;
      }
    }
  `;

  const portal = document.createElement('div');
  portal.id = PRINT_PORTAL_ID;
  portal.className = 'hidden print:block';

  const cloned = options.sourceElement.cloneNode(true) as HTMLElement;
  cloned.removeAttribute('id');
  cloned.classList.remove('hidden');
  cloned.style.display = 'block';
  cloned.style.maxWidth = '100%';
  cloned.style.width = '100%';
  cloned.style.margin = '0';
  cloned.style.boxShadow = 'none';
  cloned.style.border = 'none';

  // Ensure cloned receipt logos maintain print-safe dimensions and hide cleanly on error
  Array.from(cloned.querySelectorAll('img')).forEach((img) => {
    img.addEventListener('error', () => {
      img.style.display = 'none';
    });
    if (img.classList.contains('mbite-receipt-logo')) {
      img.style.maxHeight = '44px';
      img.style.width = 'auto';
      img.style.objectFit = 'contain';
      img.style.display = 'block';
      img.style.margin = '0 auto 6px';
    }
  });

  portal.appendChild(cloned);
  document.body.appendChild(portal);
  document.body.classList.add(PRINT_BODY_CLASS);

  const handleAfterPrint = () => {
    cleanupIsolatedPrintPortal();
    window.removeEventListener('afterprint', handleAfterPrint);
  };
  window.addEventListener('afterprint', handleAfterPrint);

  // Safety cleanup if browser does not fire afterprint cleanly
  window.setTimeout(() => {
    cleanupIsolatedPrintPortal();
    window.removeEventListener('afterprint', handleAfterPrint);
  }, 60000);

  const hasImages = cloned.querySelectorAll('img').length > 0;

  if (!hasImages) {
    if (typeof window.print === 'function') {
      window.print();
    }
    return true;
  }

  void waitForContainerImagesReady(portal).then(() => {
    if (typeof window.print === 'function') {
      window.print();
    }
  });

  return true;
}
