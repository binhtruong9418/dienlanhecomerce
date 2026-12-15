# Code Review: SEO phase 01 (backend + nginx)

Scope: backend/src/controllers/seo-controller.ts, backend/src/routes/seo-routes.ts, backend/src/app.ts, backend/src/controllers/productController.ts, backend/src/controllers/categoryController.ts, frontend/nginx.conf, frontend/vite.config.ts (uncommitted, branch `dev`).

## Verification performed
- `npx tsc --noEmit` (backend): clean.
- `nginx -t` with the new conf in `nginx:alpine` (1.31.11): syntax OK.
- Probed the running conf with HTTP/1.0 + `Accept-Encoding: gzip`: `/assets/*.js` returns `Content-Encoding: gzip`, `Vary: Accept-Encoding`, `Cache-Control: public, max-age=31536000, immutable`. `/` and SPA fallback (`/product/abc`) return `Cache-Control: no-cache` (header survives the `try_files` internal redirect to `/index.html`). Missing `/assets/nope.js` returns 404 (no HTML fallback).
- nginx:alpine `mime.types` maps `.js` to `application/javascript`, which is in `gzip_types`.
- Regex location `~ ^/(robots\.txt|sitemap\.xml)$` beats prefix `/` (no `^~`); `proxy_pass` has no URI part, valid in a regex location.
- No server-level `add_header`, so no inheritance loss in the per-location `add_header`.
- `app.use(seoRoutes)` sits after the `/api/*` routers and before the error and 404 handlers: correct ordering.
- `req.protocol` with `trust proxy 1` reads `X-Forwarded-Proto` set by the container nginx (forwarded from outer nginx): yields `https` in production. Container nginx sends `Host $host` (lowercased, port stripped).
- `useCategory` / `getCategoryBySlug` has no caller in frontend/src; admin category and product edit screens do not use slug lookups. The status filter does not break admin.
- No comments added in the new or changed code.

## Findings

No critical or major issues found.

### 1. minor: Host allowlist is a syntax check only (host header injection into a publicly cacheable response)
- seo-controller.ts:5-10, :32, :56
- Scenario: `HOST_PATTERN` accepts any syntactically valid host. A request with `Host: evil.example` that reaches this server block returns a robots.txt/sitemap pointing at `https://evil.example/...` with `Cache-Control: public, max-age=3600` and no `Vary: Host`. That only matters if a shared cache (an outer nginx `proxy_cache` keyed on `$proxy_host$request_uri`, or a CDN not keyed on Host) is in front. Crawlers send the real Host, so the impact is limited to cache poisoning.
- Fix: check against the two known apex domains, e.g. an env `SITE_HOSTS=phukienquathoinuoc.com,<other>`. Fall back to a configured canonical origin, or return 400, when the stripped host is not listed. At minimum add `res.vary('Host')`.

### 2. minor: `/api/products/id/:id` is public and has no status filter, so inactive or deleted products stay reachable
- product-admin-handlers.ts:9-22 (outside the diff, but it weakens the goal of productController.ts:115). Route productRoutes.ts `router.get('/id/:id', getProductById)` has no `protect`.
- Scenario: frontend `useProduct` (hooks/useProducts.ts:44) calls the id route whenever the param is a 24-hex string. `/product/<objectId>` therefore still renders an inactive or deleted product, and the API returns it to anonymous callers.
- Fix (follow-up): protect `/id/:id` with `protect, authorize('admin')` (ProductFormPage is its admin consumer). Alternatively, add `status: 'active'` for unauthenticated callers. Confirm that QuotePage/ProductDetailPage do not rely on public id lookups first.

### 3. minor: sitemap `<loc>` path segments are not percent-encoded
- seo-controller.ts:50-51
- Scenario: `createCategory`/`updateCategory` accept an admin-supplied `slug` as-is. The model only lowercases and trims, so a slug with spaces or Vietnamese diacritics produces a `<loc>` that is not a valid RFC 3986 URL, and Google rejects that entry. `escapeXml` handles XML safety, not URL validity.
- Fix: `${origin}/products/${encodeURIComponent(category.slug)}` and the same for products.

### 4. minor: unthrottled full-collection scan on every sitemap hit
- seo-controller.ts:41-44, app.ts:64 (limiter only covers `/api`)
- Scenario: each `/sitemap.xml` request loads every active product and category. `sort({ updatedAt: -1 })` has no supporting index, so the sort runs in memory. Nothing caches the result server-side and no rate limit applies. This is cheap at the current catalog size, but anyone can trigger it repeatedly. There is also no 50,000-URL cap, the protocol limit for a single sitemap file.
- Fix: drop the product sort or use `{ status: 1 }`-prefixed natural order. Apply `limiter` (or a small dedicated one) to the SEO router. Optionally memoize the generated XML per origin for a few minutes.

### 5. minor: Vite proxy regex does not match a query string (dev/preview only)
- vite.config.ts:73, :97
- Scenario: Vite tests the key regex against `req.url`, which includes the query string. `/sitemap.xml?x=1` falls through to the SPA and returns index.html. Production nginx (`location` matches the path only) is unaffected.
- Fix: `'^/(robots\\.txt|sitemap\\.xml)(\\?.*)?$'`.

## Unresolved questions
- Does the outer nginx (or any CDN) use `proxy_cache` for these paths? If so, finding 1 becomes major.
- Should products whose category is inactive be excluded from the sitemap? Currently they are listed and their detail pages still resolve.

Status: DONE_WITH_CONCERNS
