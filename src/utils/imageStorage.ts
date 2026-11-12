/**
 * PaySyncOS Client-Side Image Compression & Storage Service
 * 
 * Supports:
 * - Client-side image compression to <= 800px width with aspect ratio preservation
 * - Mobile camera capture & desktop drag-and-drop
 * - Supabase Storage bucket ('product-images') upload with offline / client fallback
 * - Branded category placeholders and curated product thumbnails
 */

export interface CompressionResult {
  dataUrl: string;
  blob: Blob;
  sizeKb: number;
  originalSizeKb: number;
  width: number;
  height: number;
  compressionRatioPercent: number;
}

export interface StorageUploadResult {
  publicUrl: string;
  storageBucket: string;
  storageKey: string;
  sizeKb: number;
  originalSizeKb: number;
}

/**
 * Compresses an image file client-side down to a maximum width (default 800px)
 * to ensure high-speed mini-storefront loading and minimal merchant mobile data usage.
 */
export async function compressImageClientSide(
  file: File | Blob,
  maxWidth = 800,
  maxHeight = 800,
  quality = 0.82
): Promise<CompressionResult> {
  const originalSizeKb = Math.max(0.1, Math.round((file.size / 1024) * 10) / 10);

  // In Node.js testing environments where document/Image may not exist:
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    const fallbackBuffer = await file.arrayBuffer();
    const fallbackBase64 = Buffer.from(fallbackBuffer).toString('base64');
    const dataUrl = `data:${file.type || 'image/jpeg'};base64,${fallbackBase64}`;
    return {
      dataUrl,
      blob: file,
      sizeKb: originalSizeKb,
      originalSizeKb,
      width: 800,
      height: 600,
      compressionRatioPercent: 0,
    };
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        let targetWidth = img.width;
        let targetHeight = img.height;

        // Maintain aspect ratio while bounding within maxWidth x maxHeight (800x800)
        if (targetWidth > maxWidth || targetHeight > maxHeight) {
          if (targetWidth / maxWidth > targetHeight / maxHeight) {
            targetHeight = Math.round((targetHeight * maxWidth) / targetWidth);
            targetWidth = maxWidth;
          } else {
            targetWidth = Math.round((targetWidth * maxHeight) / targetHeight);
            targetHeight = maxHeight;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = targetWidth;
        canvas.height = targetHeight;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas 2D context not available'));
          return;
        }

        // Apply smooth bilinear scaling
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

        // Convert to efficient JPEG / WebP format
        const outputMime = 'image/jpeg';
        const dataUrl = canvas.toDataURL(outputMime, quality);

        canvas.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error('Failed to create compressed image blob'));
              return;
            }

            const sizeKb = Math.round((blob.size / 1024) * 10) / 10;
            const compressionRatioPercent =
              originalSizeKb > 0
                ? Math.max(0, Math.round(((originalSizeKb - sizeKb) / originalSizeKb) * 100))
                : 0;

            resolve({
              dataUrl,
              blob,
              sizeKb,
              originalSizeKb,
              width: targetWidth,
              height: targetHeight,
              compressionRatioPercent,
            });
          },
          outputMime,
          quality
        );
      };

      img.onerror = () => reject(new Error('Invalid image file'));
      img.src = event.target?.result as string;
    };

    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}

/**
 * Uploads a compressed image to Supabase Storage bucket ('product-images')
 * with graceful fallback to compressed persistent data URLs.
 */
export async function uploadProductImageToStorage(
  file: File | Blob,
  skuCode: string
): Promise<StorageUploadResult> {
  const compressed = await compressImageClientSide(file, 800, 800, 0.82);
  const cleanSku = (skuCode || 'item').toLowerCase().replace(/[^a-z0-9_-]/g, '-');
  const timestamp = Date.now();
  const storageKey = `${cleanSku}-${timestamp}.jpg`;
  const storageBucket = 'product-images';

  const supabaseUrl = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_URL) || '';
  const supabaseAnonKey = (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SUPABASE_ANON_KEY) || '';

  if (supabaseUrl && supabaseAnonKey && typeof fetch !== 'undefined') {
    try {
      const uploadEndpoint = `${supabaseUrl}/storage/v1/object/${storageBucket}/${storageKey}`;
      const res = await fetch(uploadEndpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${supabaseAnonKey}`,
          apikey: supabaseAnonKey,
          'Content-Type': 'image/jpeg',
          'x-upsert': 'true',
        },
        body: compressed.blob,
      });

      if (res.ok) {
        const publicUrl = `${supabaseUrl}/storage/v1/object/public/${storageBucket}/${storageKey}`;
        return {
          publicUrl,
          storageBucket,
          storageKey,
          sizeKb: compressed.sizeKb,
          originalSizeKb: compressed.originalSizeKb,
        };
      }
    } catch {
      // Gracefully fall back to compressed data URL
    }
  }

  // Fallback: Return client-side compressed data URL (persists in app state, Dexie, & local storage)
  return {
    publicUrl: compressed.dataUrl,
    storageBucket,
    storageKey,
    sizeKb: compressed.sizeKb,
    originalSizeKb: compressed.originalSizeKb,
  };
}

/**
 * High-performance royalty-free default photo library for core merchant verticals
 */
export const VERTICAL_PRODUCT_PRESET_IMAGES: Record<string, string> = {
  // Provisions & Bulk Cartons
  'IND-SP-40': 'https://images.unsplash.com/photo-1612927601601-6638404737ce?auto=format&fit=crop&w=800&q=80',
  'PEAK-RF-400': 'https://images.unsplash.com/photo-1550583724-b2692b85b150?auto=format&fit=crop&w=800&q=80',
  'POW-OIL-3L': 'https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?auto=format&fit=crop&w=800&q=80',
  'GP-SEMO-5KG': 'https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&w=800&q=80',
  'DAN-SUG-1KG': 'https://images.unsplash.com/photo-1581441363689-1f3c3c414635?auto=format&fit=crop&w=800&q=80',
  'DANO-FC-800': 'https://images.unsplash.com/photo-1563636619-e9143da7973b?auto=format&fit=crop&w=800&q=80',
  'MILO-TIN-500': 'https://images.unsplash.com/photo-1544787219-7f47ccb76574?auto=format&fit=crop&w=800&q=80',
  'SUN-DET-2KG': 'https://images.unsplash.com/photo-1585842378054-ee2e52f94ba2?auto=format&fit=crop&w=800&q=80',
  'SUP-YOG-EXP01': 'https://images.unsplash.com/photo-1488477181946-6428a0291777?auto=format&fit=crop&w=800&q=80',

  // Beverages
  'MALT-CAN-24': 'https://images.unsplash.com/photo-1581009146145-b5ef050c2e1e?auto=format&fit=crop&w=800&q=80',
  'COKE-50CL-12': 'https://images.unsplash.com/photo-1622483767028-3f66f32aef97?auto=format&fit=crop&w=800&q=80',
  'EVA-75CL-12': 'https://images.unsplash.com/photo-1548839140-29a749e1bc4e?auto=format&fit=crop&w=800&q=80',

  // Pharmacy
  'EMZ-PARA-500': 'https://images.unsplash.com/photo-1584308666744-24d5c474f2ae?auto=format&fit=crop&w=800&q=80',
  'PHM-AUG-625': 'https://images.unsplash.com/photo-1471864190281-a93a3070b6de?auto=format&fit=crop&w=800&q=80',
  'PHM-LON-DS': 'https://images.unsplash.com/photo-1587854692152-cbe660dbde88?auto=format&fit=crop&w=800&q=80',
  'PHM-SYR-EXP': 'https://images.unsplash.com/photo-1585435557343-3b092031a831?auto=format&fit=crop&w=800&q=80',
  'PHM-OMR-M3': 'https://images.unsplash.com/photo-1576091160550-2173dba999ef?auto=format&fit=crop&w=800&q=80',

  // Boutique & Luxury
  'BTQ-ADIRE-L': 'https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&w=800&q=80',
  'BTQ-LOAF-43': 'https://images.unsplash.com/photo-1533867617858-e7b97e060509?auto=format&fit=crop&w=800&q=80',
  'BTQ-OUD-100': 'https://images.unsplash.com/photo-1594035910387-fea47794261f?auto=format&fit=crop&w=800&q=80',
};

/**
 * Returns either the product's custom image_url, imageUrl, a curated preset, or empty string.
 */
export function getProductDisplayImageUrl(product: {
  sku?: string;
  imageUrl?: string;
  image_url?: string;
}): string {
  if (product.imageUrl && product.imageUrl.trim()) return product.imageUrl.trim();
  if (product.image_url && product.image_url.trim()) return product.image_url.trim();
  if (product.sku && VERTICAL_PRODUCT_PRESET_IMAGES[product.sku]) {
    return VERTICAL_PRODUCT_PRESET_IMAGES[product.sku];
  }
  return '';
}
