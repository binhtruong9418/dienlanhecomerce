# Phase 3 — Per-page meta + not-found handling

## Files
- create `frontend/src/hooks/use-page-seo.ts`, `frontend/src/pages/NotFoundPage.tsx`
- modify `layouts/MainLayout.tsx` (keep only the favicon effect), `App.tsx` (`path="*"` route), `pages/{HomePage,ProductListPage,ProductDetailPage,PolicyPage,QuotePage}.tsx`, `index.html` (`lang="vi"`)

## Hook contract
`usePageSeo({ title?, description?, noindex? })`
- title: `"<title> | <companyName>"`, or `siteTitle || companyName` when no title is given. The `|` separator matches the GA4 top-product parser.
- description: the given value, else `siteDescription`; whitespace collapsed; cut at 160 chars.
- canonical: apex origin + pathname, plus `?page=N` only when N > 1.
- robots: `noindex, follow` when `noindex`, else `index, follow`.
- Elements are created if missing and updated in place.

## Page rules
| Page | title | noindex when |
|---|---|---|
| Home | site default | — |
| Product list | category name / "Tất cả sản phẩm" (+ " - Trang N") | `?q=` search, or the category slug is unknown once categories have loaded |
| Product detail | product name, description from stripped HTML | not found / error |
| Policy | "Chính sách" | — |
| Quote | "Yêu cầu báo giá" | — |
| `*` | "Không tìm thấy trang" | always |

The hook is called before any early return (rules of hooks).

## Validation
Playwright: read `document.title`, meta description, canonical and robots on each route.

## Risks
A real HTTP 404 status needs server-side routing (item 5). For now, noindex is the accepted SPA fallback.
