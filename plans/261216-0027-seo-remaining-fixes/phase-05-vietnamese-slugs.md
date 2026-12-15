# Phase 5 — Vietnamese slugs + old-slug redirects

## Files
- create `backend/src/utils/vietnamese-slug.ts`, `backend/src/migrate-slugs.ts`
- modify models `Product.ts`, `Category.ts` (`oldSlugs: [String]`, indexed)
- modify `product-admin-handlers.ts`, `categoryController.ts` (create uses the util and makes the slug unique)
- modify `productController.ts` / `categoryController.ts` slug lookups: if no active match by slug, try `oldSlugs` → return `redirectTo` (the API stays 200 with `{ redirect: newSlug }`); the frontend navigates with replace
- `backend/package.json`: `migrate:slugs` (ts-node) + `migrate:slugs:run` (dist)

## Slug rules
lowercase → NFD, strip combining marks → `đ→d` → non `[a-z0-9]` → `-` → collapse and trim `-`. Uniqueness: append `-2`, `-3`, ….

## Migration
For each product and category: `next = unique(slugify(name))`; if it differs from the current slug, push the current slug to `oldSlugs` and set the new one. `--dry-run` prints the old→new table and writes nothing.

## Validation
Unit-style check through a ts-node script on sample names (`Đồng hồ`, `A | B`, `Quạt / Phụ kiện`); run the migration against local Mongo; old URL → 301 (phase 6) or a client redirect.
