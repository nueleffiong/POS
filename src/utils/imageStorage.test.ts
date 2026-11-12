import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  compressImageClientSide,
  uploadProductImageToStorage,
  getProductDisplayImageUrl,
  VERTICAL_PRODUCT_PRESET_IMAGES,
} from './imageStorage';

describe('Image Compression & Storage Logic', () => {
  test('compressImageClientSide runs in Node fallback mode without crashing', async () => {
    const fakeBuffer = Buffer.from('fake-image-bytes-for-unit-test');
    const fakeBlob = new Blob([fakeBuffer], { type: 'image/jpeg' });

    const result = await compressImageClientSide(fakeBlob, 800, 800);
    assert.ok(result.dataUrl.startsWith('data:image/jpeg;base64,'));
    assert.ok(result.sizeKb > 0);
    assert.equal(result.width, 800);
    assert.equal(result.height, 600);
  });

  test('uploadProductImageToStorage returns storageKey and publicUrl', async () => {
    const fakeBlob = new Blob(['test-binary-data'], { type: 'image/jpeg' });
    const result = await uploadProductImageToStorage(fakeBlob, 'IND-SP-40');

    assert.equal(result.storageBucket, 'product-images');
    assert.ok(result.storageKey.startsWith('ind-sp-40-'));
    assert.ok(result.publicUrl.length > 0);
  });

  test('getProductDisplayImageUrl resolves custom imageUrl, image_url, or preset', () => {
    // Custom imageUrl
    const custom = getProductDisplayImageUrl({
      sku: 'UNKNOWN-1',
      imageUrl: 'https://example.com/custom.jpg',
    });
    assert.equal(custom, 'https://example.com/custom.jpg');

    // Preset for Indomie
    const preset = getProductDisplayImageUrl({ sku: 'IND-SP-40' });
    assert.equal(preset, VERTICAL_PRODUCT_PRESET_IMAGES['IND-SP-40']);

    // Empty fallback
    const empty = getProductDisplayImageUrl({ sku: 'TOTALLY-UNKNOWN-SKU-999' });
    assert.equal(empty, '');
  });
});
