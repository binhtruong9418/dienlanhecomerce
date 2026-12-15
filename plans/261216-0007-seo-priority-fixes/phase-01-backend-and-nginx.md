# Phase 1 — Backend robots/sitemap + nginx gzip/cache

## Files
- create `backend/src/controllers/seo-controller.ts`, `backend/src/routes/seo-routes.ts`
- modify `backend/src/app.ts` (mount before the 404 handler, outside `/api` rate limit)
- modify `backend/src/controllers/productController.ts` (`getProductBySlug`: `status: 'active'`)
- modify `backend/src/controllers/categoryController.ts` (`getCategoryBySlug`: `status: 'active'`)
- modify `frontend/nginx.conf`, `frontend/vite.config.ts`

## Steps
1. Origin helper: `req.get('host')`, validated against `^[a-z0-9.-]+(:\d+)?$`, leading `www.` stripped, scheme from `req.protocol` (trust proxy is already 1). Reject invalid host with 400.
2. `GET /robots.txt`: `User-agent: *`, `Disallow: /admin`, `Sitemap: <origin>/sitemap.xml`. Do NOT disallow `/api`: Googlebot needs it to render the SPA.
3. `GET /sitemap.xml`: `/`, `/products`, `/chinh-sach`, active categories `/products/<slug>`, active products `/product/<slug>` with `lastmod`. XML-escape. Cache 1h.
4. nginx: `location = /robots.txt` and `location = /sitemap.xml` proxy to the backend; `gzip on` with `gzip_http_version 1.0` and `gzip_proxied any` (the outer proxy talks HTTP/1.0 upstream); `/assets/` → `Cache-Control: public, max-age=31536000, immutable`; `index.html` → `no-cache`.
5. Vite dev and preview proxy: add `/robots.txt` and `/sitemap.xml` with `changeOrigin: false` so the Host header is preserved.

## Validation
`npx tsc --noEmit` (backend); curl local robots/sitemap; `nginx -t` in a container using the conf; gzip check through nginx.

## Risks
Host header is attacker-controlled → validated and only reflected to the requester. Admin edit uses `/products/id/:id`, so filtering by slug does not affect the admin.
