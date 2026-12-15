# Phase 7 — Frontend performance + category intro

## Steps
1. `App.tsx`: `React.lazy` for AdminLayout and every admin page, inside `<Suspense>`, so the public bundle no longer ships recharts, react-image-crop, TinyMCE wrappers or the admin pages. Delete the unused `pages/AdminPage.tsx`, `components/ProductGrid.tsx`, `components/ProductCard.tsx`, `components/Newsletter.tsx` and `api/companyApi.ts` (verified unused).
2. `utils/imageUtils.ts`: `optimizeImageUrl(url, width)` inserts `f_auto,q_auto,w_<width>,c_limit` after `/upload/` for `res.cloudinary.com` URLs that carry no transformation yet. Use it in product cards, the detail gallery, categories, related products and the hero.
3. `loading="lazy" decoding="async"` on below-the-fold images; `fetchPriority="high"` on the hero image.
4. ProductListPage: show the category description under the H1 when present.

## Validation
Bundle size before/after (`vite build`), the network panel in Playwright shows `f_auto` URLs, admin still loads after login.
