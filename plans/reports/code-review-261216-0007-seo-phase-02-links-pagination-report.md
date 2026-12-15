# Code Review: replacing navigation with Links and moving pagination into the URL (frontend)

Scope: the 11 frontend files listed in the task (uncommitted diff on `dev`). Backend, nginx, vite and plans were not reviewed.
Line numbers come from the working tree before the coordinator's separate meta-tag edits (`usePageSeo`, `NotFoundPage`, the title effect in MainLayout). Those edits are not reviewed here, and line numbers may shift after them.
Verdict: no critical findings. One major and four minor findings. All other requested checks passed.

## Findings

### MAJOR-1: An out-of-range `?page=` gives an empty page with no way back
- Where: `frontend/src/pages/ProductListPage.tsx:24`, `:210-213`, `:232`
- Cause: `currentPage` is only clamped from below. When the page is past the last page, the API returns `products: []`. The code then shows the "Không tìm thấy sản phẩm nào" branch. Pagination only renders in the non-empty branch, so no page links appear.
- How it fails:
  1. User visits `/products?page=2`, then `?page=3`, then changes a filter. `resetPage` replaces the current history entry with `/products`. The user presses Back and lands on `/products?page=2`. The filter is still applied because it lives in memory, and the filtered result has 1 page. The user sees "no products" and has no pagination.
  2. Google indexed `/products?page=5`, and later the catalog shrank. Google now gets a soft-404 empty page with no links.
  3. `?page=1e400` gives `Infinity`, which passes the clamp and is sent to the API (`skip((Infinity-1)*12)`). The request fails, and `useProducts.error` is not rendered, so the user sees the same empty dead end.
- Fix: reject non-finite values, e.g. `Number.isFinite(n) ? Math.max(1, Math.floor(n)) : 1`. After data loads, if `!loading && currentPage > totalPages`, call `setSearchParams` with `{ replace: true }` to drop `page` (or set it to `totalPages`). Another option is to render a `<Link to={{ search: pageSearch(1) }}>` in the empty state when `currentPage > 1`.

### MINOR-2: Filters and sort are not in the URL, so a reload or a new tab loses them
- Where: `ProductListPage.tsx:70-76`, `:236`, `:246`, `:255`
- Within one tab, filters and sort survive pagination. They live in `useProducts` state, and the page component stays mounted while only the query string changes. This meets the requirement.
- How it fails: the user filters by price and goes to page 2. A reload, Ctrl+click or shared link opens `?page=2` without the filter. The user silently gets unfiltered page 2.
- Fix: none required for this phase if accepted as a known limitation. A later fix is to move `sortBy`, `sortOrder` and the price filters into search params.

### MINOR-3: Changing a filter on page 2 or later jumps the window to the top
- Where: `ProductListPage.tsx:52-54` together with `:56-68`
- Cause: `resetPage` changes `currentPage` (for example from 3 to 1), which fires the `[currentPage]` scroll effect.
- How it fails: a user on page 3 changes a filter in the desktop sidebar halfway down the page and is scrolled to the top. On page 1 the same action does not scroll. The behaviour is inconsistent and is new.
- Fix: scroll only on pagination navigation. Either use `useNavigationType()` and skip `REPLACE`, or skip the scroll when the change came from `resetPage`. Otherwise accept the behaviour and document it.

### MINOR-4: Ctrl/Cmd+click on header links is hijacked
- Where: `frontend/src/components/Header.tsx:15-18` and `:21-33`
- How it fails: on `/`, Ctrl/Cmd/Shift+click on "Yêu cầu báo giá" hits the unconditional `e.preventDefault()`. Instead of opening a new tab it smooth-scrolls. Ctrl+click on the logo from any page scrolls the current tab to the top while the new tab opens. Both handlers also close the mobile menu. Middle-click is not affected, because it fires `auxclick`.
- Fix: return early in both handlers when `e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0`.

### MINOR-5 (a11y): Card-wide links have very long accessible names
- Where: `frontend/src/components/Categories.tsx:52`, `frontend/src/components/FeaturedProducts.tsx:46`, `frontend/src/components/ProductListCard.tsx:19`, `frontend/src/pages/ProductDetailPage.tsx:337`
- How it fails: a screen reader announces the whole card as the link name: badge, name, specs, price and "Xem chi tiết". Each card is one long link.
- Fix: add an `id` to the `h3`/`h4` and put `aria-labelledby={id}` on the `Link`. Alternatively, make only the title the link and stretch it over the card with `after:absolute after:inset-0`.

## Checks that passed (verified in code)
- `to={{ search: '' }}` in RR 6.30: `resolveTo` sees no `pathname` and uses the current location pathname. The search becomes empty and the hash is dropped. The page 1 href is therefore the bare `/products` or `/products/:slug`, and the `q` param is kept through `pageSearch`. Clicking the current page does a `replace` navigation.
- A filter or sort change resets to page 1. `updateFilters` and `setSearchParams` run in the same event, so they are batched into one render and one query.
- The effect that syncs category and search into filters (`:45-50`) no longer resets the page. It does not need to: category changes are `Link`s to `/products/:slug` without `page`, and `header-search-box.tsx:48` navigates to `/products?q=…` without `page`. Either way the URL change drops `page`.
- Invalid `?page=` values `abc`, `0`, `-5` and `2.7` resolve to 1, 1, 1 and 2. Only non-finite values get through (see MAJOR-1).
- Header: smooth-scroll to `#quote` on `/` still works, because the user `onClick` calls `preventDefault` before the Link navigates internally. Every header link closes the mobile menu.
- Scroll to top: `ScrollToTop` handles pathname changes. The new `[currentPage]` effect handles page changes that only touch the query string.
- No nested interactive elements: the inner `<button>`s in the cards became `<span>`s, and no `<a>` or `<button>` is left inside the card links.
- No dead imports or props are left. `useCompatNavigation`, `onProductSelect`, `onViewDetail` and the products `setPage` have no remaining references. `onNavigate` is gone from all reviewed files; the one in `AdminPage` is unrelated. `useProducts` has a single caller.
- Related products now link to `/product/${slug}`. Backend `getRelatedProducts`/`getFeaturedProducts` return full documents, and `slug` is required in the schema.
- `key={slug}` remounts the detail page, so `selectedImage` resets. The removed `useEffect` import was already unused.
- The quote CTA passes `state={{ productName, productId }}`, which matches `QuotePage.tsx:96`.
- No new comments were added.

## Notes outside the reviewed files
- Existing bug, not a regression: in `Header.tsx:22-29`, `header.offsetHeight` is read before the mobile-menu close is applied. On mobile the scroll offset therefore includes the open menu's height. The old code behaved the same way.
- `frontend/src/components/Hero.tsx:19-33` still uses `onClick` + `navigate('/quote')`. Hero only renders on `/`, so the `navigate` branch is unreachable dead code.

## Verification gaps
- Typecheck was not run. `npx tsc` resolved to the unrelated `tsc` npm package (TypeScript is not installed locally), and a hook blocks direct `node_modules` access.

## Unresolved questions
- Is it accepted that filter and sort state are not in the URL (MINOR-2), or is that planned for a later phase?
