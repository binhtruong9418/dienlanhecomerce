# SEO remaining fixes (batch 2)

Status: in progress · Branch: `dev` · Created: 2026-12-16 · Follows: [batch 1](../261216-0007-seo-priority-fixes/plan.md)

## Phases
| # | Phase | Audit items | Status |
|---|---|---|---|
| 5 | [Vietnamese slugs + old-slug redirects + migration](phase-05-vietnamese-slugs.md) | 13, 14 | done |
| 6 | [Server-rendered head (meta, OG, JSON-LD, per-site GA4, real 404/301)](phase-06-server-rendered-head.md) | 5, 6, 12 | done |
| 7 | [Frontend performance + category intro](phase-07-frontend-performance.md) | 9, 10, 15 | todo |
| 8 | Local verification (Playwright + nginx container) | all | todo |

Each phase: implement → code review → commit to `dev` → push `dev`.

## Key decisions
- **Head injection in the backend** (not prerender, not SSR): nginx sends page routes to `backend /__render<uri>`. The backend fetches the built `index.html` from the frontend container (`FRONTEND_INTERNAL_URL`, default `http://frontend`, cached 60s; a deploy restarts the backend so the cache never outlives the asset hashes), injects the tags and returns it. Unknown pages get a real 404, old slugs a 301. If the backend fails, nginx falls back to the static `index.html`.
- **GA4 measurement ID** comes from the backend env `GA4_MEASUREMENT_ID`, set per site in the PHUKIEN_ENV / BINHMINH_ENV secrets; the hardcoded tag is removed from `index.html`.
- **Slugs**: a Vietnamese-aware slug util (`đ→d`, diacritics stripped, `|`/`/` not turned into "or"). The migration only rewrites slugs the old `slugify` generated from the current name (custom slugs need `--all`) and keeps the previous ones in `oldSlugs` → 301. Admin edits never change a slug. It is run on production only at deploy time, with user approval, `--dry-run` first.

## Deploy checklist (when merging to main)
1. After the new backend is live: `npm run migrate:slugs:run -- --dry-run`, save the output (rollback map), then run it for real, in each backend container (user approval).
2. Add `GA4_MEASUREMENT_ID=G-...` to each site's env secret (unset = no tracking).
3. Proxy 301 `www.` → apex (batch-1 deferred item).
4. Submit the sitemap in Search Console.
