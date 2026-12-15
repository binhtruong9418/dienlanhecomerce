# Phase 4 — Local verification

## Setup
- Local MongoDB in a throwaway container (`dienlanh-mongo-local`, port 27017); seed with `npm run seed`.
- `backend/.env` (gitignored) pointing to the local DB; `npm run dev` on :5000.
- Frontend `npm run dev` on :3001 (the Vite proxy covers `/api`, `/robots.txt` and `/sitemap.xml`).
- nginx check: `docker run nginx:alpine` with `frontend/nginx.conf` + `dist/` and a stub `backend` host, for gzip and cache headers.

## Playwright checks
Home → category link → list → ?page=2 deep link → filter resets page → product card → related product → quote CTA carries product; meta per route; `/khong-ton-tai` noindex; robots.txt and sitemap.xml content.

## Cleanup
Stop the dev servers, remove the Mongo container, keep `backend/.env` out of git.
