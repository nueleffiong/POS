export interface ScannerActiveElementDescriptor {
  tagName?: string | null;
  isContentEditable?: boolean;
  inputType?: string | null;
  datasetScannerField?: string | null;
}

export function isEditableFormControl(el: ScannerActiveElementDescriptor | null | undefined): boolean {
  if (!el) return false;
  if (el.isContentEditable) return true;
  const tag = String(el.tagName || '').toUpperCase();
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag === 'INPUT') {
    const type = String(el.inputType || 'text').toLowerCase();
    // Non-text inputs like checkboxes, buttons, radios do not accept typed characters
    return !['button', 'submit', 'reset', 'checkbox', 'radio', 'file', 'range', 'color'].includes(
      type
    );
  }
  return false;
}

/**
 * Determines whether the global HID keyboard-wedge scanner should buffer/intercept a keydown event:
 * - Never steal normal manual keystrokes or paste bursts inside an active text input, textarea, or select.
 * - Exception: if a barcode-scanner burst finishes with Enter/Tab at hardware speed, we only treat it
 *   as a global HID scan when NOT typing inside an unrelated form field, OR when the focused field
 *   explicitly opts into barcode capture (`data-scanner-field="barcode"`).
 */
export function shouldScannerInterceptKeydown(params: {
  activeElement: ScannerActiveElementDescriptor | null | undefined;
  key: string;
  bufferLength: number;
  minChars: number;
  isHardwareBurstConfirmed: boolean;
}): {
  shouldBufferChar: boolean;
  shouldInterceptTerminator: boolean;
} {
  const isFormField = isEditableFormControl(params.activeElement);
  const isBarcodeField = params.activeElement?.datasetScannerField === 'barcode';

  if (params.key === 'Enter' || params.key === 'Tab') {
    if (
      params.bufferLength >= params.minChars &&
      params.isHardwareBurstConfirmed &&
      (!isFormField || isBarcodeField)
    ) {
      return {
        shouldBufferChar: false,
        shouldInterceptTerminator: true,
      };
    }
    return {
      shouldBufferChar: false,
      shouldInterceptTerminator: false,
    };
  }

  // Never hijack printable keystrokes when user is typing inside any form input/textarea/select,
  // unless it is specifically the dedicated barcode field (where we still never delete manual chars).
  if (isFormField && !isBarcodeField) {
    return {
      shouldBufferChar: false,
      shouldInterceptTerminator: false,
    };
  }

  return {
    shouldBufferChar: true,
    shouldInterceptTerminator: false,
  };
}

/**
 * Computes updated SKU form fields after a scanner event when the Add/Edit Inventory SKU modal is open.
 * Always writes `barcode`, and only populates `sku` if `sku` is currently empty.
 */
export function applyBarcodeScanToSkuForm<T extends { barcode: string; sku: string }>(
  form: T,
  scannedCode: string
): T {
  const cleanCode = scannedCode.trim();
  if (!cleanCode) return form;
  return {
    ...form,
    barcode: cleanCode,
    sku: form.sku.trim() ? form.sku : cleanCode,
  };
}
