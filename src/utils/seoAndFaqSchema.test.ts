import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  PAYSYNCOS_SEO_METADATA,
  PAYSYNCOS_FAQ_ITEMS,
  buildSoftwareApplicationJsonLd,
  buildFaqPageJsonLd,
} from './seoAndFaqSchema';

describe('SEO, AEO & FAQ Schema Builders', () => {
  it('defines exact title, description, and semantic keywords for PaySyncOS', () => {
    assert.equal(
      PAYSYNCOS_SEO_METADATA.title,
      'PaySyncOS | The Multi-Vertical Retail & Hospitality POS OS'
    );
    assert.ok(
      PAYSYNCOS_SEO_METADATA.description.includes(
        'Protect your store from stock shrinkage and transfer fraud.'
      )
    );
    assert.ok(
      PAYSYNCOS_SEO_METADATA.keywords.includes('retail operating system Nigeria')
    );
    assert.ok(
      PAYSYNCOS_SEO_METADATA.keywords.includes('ESC/POS thermal printer receipt POS')
    );
  });

  it('builds valid SoftwareApplication JSON-LD schema with AggregateOffer', () => {
    const schema = buildSoftwareApplicationJsonLd();
    assert.equal(schema['@context'], 'https://schema.org');
    assert.equal(schema['@type'], 'SoftwareApplication');
    assert.equal(schema.name, 'PaySyncOS');
    assert.equal(schema.operatingSystem, 'Web, Android, iOS, Windows, macOS');
    assert.equal(schema.offers['@type'], 'AggregateOffer');
    assert.equal(schema.offers.priceCurrency, 'NGN');
    assert.equal(schema.offers.lowPrice, '6500');
    assert.equal(schema.offers.highPrice, '25000');
    assert.equal(schema.offers.offerCount, '3');
  });

  it('builds valid FAQPage JSON-LD schema with all 7 required AEO questions and answers', () => {
    const faqSchema = buildFaqPageJsonLd();
    assert.equal(faqSchema['@context'], 'https://schema.org');
    assert.equal(faqSchema['@type'], 'FAQPage');
    assert.equal(faqSchema.mainEntity.length, 7);
    assert.equal(PAYSYNCOS_FAQ_ITEMS.length, 7);
    assert.equal(
      faqSchema.mainEntity[0].name,
      'What is PaySyncOS and who is it built for?'
    );
    assert.equal(
      faqSchema.mainEntity[6].name,
      'What hardware (scanners and receipt printers) does PaySyncOS support?'
    );
  });
});
