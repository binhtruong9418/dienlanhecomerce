# Code Review: SEO Phase 03, per-page meta and pagination/header follow-ups

Scope: uncommitted `frontend/` working tree (use-page-seo.ts, NotFoundPage.tsx, App.tsx `*` route, Home/ProductList/ProductDetail/Policy/Quote pages, MainLayout, index.html, Header.tsx).
Method: read the code, then probed the live dev server (localhost:3001) with headless Chrome over CDP. The probe sampled title, description, robots and canonical every 20ms during hard loads and SPA navigations. Typecheck (`tsc -p tsconfig.typecheck-tmp.json`) found no errors in the touched files.

## Verified OK (no action)
- Rules of hooks: `usePageSeo` runs before the `if (loading)` and `if (error || !product)` early returns in ProductDetailPage.tsx:43-60. ProductListPage has no early return before its hooks. QuotePage calls the hook at line 101, before the `success` branch.
- The out-of-range reset effect (ProductListPage.tsx:69-71) cannot loop. `resetPage` is guarded by `searchParams.has('page')`, and after the reset `currentPage` is 1, which is never greater than `totalPages` (that value is `|| 1`). Verified: `/products?page=99` was replaced with `/products` once.
- Unknown category while categories load: robots starts as `index`, then becomes `noindex` once loading finishes (`/products/unknown`, about 20ms). A valid category (`/products/dieu-hoa-cay`) never gets `noindex`.
- DOMParser `text/html` creates an inert document: scripts do not run and no resources load. There is no SSR, so this is safe.
- Header `isModifiedClick`: the user onClick returns without calling preventDefault, and react-router's Link then skips modified clicks, so the browser opens a new tab. Plain clicks behave as before.
- Every public route calls `usePageSeo`, so robots and canonical do not go stale between public pages. No comments were added in new code. `lang="vi"` is fine.

## Findings

### 1. MAJOR: title and description are blanked until settings load (or permanently if settings fail)
- File: frontend/src/hooks/use-page-seo.ts:59-63
- Scenario: on a hard load of `/`, `/product/*`, `/anything` or any page, `companyInfo` is still undefined. `defaultTitle` is `''`, so `document.title = ''` and the meta description is `content=""`. Probe on `/`: +549ms `t:""`, `d:""`, then +599ms the real values. This replaces the static `<title>Phụ kiện quạt hơi nước</title>` from index.html. The old MainLayout effect did `if (!companyInfo) return`, so this is a regression.
  - If `/settings` fails, the home page keeps an empty title and description for Googlebot.
  - gtag's initial page_view fires asynchronously when gtag.js loads, which can fall inside this window. GA4 then records `pageTitle=""` and Report E falls back to the slug.
  - PolicyPage used to fall back to "Chính sách - Phụ kiện quạt hơi nước". It now shows only "Chính sách" without settings.
- Fix: keep a static fallback site name (`companyInfo?.companyName || 'Phụ kiện quạt hơi nước'`), or skip writing the title when `!title && !companyInfo`. Do not write an empty description: skip the `setMetaName` call or remove the tag when the computed value is `''`.

### 2. MAJOR: noindex is emitted on transient API errors, not only on real 404s
- Files: frontend/src/pages/ProductDetailPage.tsx:41; frontend/src/pages/ProductListPage.tsx:33
- Scenario: the global QueryClient sets `retry: false` (App.tsx:29). One 5xx, timeout or network blip on `GET /products/:slug` during Googlebot's render makes `notFound` true. The page then serves `noindex` and the title "Không tìm thấy sản phẩm" for a valid product, and Google can drop it from the index.
  - The same happens on the list page: if `useCategories` errors, `categories=[]` and `loading=false`, so `unknownCategory` is true and every valid category page gets `noindex`.
- Fix: set noindex only on a confirmed 404. Expose the axios status from `useProduct`, for example by returning the raw `error` or `isNotFound = error?.response?.status === 404`. For any other error, leave robots unchanged (index), or skip the SEO update. In ProductListPage, change the check to `unknownCategory = !!categorySlug && !categoriesLoading && !categoriesError && !activeCategory`.

### 3. MINOR: canonical is not normalized for alternate product URLs, trailing slashes or case
- Files: frontend/src/hooks/use-page-seo.ts:47-51; ProductDetailPage.tsx:43-47
- Scenario: `useProduct` also resolves ObjectIds. Probe: `/product/6b2174f842563f25926644aa` gets canonical `.../product/6b2174f8...`, which duplicates `/product/quat-test-2`. Likewise `/products/dieu-hoa-cay/` and `/PRODUCTS` are self-canonical; the router matches case-insensitively and accepts trailing slashes. The sitemap only lists `/product/<slug>`.
- Fix: add an optional `canonicalPath` to `usePageSeo`. ProductDetailPage passes `/product/${product.slug}`. As the default, strip any trailing slash except on `/`.

### 4. MINOR: canonical and the list page parse `page` differently
- Files: frontend/src/hooks/use-page-seo.ts:49-50 vs frontend/src/pages/ProductListPage.tsx:25-26
- Scenario: for `/products?page=2.5` the page renders page 2 (`Math.floor`) and the title says "Trang 2", but the canonical is `/products` (`Number.isInteger` fails). Verified by probe.
- Fix: use one parser. Either pass `page` into `usePageSeo`, or use `Math.floor` in `buildCanonicalUrl` too. Alternatively, `replace` non-normalized values (`2.5`, `02`, `0`, `abc`) to the normalized URL.

### 5. MINOR: search results combine noindex with a canonical pointing elsewhere
- File: frontend/src/hooks/use-page-seo.ts:65; ProductListPage.tsx:41
- Scenario: `/products?q=quat` has `noindex` and canonical `/products`. These are conflicting signals, and Google may carry the noindex over to the canonical target.
- Fix: when `noindex` is true, remove the canonical link or make it self-referencing.

### 6. MINOR: the out-of-range reset fires on a fetch error
- File: frontend/src/pages/ProductListPage.tsx:69-71
- Scenario: a products API error leaves `totalPages` at its default of 1. On `/products?page=3`, the effect replaces the URL with `/products`, so the user loses their page and a reload does not retry page 3. This does not loop.
- Fix: change the condition to `if (!loading && !error && currentPage > totalPages) resetPage();`.

### 7. MINOR: product meta shows the site title and description while the product loads (GA4 title risk)
- File: frontend/src/pages/ProductDetailPage.tsx:43-47 (with use-page-seo.ts:61)
- Scenario: SPA navigation from the list to a product, observed by probe: about 30ms with title "Công ty TNHH Điện Lạnh ABC" before "Quat test 7 | ...". Hard loads show `""`, then the site title, then the product title. Any page_view taken in that window, whether the initial gtag config or a history-change event, records the site title. Report E (admin-stats-controller.ts:242) then shows `siteTitle.split('|')[0]` as the product name and splits the views for that path across rows. Before this change the product page never set a product title, so this is not a regression. It does limit the GA4 benefit this change is aiming for.
- Fix: do not touch the title while `loading` (add an `enabled`/`ready` flag, or pass `title: undefined` and skip the write). To make it deterministic, configure gtag with `send_page_view: false` and send `page_view` after meta resolves.

### 8. MINOR: `toMetaDescription` text extraction and cost
- File: frontend/src/hooks/use-page-seo.ts:15; callers ProductDetailPage.tsx:45, PolicyPage.tsx:13
- Scenario: `body.textContent` joins inline-separated text with no space (`a<br>b` becomes `ab`, `<td>A</td><td>B</td>` becomes `AB`). It also includes `<style>`/`<script>` text if the TinyMCE content contains them. It builds a full document on every render; ProductDetailPage re-renders on each thumbnail click.
- Fix: before reading `textContent`, remove `script, style` nodes and add a space at element boundaries (for example `html.replace(/</g, ' <')`, or join a TreeWalker's text nodes with `' '`). Wrap the call in `useMemo` keyed on the source string.

### 9. MINOR: leftover artifact
- File: frontend/tsconfig.typecheck-tmp.json (untracked)
- Scenario: a temporary typecheck config could get committed with the feature.
- Fix: delete it, or add a real `typecheck` script; keep it out of the commit.

### 10. NIT: redundant `e.button !== 0`
- File: frontend/src/components/Header.tsx:16-17
- Middle-click fires `auxclick`, not `click`, so that branch never runs. It is harmless; keep it or drop it.

## Informational
- `/anything` and `/product/<deleted>` return HTTP 200 because nginx `try_files ... /index.html` serves the shell. These are soft 404s, mitigated by `noindex`. Acceptable for a client-rendered SPA.
- Canonical origin (apex, lowercase, current protocol) matches `seo-controller.ts` `getSiteOrigin` (`trust proxy` is set), so the two domains self-canonicalize consistently with the sitemaps.

## Unresolved questions
- Is serving the same content on two domains, each self-canonical, intended, or should one domain be the cross-domain canonical?
- Should GA4 page_view move to a manual event after meta resolves (finding 7)? That touches analytics config outside this phase.
