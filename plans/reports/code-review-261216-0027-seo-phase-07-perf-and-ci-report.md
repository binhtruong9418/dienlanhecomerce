# Code Review: frontend perf + CI env/secrets (uncommitted, branch dev)

## Scope
- Files: `.github/workflows/cicd.yml`, `backend/.dockerignore`, `frontend/src/{App.tsx, layouts/AdminLayout.tsx, utils/imageUtils.ts, components/{Categories,FeaturedProducts,Footer,Header,Hero,ProductListCard,QuoteSection,header-search-box}.tsx, pages/{ProductDetailPage,ProductListPage,QuotePage}.tsx}`; deleted `pages/AdminPage.tsx`, `components/{ProductGrid,ProductCard,Newsletter}.tsx`, `api/companyApi.ts`
- LOC: +142 / -2310 (almost all deletions)
- Focus: regressions, Suspense placement, image URL transformation, CI failure modes, secret handling

## Verified (no action)
- Deleted files: no references in `frontend/src`, `frontend/scripts`, `frontend/index.html`, `backend/src`.
- `tsc --noEmit` (tmp config) reports no errors in any touched file.
- Suspense placement is correct. The outer boundary covers `AdminLayout`, which also renders the login form when there is no session, so login only needs the layout chunk. The inner boundary around `<Outlet/>` keeps the sidebar and header visible while a page chunk loads.
- `optimizeImageUrl` checked with node: versioned upload URL gets transformed. URLs left unchanged: `w_300/` already transformed, `my_folder/` (safe false positive), http, `/video/`, `/uploads/`, `undefined`, `''`. The upload middleware returns unsigned `secure_url` with a `v123/` version, so production URLs follow the transformed path.
- No CLS added: every optimized image is in a fixed-aspect or fixed-size box (`aspect-[4/3]`, `aspect-square`, `h-64`, `w-6 h-6`, `w-12 h-12`, `w-16 h-16`, `absolute inset-0`).
- Logo fallback is unchanged: `optimizeImageUrl(undefined)` returns `undefined`, and `getSafeImageUrl` then returns the hardcoded logo.
- `GA4_MEASUREMENT_ID` is checked against `/^G-[A-Z0-9]+$/` before it goes into the HTML (`page-render-controller.ts:11,355`), so a bad variable value cannot inject anything.
- set -e: the default `run` shell is `bash -e {0}` (no pipefail). In `X=$(printf | jq -c .)`, the exit status is jq's because jq is last in the pipeline, so invalid JSON aborts the step. There is no `set -x`, and jq parse errors print only a position, not content.
- `.dockerignore` and `.gitignore` both exclude `.env.production` and `google-service-account.json`.

## Findings

### Major
1. **`frontend/src/components/ProductListCard.tsx:25-28`: every list card uses `loading="lazy"`, including the first row above the fold.** On `/products` and category pages (the main SEO landing pages), the LCP element is usually one of the first card images. Lazy loading delays it until after layout, and Lighthouse reports "LCP image was lazily loaded". Before this change these images loaded eagerly, so this is a perf regression on the pages the work is meant to improve.
   Fix: add a `priority?: boolean` prop. In `ProductListPage.tsx:252`, pass `priority={index < 4}`. In the card, use `loading={priority ? 'eager' : 'lazy'}` and `{...(priority ? { fetchpriority: 'high' } : {})}` on the first image only.

2. **`.github/workflows/cicd.yml:15,24,34,50,59,69`: the runner user (`runner`) writes to and works in `/root/<site>`.** This only works if all of these hold:
   - (a) `/root` can be traversed by runner (`o+x` or an ACL). It is normally `0700`.
   - (b) The chown is **recursive**. The existing `.env.production` and `.env` are root-owned, and `>` into a root-owned 600 file fails even if the directory is owned by runner.
   - (c) `.git` is owned by runner, otherwise git reports "dubious ownership" on `git pull`.
   - (d) runner is in the `docker` group.

   If any of these is missing, the first step fails. It fails closed, but nothing deploys. Note that docker group membership is root-equivalent anyway.
   Fix: run these checks before merging to main:
   `sudo -u runner sh -c 'test -w /root/dienlanhecomerce/backend/.env.production && git -C /root/dienlanhecomerce status && docker ps'`
   Run the same for `/root/binhminhsmartwatch`. A cleaner option is to move the clones out of `/root` (for example `/srv/<site>`) and update the doc paths.

### Minor
3. **`cicd.yml:19-23` and `54-58`: empty inputs pass silently.**
   - Empty or missing `GA4_SERVICE_ACCOUNT_JSON` secret: `jq -c .` on empty input prints nothing and exits 0. The file gets `GA4_SERVICE_ACCOUNT_JSON=''`, and the admin GA4 card shows "unavailable" with no CI signal.
   - Empty `vars.*_GA4_MEASUREMENT_ID`: this is documented as an opt-out. But if `PHUKIEN_ENV`/`BINHMINH_ENV` still has a `GA4_MEASUREMENT_ID=` line, the appended empty line overrides it (last value wins), and the GA tag disappears silently.
   - Empty `BACKEND_ENV` (renamed or deleted secret): this already happened before the change. A broken backend still deploys.

   Fix:
   ```bash
   : "${BACKEND_ENV:?PHUKIEN_ENV secret is empty}"
   : "${GA4_JSON:?GA4_SERVICE_ACCOUNT_JSON secret is empty}"
   ...
   [ -n "$GA4_MEASUREMENT_ID" ] && printf 'GA4_MEASUREMENT_ID=%s\n' "$GA4_MEASUREMENT_ID"
   ```
   If you use the `[ -n ] && printf` form inside the `{ }` group, add `|| true` or use an `if`, because a false `[ -n ]` would otherwise end the step under `-e`.

4. **`cicd.yml:24-25` and `59-60`: the file is created with the default umask and `chmod 600` runs afterwards.** On the first run there is a short window where the file is world-readable (644). Fix: put `umask 077` as the first line of the block and keep the chmod.

5. **Build cache can still hold the old secret file.** Before this change, `COPY . .` copied `google-service-account.json` and `.env.production` into image layers. `docker image prune -af` removes old images, but BuildKit cache entries from earlier builds can remain. Fix: run `docker builder prune -af` once on the server after the first deploy. Optionally add it to the "Clean old Docker images" step.

6. **`frontend/src/components/Hero.tsx:16,41-43`: the Unsplash fallback renders with `fetchpriority=high` while settings load, then the real banner replaces it.** The page downloads two LCP-sized images, and the wasted one gets top priority. The swap itself was there before; this change makes it worse. Fix: when `isLoading` from `useSettings` is true, render the overlay without `<img>` (or with a solid background), and use `HERO_FALLBACK_IMAGE` only after settings have loaded.

7. **`frontend/src/App.tsx:16-24`: a failed lazy chunk load has no error boundary.**
   - Scenario: after a deploy, an admin tab that is still open with the old `index.html` navigates to an admin page it has not loaded yet.
   - The old hashed chunk returns 404, because `nginx.conf:38-41` has `try_files $uri =404` and the new image only contains new assets.
   - `import()` rejects, and with `BrowserRouter` (not a data router, so no `errorElement`) the whole React tree unmounts and the screen goes blank.

   This affects admins only and fixes itself on reload. Fix: wrap the admin outer `Suspense` in a small error boundary that shows a "Tải lại" button. Or wrap each import so it calls `location.reload()` once on failure (use a sessionStorage flag to prevent loops).

### Nit
8. **`frontend/src/utils/imageUtils.ts`: whole-file CRLF to LF change.** HEAD had CRLF endings, so the diff shows 77 changed lines for about 9 real ones, and blame history is lost for the unchanged lines. This is acceptable as a one-time cleanup. Consider adding `.gitattributes` with `* text=auto eol=lf`.

9. **`imageUtils.ts:30-31`: signed Cloudinary URLs (`/upload/s--sig--/...`) would break.** A transform inserted before the signature invalidates it. The current upload path does not produce signed URLs. If one is ever pasted into settings, the image falls back to the placeholder through `onError`. Optional fix: return early when the URL contains `/s--`.

10. **`Hero.tsx:41`: one fixed `w_1920` image for all screens.** Mobile devices download a 1920px banner. A later step could add `srcSet` for 768, 1280 and 1920 with `sizes="100vw"`. The same idea applies to the 600px card images on mobile.

11. **`ProductListPage.tsx:157-159`: line breaks in the category description collapse to spaces.** Add `whitespace-pre-line` if admins enter multi-line descriptions.

12. **`cicd.yml:23`: the single-quoted env value would break on a `'` inside the JSON.** Google service-account JSON never contains `'`, so this is acceptable. Base64 would be the fully robust option if the content ever changes.

## Edge cases from scouting
- First load of an admin page fetches the layout chunk, then the page chunk (a small waterfall). This is acceptable for admin.
- `QuoteSection` banner is lazy and not Cloudinary-optimized, which is fine because it is below the fold. The detail-page thumbnails directly under the main image are lazy but in the viewport. Browsers still load them promptly, so this is harmless.
- The same `GA4_SERVICE_ACCOUNT_JSON` secret is used for both sites. That only works if the service account has Viewer access on both GA4 properties.

## Recommended actions
1. Make the first row of list cards load eagerly (finding 1).
2. Verify runner access to `/root/...` on the server before merging to main (finding 2).
3. Add `umask 077` and checks for empty secrets in both "Write backend env" steps (findings 3 and 4).
4. Run `docker builder prune -af` once after the first deploy (finding 5).
5. Optionally: hero loading guard (finding 6) and an error boundary for lazy chunks (finding 7).

## Metrics
- Type errors in touched files: 0
- Lint: not run (no lint script for these files)
- Tests: none for these paths; the build and manual checks were done by the implementer

## Unresolved questions
- Is `/root` traversable by `runner`, and was the chown recursive (including `.git` and the existing `.env*`)?
- Do the current `PHUKIEN_ENV`/`BINHMINH_ENV` secrets still contain `GA4_MEASUREMENT_ID` or `GA4_SERVICE_ACCOUNT_PATH` lines? `gh variable list` and `gh secret list` returned 403 from this machine, so the variables could not be checked.
