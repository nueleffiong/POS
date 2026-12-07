import { BrowserMultiFormatReader, IScannerControls } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';

export const NATIVE_BARCODE_FORMATS = [
  'ean_13',
  'ean_8',
  'upc_a',
  'upc_e',
  'code_128',
  'code_39',
  'itf',
  'qr_code',
  'data_matrix',
] as const;

export const ZXING_BARCODE_FORMATS: BarcodeFormat[] = [
  BarcodeFormat.EAN_13,
  BarcodeFormat.EAN_8,
  BarcodeFormat.UPC_A,
  BarcodeFormat.UPC_E,
  BarcodeFormat.CODE_128,
  BarcodeFormat.CODE_39,
  BarcodeFormat.ITF,
  BarcodeFormat.QR_CODE,
  BarcodeFormat.DATA_MATRIX,
];

export interface DecodedBarcodeResult {
  code: string;
  engine: 'barcode_detector' | 'zxing';
  rawFormat?: string;
}

function createZxingMultiReader(): BrowserMultiFormatReader {
  const hints = new Map<DecodeHintType, unknown>();
  hints.set(DecodeHintType.POSSIBLE_FORMATS, ZXING_BARCODE_FORMATS);
  hints.set(DecodeHintType.TRY_HARDER, true);
  return new BrowserMultiFormatReader(hints, {
    delayBetweenScanAttempts: 180,
    delayBetweenScanSuccess: 600,
  });
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function createNativeBarcodeDetector(): Promise<any | null> {
  if (typeof window === 'undefined' || !('BarcodeDetector' in window)) {
    return null;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const DetectorClass = (window as any).BarcodeDetector;
    if (typeof DetectorClass.getSupportedFormats === 'function') {
      const supported: string[] = await DetectorClass.getSupportedFormats();
      const filtered = NATIVE_BARCODE_FORMATS.filter((fmt) => supported.includes(fmt));
      if (filtered.length === 0) return null;
      return new DetectorClass({ formats: filtered });
    }
    return new DetectorClass({ formats: [...NATIVE_BARCODE_FORMATS] });
  } catch {
    return null;
  }
}

export interface LiveDecoderSession {
  engine: 'barcode_detector' | 'zxing';
  stop: () => void;
}

/**
 * Starts continuous barcode & QR decoding on an active camera MediaStream,
 * preferring native BarcodeDetector and automatically falling back to @zxing/browser.
 */
export async function startLiveBarcodeDecoding(options: {
  videoElement: HTMLVideoElement;
  stream: MediaStream;
  onDecoded: (result: DecodedBarcodeResult) => void;
}): Promise<LiveDecoderSession> {
  let stopped = false;
  let intervalId: number | null = null;
  let zxingControls: IScannerControls | null = null;

  const nativeDetector = await createNativeBarcodeDetector();

  if (nativeDetector && !stopped) {
    let busy = false;
    intervalId = window.setInterval(async () => {
      if (stopped || busy || !options.videoElement || options.videoElement.readyState < 2) {
        return;
      }
      busy = true;
      try {
        const results = await nativeDetector.detect(options.videoElement);
        if (!stopped && Array.isArray(results) && results.length > 0 && results[0]?.rawValue) {
          options.onDecoded({
            code: String(results[0].rawValue).trim(),
            engine: 'barcode_detector',
            rawFormat: results[0].format,
          });
        }
      } catch {
        // Ignore single-frame detection errors
      } finally {
        busy = false;
      }
    }, 220);

    return {
      engine: 'barcode_detector',
      stop: () => {
        stopped = true;
        if (intervalId !== null) {
          window.clearInterval(intervalId);
          intervalId = null;
        }
      },
    };
  }

  // Fallback to @zxing/browser multi-format decoder
  const reader = createZxingMultiReader();
  try {
    zxingControls = await reader.decodeFromStream(
      options.stream,
      options.videoElement,
      (result) => {
        if (stopped || !result) return;
        const text = result.getText()?.trim();
        if (text) {
          options.onDecoded({
            code: text,
            engine: 'zxing',
            rawFormat: String(result.getBarcodeFormat()),
          });
        }
      }
    );
  } catch {
    // Stream may have been closed before ZXing initialized
  }

  return {
    engine: 'zxing',
    stop: () => {
      stopped = true;
      if (zxingControls) {
        try {
          zxingControls.stop();
        } catch {
          // Ignore stop cleanup errors
        }
        zxingControls = null;
      }
    },
  };
}

function loadImageFromUrl(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not load the selected image file.'));
    img.src = url;
  });
}

/**
 * Decodes a barcode or QR code from an uploaded image File using native BarcodeDetector
 * with an automatic @zxing/browser fallback.
 */
export async function decodeBarcodeFromImageFile(
  file: File
): Promise<DecodedBarcodeResult | null> {
  if (typeof window === 'undefined' || !file) return null;

  const objectUrl = URL.createObjectURL(file);
  try {
    const nativeDetector = await createNativeBarcodeDetector();
    if (nativeDetector) {
      try {
        const img = await loadImageFromUrl(objectUrl);
        const detected = await nativeDetector.detect(img);
        if (Array.isArray(detected) && detected.length > 0 && detected[0]?.rawValue) {
          return {
            code: String(detected[0].rawValue).trim(),
            engine: 'barcode_detector',
            rawFormat: detected[0].format,
          };
        }
      } catch {
        // Fall through to ZXing image decoder
      }
    }

    const reader = createZxingMultiReader();
    try {
      const result = await reader.decodeFromImageUrl(objectUrl);
      const text = result?.getText()?.trim();
      if (text) {
        return {
          code: text,
          engine: 'zxing',
          rawFormat: String(result.getBarcodeFormat()),
        };
      }
    } catch {
      return null;
    }

    return null;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
