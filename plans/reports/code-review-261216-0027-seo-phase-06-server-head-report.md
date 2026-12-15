# Code Review: SEO server-rendered head injection

## Scope
- backend/src/controllers/page-render-controller.ts (new, 369 LOC)
- backend/src/routes/page-render-routes.ts (new)
- backend/src/app.ts, backend/src/controllers/seo-controller.ts
- frontend/nginx.conf, frontend/index.html, frontend/src/hooks/use-page-seo.ts
- Stray: frontend/tsconfig.typecheck-tmp.json (untracked)

Verification done:
- `npx tsc --noEmit` in backend: passes.
- Replayed `injectHead` in Node with a Vite-like template (repro below).
- Ran a throwaway nginx:alpine container with this `nginx.conf` and a stub backend. Checked how URIs are encoded after the rewrite and checked the request loop when `index.html` is missing.
- Frontend typecheck could not run: the frontend has no `typescript` package installed, so `tsconfig.typecheck-tmp.json` is not usable.

## Overall
The escaping is mostly right. `escapeHtml` covers every attribute and the `<title>`. `serializeJsonLd` escapes `<`, `>`, `&`, U+2028 and U+2029, so JSON-LD cannot break out of its script tag. `GA4_MEASUREMENT_ID` is checked against a regex. Redirect targets are built from the DB slug with `encodeURIComponent`, so there is no open redirect. The `/api`, `/assets`, `/uploads`, robots and sitemap locations are unchanged, and nginx still serves them.

Two real defects need fixing before merge:
1. `String.prototype.replace` treats `$` patterns in the replacement string as special. Text from `?q=` (or admin input) can therefore paste raw template markup into the head.
2. If `index.html` is missing, nginx and the backend call each other forever.

## Findings

### MAJOR-1: `$` replacement patterns let `?q=` inject raw markup
`backend/src/controllers/page-render-controller.ts:340`
`withoutTitle.replace(/<\/head>/i, \`    ${tags}\n  </head>\`)` uses a string replacement. JavaScript expands `` $` ``, `$&`, `$'` and `$$` inside it. `escapeHtml` does not touch `$`.

Repro: `GET /products?q=$%60` (that is `` $` ``). The whole template before `</head>` gets pasted, unescaped, into `<meta property="og:title" content="…">`. The `"` in `<html lang="vi">` closes the attribute, so the head ends up with a duplicate `<html>`, `<head>` and `<script type="module">`.

There is a second route. `escapeHtml` turns `'` into `&#39;`, so `?q=$'` becomes `$&#39;`, and the `$&` in that inserts a raw `</head>`. I did not find a way to inject attacker-chosen script with the current template, because each expansion ends in the data state. Still, anyone can corrupt the page with a crafted link, and one change to the template could turn this into XSS.

The same corruption hits legitimate admin text. For example, a product name containing `$$` renders as `$`, and one containing `` $` `` breaks the JSON-LD `<script>` early.

Fix: pass a function as the replacement in both replaces:
`template.replace(/<title>[\s\S]*?<\/title>/i, () => '').replace(/<\/head>/i, () => \`    ${tags}\n  </head>\`)`
Optionally cap `searchKeyword` at about 100 characters.

### MAJOR-2: Infinite loop between nginx and the backend when `index.html` is missing
`frontend/nginx.conf:47-61` and `page-render-controller.ts:146`
The backend fetches `http://frontend/index.html`. That request goes through `location /`, which runs `try_files $uri @render`. If the file is missing, nginx sends it to `@render`, which proxies `/__render/index.html` to the backend. The backend then fetches `index.html` again, and so on.

Each level has its own 3s timeout. The backend does not cancel its own fetch when the caller disconnects, so the chain keeps going. Measured: one page view produced more than 2,700 backend requests in about 4s, and it only stopped when I killed the stub. The trigger is rare (a broken build, or `FRONTEND_INTERNAL_URL` pointing at the wrong place), but the damage would be severe.

Fix: add `location = /index.html { root /usr/share/nginx/html; add_header Cache-Control "no-cache"; add_header X-Robots-Tag "noindex"; try_files $uri =404; }`. This also stops `/index.html` from being served as an indexable 200 page with no head. As extra protection, the backend can return 404 for `/__render/index.html`.

### MAJOR-3: GA4 tracking disappears on deploy unless a new env var is set
`frontend/index.html` (gtag removed) and `page-render-controller.ts:307`
The hard-coded `G-QKTT44JT9E` is gone. Tracking now depends on `GA4_MEASUREMENT_ID` in `backend/.env.production` for each site. That variable is not in `backend/.env.example` or `docs/deployment.md` (which only lists `GA4_PROPERTY_ID`). If nobody adds it, analytics stops on deploy with no error. The `@spa` fallback page never has GA.

Fix: document the variable in `.env.example` and `docs/deployment.md`, set it on both sites before deploying, and consider logging a warning once at startup when it is not set in production.

### MINOR-1: Every unmatched path now hits the backend and the DB, with no caching or rate limit
`page-render-controller.ts:144-148, 351` and `nginx.conf:47`
Each request for a missing file (bot probes like `/wp-login.php` or `/.env`, `/favicon.ico` now that the favicon link is gone, `/apple-touch-icon.png`) costs:
- one proxied request,
- one loopback HTTP fetch of the template,
- the CompanyInfo query, plus up to two more queries.

Previously nginx served all of these as static files. The `/api` rate limiter does not cover `/__render`.

Fix:
- Cache the template in memory, either for the process lifetime or with a short TTL, and refetch on failure.
- Cache CompanyInfo for about 30-60s.
- In nginx, return 404 for paths with a file extension before they reach `@render`, e.g. `location ~* \.[a-z0-9]{2,5}$ { try_files $uri =404; }` placed carefully so it does not match `/assets` (already handled).
- Optionally rate-limit `/__render`.

### MINOR-2: When the DB is down, every page hangs about 10s before the fallback
`page-render-controller.ts:351` and `nginx.conf:58`
Mongoose buffers queries for 10s by default (`bufferTimeoutMS`), and the DB queries have no timeout of their own. That 10s equals `proxy_read_timeout 10s`, so users wait about 10s before nginx falls back to `@spa`. The old static shell loaded instantly.

Fix: put an overall time limit on the render, about 2-3s (for example `Promise.race` with a timer, or `.maxTimeMS()` plus a `bufferCommands` policy). Lower `proxy_read_timeout` to about 5s.

### MINOR-3: Missing CompanyInfo gives an empty title and invalid Organization JSON-LD
`page-render-controller.ts:152-172, 298`
With no CompanyInfo document, the home page renders `<title></title>`, no description, and Organization and WebSite JSON-LD with `name: ""`. Google will flag these as invalid structured data.

Fix: leave out the Organization and WebSite JSON-LD when `companyName` is empty. Consider a fallback title constant.

### MINOR-4: Server and client canonicals disagree on `?page=` for routes other than `/products`
`page-render-controller.ts:303` vs `use-page-seo.ts:73-78`
The server adds `?page=` only for `/products*`. The client `buildCanonicalUrl` adds it on every route. So `/?page=2` or `/product/x?page=3` gets a server canonical without the page, and after hydration the client sets a canonical with it. Googlebot renders JavaScript, so it sees the client value, which is a self-canonical duplicate. The client behaviour existed before, but this change creates the disagreement.

Fix: apply the same `/products` rule in `buildCanonicalUrl`.

### MINOR-5: Server returns 404 for mixed-case paths that the client renders
`page-render-controller.ts:276-294`
React Router 6 matches paths case-insensitively by default, so `/Products` or `/Chinh-Sach` renders the real page on the client. The server returns 404 with noindex for the same URL. Before this change they got 200.

Fix: 301 to the lowercase path when the lowercased path is a known route, or accept the 404 on purpose and note that decision.

### NIT-1: JSON-LD removed after load when the URL uses lowercase percent-escapes
`use-page-seo.ts:64-71`
nginx re-encodes `$uri` with uppercase hex: `/product/m%c3%a1y` reaches the backend as `/product/m%C3%A1y`. The browser keeps `location.pathname` in lowercase, so `data-path` does not match and the client deletes the server JSON-LD right after load. Current slugs are ASCII only, so in practice this only affects odd URLs.

Fix: compare decoded paths on both sides (`decodeURIComponent` inside a try).

### NIT-2: `%2F` in a slug is split into separate path segments
`nginx.conf:51`
`$uri` is decoded, so `/product/a%2Fb` reaches the backend as `/product/a/b`, which returns 404. This is harmless because slugs are `[a-z0-9-]`.

### NIT-3: OG and Twitter tags are not updated on SPA navigation
`use-page-seo.ts`
After client-side navigation, `og:title`, `og:url`, `og:image` and `twitter:card` still describe the first page. Crawlers are not affected because they fetch each URL fresh. Users who copy the DOM state could see wrong values.

### NIT-4: The render route has no security headers
`backend/src/app.ts:38`
The route is mounted before helmet on purpose. The old static nginx sent no security headers either, so nothing regressed. The page now reflects user input (`q`), though, so `X-Content-Type-Options: nosniff` and a `frame-ancestors`/`X-Frame-Options` header (at least for `/admin`) in nginx would be cheap defence in depth.

### NIT-5: Leftover temporary file
`frontend/tsconfig.typecheck-tmp.json` is a temporary file and cannot be used (no `typescript` dependency in the frontend). Delete it and do not commit it.

## Edge cases checked and found OK
- Open redirect: not possible. The `Location` value is always `/product(s)/<encoded DB slug>` plus the original query string, and `res.redirect` encodes it with `encodeurl`.
- `/__render/...` requested from outside: it becomes `/__render/__render/...`, which returns 404. The backend port is not published in compose.
- Proxy status handling: `proxy_intercept_errors` only catches the codes listed in `error_page` (5xx), so 404 and 301 responses pass through unchanged. `@render` has its own `error_page`, so it does not inherit the server-level `/50x.html`.
- `X-Forwarded-Proto`: the host proxy sets it to `https` (docs/deployment.md:129), so `trust proxy 1` with `req.protocol` cannot be spoofed in production. `getSiteOrigin` validates the Host header.
- NoSQL injection: slugs always reach Mongo as strings (`decodeURIComponent` output); `q` and `page` have their types checked.
- `decodeEntities` and `toMetaDescription`: decoded `<` is re-escaped in the output.
- Unicode, `?`, `#`, `'` and `"` in paths: escaped correctly by nginx when it proxies the rewritten URI. The query string is kept.

## Recommended actions (in order)
1. Use function replacements in `injectHead` (MAJOR-1).
2. Add `location = /index.html { try_files $uri =404; }` (MAJOR-2).
3. Document `GA4_MEASUREMENT_ID` and set it on both sites before deploying (MAJOR-3).
4. Cache the template and CompanyInfo, add a render time limit, and short-circuit missing static files in nginx (MINOR-1, MINOR-2).
5. Make the client canonical page rule match the server (MINOR-4). Guard empty `companyName` in JSON-LD (MINOR-3).
6. Delete `frontend/tsconfig.typecheck-tmp.json`.

## Unresolved questions
- Was `G-QKTT44JT9E` meant to run on both sites? Each site now needs its own `GA4_MEASUREMENT_ID` value.
- Should mixed-case public URLs return 404 (current behaviour) or 301 to lowercase?
