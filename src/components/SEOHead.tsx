import React, { useEffect } from 'react';
import {
  PAYSYNCOS_SEO_METADATA,
  buildSoftwareApplicationJsonLd,
  buildFaqPageJsonLd,
} from '../utils/seoAndFaqSchema';

export const SEOHead: React.FC = () => {
  useEffect(() => {
    document.title = PAYSYNCOS_SEO_METADATA.title;

    const upsertMeta = (attr: 'name' | 'property', key: string, content: string) => {
      let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attr, key);
        document.head.appendChild(el);
      }
      el.setAttribute('content', content);
    };

    upsertMeta('name', 'description', PAYSYNCOS_SEO_METADATA.description);
    upsertMeta('name', 'keywords', PAYSYNCOS_SEO_METADATA.keywords);
    upsertMeta('property', 'og:title', PAYSYNCOS_SEO_METADATA.title);
    upsertMeta('property', 'og:description', PAYSYNCOS_SEO_METADATA.description);
    upsertMeta('name', 'twitter:title', PAYSYNCOS_SEO_METADATA.title);
    upsertMeta('name', 'twitter:description', PAYSYNCOS_SEO_METADATA.description);

    const upsertJsonLd = (id: string, payload: unknown) => {
      let scriptEl = document.head.querySelector(`script#${id}`) as HTMLScriptElement | null;
      if (!scriptEl) {
        scriptEl = document.createElement('script');
        scriptEl.id = id;
        scriptEl.type = 'application/ld+json';
        document.head.appendChild(scriptEl);
      }
      scriptEl.textContent = JSON.stringify(payload, null, 2);
    };

    upsertJsonLd('paysyncos-software-jsonld', buildSoftwareApplicationJsonLd());
    upsertJsonLd('paysyncos-faq-jsonld', buildFaqPageJsonLd());
  }, []);

  return null;
};
