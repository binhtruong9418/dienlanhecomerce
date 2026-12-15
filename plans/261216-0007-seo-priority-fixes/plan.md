# SEO priority fixes

Status: in progress · Branch: `dev` (merge to `main` only when deploying) · Created: 2026-12-16

## Goal
Make both sites (phukienquathoinuoc.com, binhminhsmartwatch.com) crawlable and indexable: real links, URLs for pagination, robots/sitemap, per-page meta, no soft-404 indexing, compressed and cacheable assets.

## Phases
| # | Phase | Audit items | Status |
|---|---|---|---|
| 1 | [Backend robots/sitemap + nginx gzip/cache](phase-01-backend-and-nginx.md) | 3, 7 (backend), 8 | done (50565bdb) |
| 2 | [Crawlable links + URL pagination](phase-02-crawlable-links-and-pagination.md) | 1, 2, related-product bug | done, review fixes applied |
| 3 | [Per-page meta + not-found handling](phase-03-page-meta-and-not-found.md) | 4, 7 (frontend) | done, in review |
| 4 | [Local verification with Playwright](phase-04-local-verification.md) | all | done (Playwright, local) |

Each phase: implement → code review → commit to `dev`.

## Deferred to deploy time (needs server change, not code)
- Item 11: 301 `www.` → apex in `/root/proxy/nginx/conf.d/*.conf`. The canonical tags and the sitemap already point to the apex domain.
- Submit the sitemap in Google Search Console after deploy.

## Known limitations / follow-ups
- Filter and sort state are not in the URL (only `?page=` and `?q=` are), so a shared or reloaded page-2 link drops filters.
- `GET /api/products/id/:id` is public and has no status filter; QuotePage depends on it. Restrict it later.
- Whole-card links expose long accessible names; use `aria-labelledby` on the card title.

## Out of scope (later batches)
Items 5, 6 (server-side meta/OG injection, per-site GA4 ID), 9 (admin code split), 10 (Cloudinary image transforms), 12–15 (JSON-LD, Vietnamese slugs, category slugs, content).

## Acceptance criteria
- `/robots.txt` and `/sitemap.xml` return text/plain and application/xml with absolute apex URLs for the requesting domain.
- Every product and category card, breadcrumb, header nav item and pagination control is an `<a href>` to a real URL.
- `/products?page=2` loads page 2 directly; a filter or sort change resets to page 1.
- Each public page sets its own `<title>`, meta description and canonical; search results, unknown routes and missing products set `noindex`.
- Inactive or deleted products and categories are not served by slug.
- nginx gzips JS/CSS/JSON (including over the HTTP/1.0 upstream hop) and sends immutable caching for `/assets/`.
- `vite build` and backend `tsc` pass; Playwright local check passes.
