# Code Review: Tailwind build pipeline, base-layer cascade, /favicon.ico

## Scope
- Files: backend/src/controllers/{page-render-controller,seo-controller}.ts, backend/src/routes/seo-routes.ts, frontend/{dockerfile,nginx.conf,package.json,vite.config.ts}, frontend/src/{main.tsx,styles/globals.css,pages/QuotePage.tsx}, staged deletion frontend/src/index.css
- LOC: ~70 changed (lockfile excluded)
- Verification run: backend `tsc --noEmit` clean; frontend `vite build` into scratch dir OK (CSS 92 KB, 15 KB gzip); selector diff old snapshot (v4.1.3) vs new build: +470 / -33 selectors. All 33 removed tokens grep to 0 uses in src (no regression from removals).

## Overall Assessment
Change is sound. `src/index.css` has no remaining references (git grep clean), safe to delete. Lockfile carries oxide + lightningcss musl binaries, so node:22-alpine is fine. No open redirect in /favicon.ico. Main risks: (1) moving h1-h4/p into `@layer base` changes typography site-wide, not just the cases the designer intended; (2) hover-only reveals that used to be always visible are now invisible on touch devices.

## Critical Issues
None.

## High Priority
None.

## Medium Priority

### M1. Hover-only controls now invisible on touch but still clickable (admin)
- frontend/src/pages/admin/ProductFormPage.tsx:329: the remove-image button uses `opacity-0 group-hover:opacity-100`. `opacity-0` had no CSS before, so the button was always visible. In Tailwind v4, `hover`/`group-hover` only apply under `@media (hover: hover)`. On phones and tablets the button stays invisible, but opacity does not block pointer events, so tapping the top-right corner of a thumbnail removes the image without the user seeing a button.
- frontend/src/components/admin/settings-appearance-tab.tsx:80: the banner overlay has the same problem. The `sm:hidden` mobile fallback (line 92) only covers widths under 640px, so on tablets (640px and up, touch) the overlay is invisible but its "Thay ảnh"/"Xóa" buttons cover the whole image and are still clickable.
- Fix: show on coarse pointers, e.g. `opacity-100 pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100`, or `[@media(hover:hover)]:opacity-0 group-hover:opacity-100`. For the banner, change the fallback to `[@media(hover:hover)]:hidden` instead of `sm:hidden`.

### M2. Site-wide heading/paragraph cascade change is wider than the QuotePage case
- frontend/src/styles/globals.css:36-79. In the old snapshot these rules were unlayered, so they beat every utility: every h1 rendered at 2.5rem, h2 at 2rem, h3 at 1.5rem, h4 at 1.25rem, and all had fixed weights and colors. `p` line-height was always 1.6. Now utilities win for 34 of 63 headings that have size, weight or color classes, and for every `p` with `text-*`/`leading-*`.
- Most visible case: frontend/src/components/Hero.tsx:63 goes from 40px to `lg:text-7xl` (72px) and `sm:text-5xl` (48px) for an admin-controlled title of unbounded length. Every shadcn DialogTitle/CardTitle-style heading also shrinks (e.g. `text-lg` instead of 2rem).
- This matches the designer's intent, but only quote, products and home were screenshotted. Before shipping, visually check product detail, policy, 404, the admin dialogs/settings tabs, and the hero with a long `bannerText` on mobile.

## Low Priority

### L1. Dynamic arbitrary classes are never generated
- frontend/src/pages/PolicyPage.tsx:265, 269, 273: `` w-[${w}%] ``. Tailwind cannot detect these, so the skeleton bars ignore their widths and render full width. Fix: `style={{ width: `${w}%` }}`.

### L2. `line-clamp-1` defeated by `sm:block`
- frontend/src/components/Header.tsx:57: `hidden sm:block line-clamp-1`. At sm and up, `display:block` (which comes later in a media query) overrides `display:-webkit-box`, so the clamp never applies and long taglines wrap. Fix: `hidden sm:block truncate`. On mobile `hidden` is emitted after `line-clamp-1`, so mobile is correct.

### L3. Tailwind version is unpinned (Docker/CI drift)
- frontend/package.json:60 `"tailwindcss": "*"`, plus `@tailwindcss/vite ^4.2.1` (whose @tailwindcss/node pins its own compiler), and the Dockerfile runs `npm install`. The lockfile holds 4.2.1 today. If the lockfile is ever regenerated, `*` lets a future major in, and `@import "tailwindcss"` would then load a stylesheet from a different major than the compiler. Fix: `"tailwindcss": "^4.2.1"`, and consider `npm ci` in frontend/dockerfile:10.

### L4. /favicon.ico edge behavior (backend/src/controllers/seo-controller.ts:69-79)
- Not an open redirect: the target comes only from the admin-protected CompanyInfo document, the http(s) regex rejects `//host`, `javascript:` and `data:`, and Express `redirect` escapes CR/LF through encodeurl.
- The catch block returns 404 on DB errors. A transient outage then looks like "no favicon" to Google's favicon fetcher. Return 503 with `Cache-Control: no-store` instead.
- `public, max-age=86400` on the 302 means a favicon change can take up to a day to reach returning visitors. That is acceptable; just be aware of it.
- Inconsistency: page-render (page-render-controller.ts:333) accepts relative `/uploads/...` through `toAbsoluteUrl`, but /favicon.ico rejects relative URLs and falls through to the logo or a 404. Uploads go to Cloudinary (`secure_url`), so this is not reachable today. Reusing the same resolver would keep the two consistent.
- Each request does one `findOne` on a single-document collection with no rate limit (the limiter only covers /api). The cost is negligible.

### L5. Hero badge pill clips long company names
- frontend/src/components/Hero.tsx:57: the newly active `whitespace-nowrap` sits inside `overflow-hidden` (line 37). Names longer than about 35 characters get cut off at 320px width. Use `max-w-full truncate` or drop nowrap.

### L6. Dead rule
- globals.css `.footer-title.text-white` is redundant now that the `text-white` utility wins over base. It can be removed.

## Edge Cases Found by Scout
- Source detection: frontend/.gitignore ignores node_modules, dist, build and public/tinymce. .dockerignore excludes node_modules and dist, and the Docker context has no .git. The identical CSS hash between Docker and local confirms no stray scanning. The untracked tsconfig.typecheck-tmp.json is scanned but harmless; do not commit it.
- z-index: no new conflicts in app code. Newly active z-10/z-20 are only in unused ui/* kits and the FilterSidebar drawer header (inside a z-50 drawer).
- Display toggles: `hidden` is emitted after `line-clamp-*`, so the mobile hide works. No `hidden`+`flex` same-breakpoint conflicts found. No dynamic `bg-${}` style classes besides L1.
- nginx: the favicon regex location comes before the generic `\.[a-z0-9]{1,8}$` static location, so it takes precedence. The host proxy forwards all paths.
- Client MainLayout only overrides `<link rel=icon>` when faviconUrl is set, so the server's logo fallback is not clobbered.
- PolicyPage/ProductDetail rich HTML: `prose` is a no-op (no typography plugin) before and after; nested h/p still get the base-layer rules.

## Recommended Actions
1. M1: make the hover reveals in ProductFormPage.tsx:329 and settings-appearance-tab.tsx:80/92 touch-safe.
2. M2: do a quick visual pass on product detail, policy, 404, admin settings/dialogs, and the hero with a long title on mobile.
3. L3: pin tailwindcss to ^4.2.1.
4. L1/L2/L4: small follow-ups, optional for this commit.
5. Delete src/index.css as planned.

## Metrics
- Backend typecheck: clean. Frontend: vite build OK (no typescript in frontend devDeps, so tsc was not run).
- Tests: none cover seo-controller.
- Lint: not run (no lint script).

## Unresolved Questions
- Is the 72px desktop hero title (Hero.tsx:63) intended, now that the designer's `lg:text-7xl` actually applies?

Status: DONE_WITH_CONCERNS
Summary: Safe to land after fixing the touch-invisible admin controls (M1) and visually checking the site-wide heading size change (M2). index.css has no remaining dependents; favicon route has no open redirect; Docker/node22 build is sound, with a minor version-pin recommendation.
