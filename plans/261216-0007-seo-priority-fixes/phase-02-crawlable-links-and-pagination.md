# Phase 2 — Crawlable links + URL pagination

## Files
`frontend/src/components/{Header,Categories,FeaturedProducts,ProductListCard,Footer}.tsx`, `pages/{HomePage,ProductListPage,ProductDetailPage}.tsx`, `hooks/useProducts.ts`, `layouts/MainLayout.tsx`, `App.tsx`

## Steps
1. Replace `onClick` + `navigate` with `<Link>`:
   - Header logo → `/`; "Sản phẩm" → `/products`; "Yêu cầu báo giá" → `/quote`, keeping smooth-scroll to `#quote` on the home page.
   - Category card → `/products/<slug>`.
   - Featured, list and related product cards → `/product/<slug>`; the whole card is the link, the CTA becomes a styled span (no nested interactive elements).
   - Breadcrumbs → `/`, `/products`, `/products/<category-slug>`.
   - Product-detail quote CTA → `<Link to="/quote" state={{ productName, productId }}>`.
2. Fix the bug where related products navigated to `/product/<name>` (broken URL).
3. `useProducts(filters, page)`: page becomes controlled by the caller; drop the internal page state.
4. `ProductListPage`: page read from `?page=`; pagination renders `<Link>` (disabled prev/next as `<span>`, `rel=prev/next`); filter or sort change deletes `page`; scroll to top on page change.
5. Remove `useCompatNavigation` and the `onNavigate`/`onProductSelect` props that become unused; simplify the `App.tsx` wrappers.

## Validation
`vite build`; Playwright: hrefs present, ?page=2 deep link works, filter resets page, related product link opens.

## Risks
Footer still accepts `onNavigate`, but it is unused → removed. `QuotePage` reads `location.state` → keep the same keys.
