# Phase 6 — Server-rendered head

## Files
- create `backend/src/controllers/page-render-controller.ts` (+ route `/__render/*`)
- read `GA4_MEASUREMENT_ID` from the backend env (one value per site, set in each site's env secret)
- modify `frontend/index.html` (drop the hardcoded title, favicon and gtag; keep a plain `<title>` placeholder)
- modify `frontend/nginx.conf` (`try_files $uri @render`; `@render` → backend; error fallback to static index.html)
- modify `docker-compose.yml`? No: the `frontend` service name already resolves on the internal network.

## Route → head
| Path | title | extra | status |
|---|---|---|---|
| `/` | siteTitle or companyName | Organization + WebSite JSON-LD | 200 |
| `/products`, `/products/:cat` | category name or "Tất cả sản phẩm" | BreadcrumbList | 200, 301 for an old slug, 404 for an unknown category |
| `/product/:slug` | product name | Product (+ offers VND, availability, brand, image) + BreadcrumbList; og:type product, og:image | 200, 301 for an old slug, 404 when missing |
| `/chinh-sach`, `/quote` | static | — | 200 |
| `/admin*` | "Quản trị" | noindex | 200 |
| other | "Không tìm thấy trang" | noindex | 404 |

Common tags: description, canonical (apex), robots, og:title/description/url/site_name/locale vi_VN/image, twitter:card, favicon, gtag when `GA4_MEASUREMENT_ID` matches `^G-[A-Z0-9]+$`. Every value is HTML-escaped; JSON-LD has `<` escaped.

Client `usePageSeo` keeps updating title, description, canonical and robots on SPA navigation (same selectors → no duplicates).

## Validation
nginx container + local backend: curl each route → status, `<title>`, og tags, JSON-LD parse; backend stopped → fallback 200 shell.
