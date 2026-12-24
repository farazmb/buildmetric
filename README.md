# Jobsite Math

Jobsite Math is a static Astro site with 21 material and takeoff calculators. The gravel calculator is the homepage. The registry in `src/lib/calculators.ts` supplies the navigation, contextual links, and the directory at `/calculators/`.

## Local development

Run `npm ci` to install dependencies. Run `npm run check` for Astro diagnostics, `npm test` for the browser suite, `npm run build` for a local build, and `npm run preview` to serve `dist/`. The browser suite uses Chrome and builds to `.astro/verification-dist/` with an isolated test hostname. Set `JOBSITE_MATH_CHROME` to a Chromium executable path to use a different installation.

## Production search configuration

The planned canonical origin is `https://jobmath.online`, configured in `astro.config.mjs`. If the domain changes, set `JOBSITE_MATH_SITE` to the new HTTPS origin in the hosting build environment or in a local `.env.production` file. Build with `npm run build:release` and publish `dist/` at the root of the preferred hostname. The release command verifies that each public page declares its own canonical URL, allows indexing, and appears once in the sitemap referenced by `robots.txt`.

Check these on the public host:

- Connect the apex and `www` hostnames to the hosting provider and provision HTTPS for both. Set permanent redirects from `http://jobmath.online`, `http://www.jobmath.online`, and `https://www.jobmath.online` to `https://jobmath.online`, retaining the path and query string.
- `https://jobmath.online/` and `https://jobmath.online/calculators/` return HTTP 200. Preserve the trailing-slash URLs and redirect variants to those URLs where the hosting provider supports it.
- `https://jobmath.online/robots.txt` is public and references `https://jobmath.online/sitemap-index.xml`. The sitemap lists 22 URLs, including the directory and the 21 calculators.
- An unknown URL returns HTTP 404 and stays out of the sitemap. The host serves the generated `404.html` for missing paths.
- In Google Search Console, verify the property, submit `sitemap-index.xml`, and use URL Inspection to check the home page, directory, and representative calculators. Private previews can use hosting access controls or an `X-Robots-Tag: noindex` header on the preview host.
- After publishing, review the Page indexing and Core Web Vitals reports for coverage and real-user mobile performance.

[Google Search Central’s sitemap instructions](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap)
