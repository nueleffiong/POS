import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeScannedBarcode,
  detectBarcodeSymbology,
  evaluateHidKeystrokeStream,
  shouldDedupeScan,
} from './barcodeScannerEngine';
import {
  getLineCharWidth,
  formatTwoColumnReceiptLine,
  chunkByteBuffer,
  buildCashDrawerKickCommand,
  buildEscPosReceiptBuffer,
  ESC_POS_COMMANDS,
  EscPosReceiptPayload,
} from './thermalPrinterEngine';

test('sanitizeScannedBarcode strips ASCII control characters and whitespace', () => {
  assert.equal(sanitizeScannedBarcode('\x026151234567890\r\n\x03'), '6151234567890');
  assert.equal(sanitizeScannedBarcode('  PHM-AUG-625\t '), 'PHM-AUG-625');
});

test('detectBarcodeSymbology accurately identifies 1D and 2D symbologies', () => {
  assert.equal(detectBarcodeSymbology('6151234567890'), 'EAN-13');
  assert.equal(detectBarcodeSymbology('12345678'), 'EAN-8');
  assert.equal(detectBarcodeSymbology('012345678905'), 'UPC-A');
  assert.equal(detectBarcodeSymbology('0123456'), 'UPC-E');
  assert.equal(detectBarcodeSymbology('358920104829104'), 'IMEI-15');
  assert.equal(detectBarcodeSymbology('10615123456789'), 'ITF');
  assert.equal(detectBarcodeSymbology('PHM-AUG-625'), 'Code 39');
  assert.equal(detectBarcodeSymbology('Sku_Lower_128'), 'Code 128');
  assert.equal(detectBarcodeSymbology('https://paysyncos.africa/r/1042'), 'QR Code');
  assert.equal(detectBarcodeSymbology('(01)06151234567890(17)270930(10)B902'), 'DataMatrix');
});

test('evaluateHidKeystrokeStream distinguishes fast hardware HID scans (<40ms) from human typing', () => {
  // Fast hardware burst: 13 digits at 12ms intervals
  const code = '6151234567890';
  const fastSamples = code.split('').map((ch, idx) => ({
    key: ch,
    timestamp: 1000 + idx * 12,
  }));

  const fastEval = evaluateHidKeystrokeStream(fastSamples, 'Enter', {
    thresholdMs: 40,
    suffixKey: 'Enter',
    minChars: 4,
  });

  assert.equal(fastEval.isHardwareScan, true);
  assert.equal(fastEval.code, '6151234567890');
  assert.equal(fastEval.symbology, 'EAN-13');
  assert.equal(fastEval.averageIntervalMs, 12);
  assert.equal(fastEval.suffixDetected, 'Enter');

  // Slow manual human typing: 130ms intervals
  const slowSamples = code.split('').map((ch, idx) => ({
    key: ch,
    timestamp: 1000 + idx * 130,
  }));
  const slowEval = evaluateHidKeystrokeStream(slowSamples, 'Enter', {
    thresholdMs: 40,
    suffixKey: 'Enter',
    minChars: 4,
  });
  assert.equal(slowEval.isHardwareScan, false);
});

test('ThermalPrinterService 80mm (48 chars) and 58mm (32 chars) line formatting and BLE chunking', () => {
  assert.equal(getLineCharWidth('80mm'), 48);
  assert.equal(getLineCharWidth('58mm'), 32);

  const line80 = formatTwoColumnReceiptLine('Total Paid:', 'NGN 45,000', 48);
  assert.equal(line80.length, 48);
  assert.ok(line80.startsWith('Total Paid:'));
  assert.ok(line80.endsWith('NGN 45,000'));

  const line58 = formatTwoColumnReceiptLine('Total Paid:', 'NGN 45,000', 32);
  assert.equal(line58.length, 32);

  // Chunking a 500-byte payload into 140-byte BLE GATT packets
  const dummyBuffer = new Uint8Array(500).fill(0x41);
  const chunks = chunkByteBuffer(dummyBuffer, 140);
  assert.equal(chunks.length, 4);
  assert.equal(chunks[0].length, 140);
  assert.equal(chunks[1].length, 140);
  assert.equal(chunks[2].length, 140);
  assert.equal(chunks[3].length, 80);
});

test('buildEscPosReceiptBuffer and buildCashDrawerKickCommand generate exact ESC/POS byte sequences', () => {
  const kick = buildCashDrawerKickCommand();
  // Starts with 0x1B 0x40 (Init) followed by 0x1B 0x70 0x00 0x19 0xFA (Drawer Kick)
  assert.deepEqual(
    Array.from(kick),
    [...ESC_POS_COMMANDS.INIT, ...ESC_POS_COMMANDS.CASH_DRAWER_KICK]
  );

  const samplePayload: EscPosReceiptPayload = {
    storeName: 'PAYSYNCOS RETAIL',
    branchName: 'Ikeja Branch',
    branchAddress: '14 Allen Ave, Ikeja',
    receiptNumber: 'REC-901',
    dateTimeFormatted: '11/11/2026, 10:00 AM',
    cashierName: 'Blessing Okon',
    terminalLabel: 'Moniepoint Terminal #1',
    shiftBankName: 'Moniepoint MFB',
    shiftAccountNumber: '8093829104',
    items: [
      {
        name: 'Samsung Galaxy A55 5G',
        quantity: 1,
        unitPrice: 565000,
        lineTotal: 565000,
        serialOrImeiNumber: '358920104829104',
      },
    ],
    subtotal: 565000,
    vatAmount: 42375,
    vatPercent: 7.5,
    totalAmount: 607375,
    paymentMethodLabel: 'MONIEPOINT POS',
    customerName: 'Chief Emeka',
    loyaltyPointsEarned: 607,
    customerLoyaltyBalanceAfter: 2607,
  };

  const { byteBuffer, plainTextPreview } = buildEscPosReceiptBuffer(samplePayload, '80mm', true);
  // Check ESC @ initialization at start
  assert.equal(byteBuffer[0], 0x1b);
  assert.equal(byteBuffer[1], 0x40);
  // Check RJ11 drawer kick immediately after init
  assert.equal(byteBuffer[2], 0x1b);
  assert.equal(byteBuffer[3], 0x70);
  assert.equal(byteBuffer[4], 0x00);
  assert.equal(byteBuffer[5], 0x19);
  assert.equal(byteBuffer[6], 0xfa);

  // Check guillotine cut at the end (0x1D, 0x56, 0x41, 0x10)
  const len = byteBuffer.length;
  assert.deepEqual(
    Array.from(byteBuffer.slice(len - 4)),
    [...ESC_POS_COMMANDS.GUILLOTINE_CUT]
  );

  // Check text content includes IMEI, Shift Bank, and Loyalty Balance
  assert.ok(plainTextPreview.includes('358920104829104'));
  assert.ok(plainTextPreview.includes('8093829104'));
  assert.ok(plainTextPreview.includes('2,607 pts'));
});

test('shouldDedupeScan ignores identical codes within 1,500ms window', () => {
  assert.equal(shouldDedupeScan('6151234567890', 10_000, '6151234567890', 10_800), true);
  assert.equal(shouldDedupeScan('6151234567890', 10_000, '6151234567890', 11_499), true);
  assert.equal(shouldDedupeScan('6151234567890', 10_000, '6151234567890', 11_500), false);
  assert.equal(shouldDedupeScan('6151234567890', 10_000, '6159999999999', 10_200), false);
});
