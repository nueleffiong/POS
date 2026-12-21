import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyBarcodeScanToSkuForm,
  isEditableFormControl,
  shouldScannerInterceptKeydown,
} from './scannerInputGuard.ts';

describe('scannerInputGuard', () => {
  it('detects editable form controls accurately', () => {
    assert.equal(isEditableFormControl({ tagName: 'INPUT', inputType: 'text' }), true);
    assert.equal(isEditableFormControl({ tagName: 'TEXTAREA' }), true);
    assert.equal(isEditableFormControl({ tagName: 'SELECT' }), true);
    assert.equal(isEditableFormControl({ tagName: 'DIV', isContentEditable: true }), true);
    assert.equal(isEditableFormControl({ tagName: 'INPUT', inputType: 'checkbox' }), false);
    assert.equal(isEditableFormControl({ tagName: 'BUTTON' }), false);
  });

  it('never buffers or intercepts keystrokes inside regular text inputs or selects', () => {
    const typingInName = shouldScannerInterceptKeydown({
      activeElement: { tagName: 'INPUT', inputType: 'text' },
      key: '5',
      bufferLength: 0,
      minChars: 5,
      isHardwareBurstConfirmed: false,
    });
    assert.equal(typingInName.shouldBufferChar, false);

    const enterInTextInput = shouldScannerInterceptKeydown({
      activeElement: { tagName: 'INPUT', inputType: 'text' },
      key: 'Enter',
      bufferLength: 10,
      minChars: 5,
      isHardwareBurstConfirmed: true,
    });
    assert.equal(enterInTextInput.shouldInterceptTerminator, false);
  });

  it('allows global HID scans outside inputs and on the dedicated barcode field', () => {
    const bodyBurst = shouldScannerInterceptKeydown({
      activeElement: { tagName: 'BODY' },
      key: 'Enter',
      bufferLength: 13,
      minChars: 5,
      isHardwareBurstConfirmed: true,
    });
    assert.equal(bodyBurst.shouldInterceptTerminator, true);

    const barcodeFieldBurst = shouldScannerInterceptKeydown({
      activeElement: { tagName: 'INPUT', inputType: 'text', datasetScannerField: 'barcode' },
      key: 'Enter',
      bufferLength: 13,
      minChars: 5,
      isHardwareBurstConfirmed: true,
    });
    assert.equal(barcodeFieldBurst.shouldInterceptTerminator, true);
  });

  it('writes scanned barcode and preserves non-empty SKU', () => {
    const withExistingSku = applyBarcodeScanToSkuForm(
      { barcode: '', sku: 'SKU-EXISTING' },
      '6151100022234'
    );
    assert.equal(withExistingSku.barcode, '6151100022234');
    assert.equal(withExistingSku.sku, 'SKU-EXISTING');

    const withEmptySku = applyBarcodeScanToSkuForm(
      { barcode: '', sku: '   ' },
      '6151100022234'
    );
    assert.equal(withEmptySku.barcode, '6151100022234');
    assert.equal(withEmptySku.sku, '6151100022234');
  });
});
