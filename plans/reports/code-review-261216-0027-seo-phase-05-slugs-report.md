# Code Review: SEO phase 05, Vietnamese slugs and old-slug fallback

## Scope
- backend: utils/vietnamese-slug.ts (new), migrate-slugs.ts (new), package.json, models/Product.ts, models/Category.ts, controllers/categoryController.ts, product-admin-handlers.ts, productController.ts
- frontend: pages/ProductDetailPage.tsx, pages/ProductListPage.tsx, types/category.ts
- Out of scope: backend/.env, frontend/tsconfig.typecheck-tmp.json, plans/

## Verdict
No critical or major defects. The migration is safe to run on production data. Several minor items are listed below, mostly about operations order and SEO side effects.

## Verified
- Regex at migrate-slugs.ts:32 is built from `toVietnameseSlug(name)`. That output only contains `[a-z0-9-]`, so there is no regex injection and no catastrophic backtracking. An empty base gives `^-\d+$`, which is harmless.
- Collisions: `buildUniqueSlug` checks both `slug` and `oldSlugs` on every document, deleted and inactive ones included, and excludes only the document itself. Documents are processed oldest first. In a real run, the vacated old slug is already in the database as `oldSlugs`. In a dry run, it is still in the database as `slug`. Either way, no later document can claim it. The dry run and the real run therefore produce the same mapping.
- Idempotency: documents whose slug equals the base, or base-N, are skipped. If the run fails partway, a rerun continues where it stopped.
- Old-library behaviour was checked against the installed slugify package: "Đồng hồ Casio | G-Shock" gives `djong-ho-casio-or-g-shock`, "Điều hòa 1.5HP & Inverter" gives `djieu-hoa-15hp-and-inverter`, "Tủ lạnh 100% mới" gives `tu-lanh-100percent-moi`. The new function gives `dong-ho-casio-g-shock`, `dieu-hoa-1-5hp-inverter` and `tu-lanh-100-moi`.
- The frontend `admin/utils.ts generateSlug` uses the same algorithm as the backend, so the slug preview in the admin form matches what the server stores.
- Redirect loops: a Navigate target is always the current `slug`, and that slug matches on the next render. ProductDetailPage is keyed by slug, so it remounts. No hooks run after the early return. The ProductListPage effect only fires while `canonicalCategorySlug` is non-null. Product slugs are always ASCII. Custom category slugs are only ever redirect targets if they were migrated, and then they are ASCII too.
- The legacy `AdminPage.tsx`, which has an editable slug field, is not routed, so dropping the slug on update has no effect on the admin UI. CategoryFormPage already makes the slug read-only on edit.
- `req.params.slug` is always a string, so there is no operator injection in the new `$or` lookups. The category filter values pass through `toString()`.

## Findings

### Minor
1. Migration aborts on the first write error (migrate-slugs.ts:50). There is no try/catch per document. A unique-index error caused by an admin creating a product at the same moment stops all remaining documents. A rerun recovers, so no data is lost. Fix: wrap each `updateOne` in try/catch, log the failure, count it, and set `process.exitCode = 1` at the end. Alternatively, run the migration while admin writes are quiet.
2. `oldSlugs` is overwritten with `$set` from a lean snapshot (migrate-slugs.ts:49-50). If `oldSlugs` changes between the read and the write, that change is lost. This is very unlikely, since nothing else writes `oldSlugs`. Fix: `{ $set: { slug: next }, $addToSet: { oldSlugs: doc.slug } }`.
3. Deploy order matters, and there is no rollback path. If the migration runs before the backend that checks `oldSlugs` is live, old URLs return 404 until the deploy. If the code is reverted after the migration, all old slugs return 404, and nothing swaps `slug` back from `oldSlugs`. Fix: document the order as deploy backend and frontend, then `migrate:slugs:run -- --dry-run`, then run it for real. Run it once per site database, since there are two production DBs. Keep the dry-run output as the rollback map.
4. Views are counted twice when an old product slug is visited (productController.ts:123 and ProductDetailPage.tsx:55). The old-slug fetch increments views. The redirect then remounts the page with a new query key, which fetches and increments again. Fix: seed the cache before redirecting, for example in `useProduct` with `queryClient.setQueryData(['product', data.slug], data)` when `data.slug !== idOrSlug`. Or accept the inflation for the short time after migration.
5. Every product view changes `updatedAt`, which is the sitemap lastmod (productController.ts:123, seo-controller.ts:44). Mongoose applies timestamps to `updateOne`. This also happened before with `save()`, but it is a one-line fix now and it matters for SEO, because a lastmod that changes on every view teaches Google to ignore it. Fix: `Product.updateOne({ _id: product._id }, { $inc: { views: 1 } }, { timestamps: false })`.
6. The slug check in `buildUniqueSlug` is check-then-insert (vietnamese-slug.ts:22-30). Two concurrent admin creates with the same name can both pick the same candidate. One fails with E11000 and gets a generic 500 "Lỗi server". The unique index on `slug` prevents corruption, but nothing enforces uniqueness for `oldSlugs`. The risk is low because only admins create. Fix, optional: retry once on E11000 code 11000 in create handlers.

### Nit
7. The `$or` lookups at productController.ts:116 and categoryController.ts:49 with `findOne` do not prefer an exact `slug` match over an `oldSlugs` match. The current code paths cannot produce a slug that is also another document's old slug, but a manual DB edit could make the result nondeterministic. Fix, optional: look up `slug` first, then fall back to `oldSlugs`.
8. `Model<any>` in vietnamese-slug.ts:13 widens types. A narrow interface such as `Model<{ slug: string; oldSlugs: string[] }>`, or a generic, would do.
9. The suffix loop runs one `exists` query per candidate. That is fine at admin scale.
10. The behaviour change in createCategory is not shown to the admin. An explicit slug that already exists, or that matches an old slug, is now silently given a `-2` suffix instead of being rejected. Consider returning the final slug in the UI, which already happens through the response.

## Edge cases found while scouting
- `/product/<objectId>` goes through the public `getProductById`, which does not filter by status. It now redirects to the slug URL, and the slug endpoint returns 404 for inactive products. That is a reasonable behaviour change, not a loop.
- The old-category URL fires the product list query twice, first with the old slug and then with the new one, because the backend accepts both. This is harmless.
- Old URLs are redirected client-side only. Crawlers get a 200 with the SPA shell, a JS redirect and a canonical tag. That is acceptable, but a server-side 301 would be stronger. This is out of scope for this change.

## Plan follow-ups
- Run the migration on each production DB after deploy: dry run first, then save the output.
- Optional fixes: 1, 2, 5.

## Unresolved questions
- Will the migration run inside the backend container with `migrate:slugs:run`? That requires `dist/migrate-slugs.js`, which is built because tsconfig includes all of `src`, and `slugify` as a runtime dependency, which it is.
