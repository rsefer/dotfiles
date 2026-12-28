---
name: enhance-seo
description: Review a website project for search engine optimization: crawlability and indexing, titles, meta descriptions, headings, structured data, social cards, internal linking, redirects, Core Web Vitals as they affect search, and content structure. Opt-in only; the enhance skill does not run it unless asked. Use when the user asks for an SEO review of a site, theme, or plugin.
disable-model-invocation: true
---

# Enhance SEO

Review this website project for search visibility. Follow `../enhance/protocol.md` for the read-only rule, principles, and output format. If the project does not produce web pages, say so and stop.

## Questions to answer

1. **Crawlability and indexing:** Are `robots.txt`, the XML sitemap, canonical URLs, `noindex` directives, and redirects correct? Could staging or low-value pages be indexed, or important pages blocked? Are there broken links, redirect chains, or unstable URLs?
2. **Metadata:** Does each page type have a unique title and meta description, one `h1`, a sensible heading hierarchy, alt text, and Open Graph/social card tags?
3. **Structured data:** Is schema.org markup (JSON-LD) present where it fits (organization, local business, article, product, breadcrumbs, FAQ), valid, and consistent with visible content?
4. **Page experience:** Which templates likely hurt Core Web Vitals (LCP, CLS, INP): oversized or unoptimized images, render-blocking assets, late-loading fonts, layout shifts, heavy scripts?
5. **Content and internal links:** Where is there thin, duplicate, or competing content, orphan pages, weak internal linking, or stale pages that should be updated, merged, or redirected?
6. **Local and international:** If relevant, are business name/address/phone, location pages, and `hreflang` consistent and correct?

## Principles

- Base findings on the markup, templates, configuration, and content in the repo. Do not guess at rankings or promise results.
- If a Lighthouse run or the live site is available, measure; otherwise say the Core Web Vitals finding is inferred from code.
- On WordPress, find out what an SEO plugin (Yoast, Rank Math, SEOPress) or the theme already outputs before recommending something it handles; fix configuration before writing custom code.
- Do not recommend keyword stuffing, doorway pages, or other tactics that trade long-term trust for short-term gain.
- Stay on search. General accessibility belongs to `enhance-a11y`, design to `enhance-design`; general performance work belongs to `enhance-code`.

## Tags

`crawl`, `metadata`, `structured-data`, `vitals`, `content`, `links`, `local`
