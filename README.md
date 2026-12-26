# BuildMetric

BuildMetric is a static Astro site with 21 material and takeoff calculators. The gravel calculator is the homepage. The registry in `src/lib/calculators.ts` supplies the navigation, contextual links, and the directory at `/calculators/`.

## Local development

Run `npm ci` to install dependencies. Run `npm run check` for Astro diagnostics, `npm test` for the browser suite, `npm run build` for a local build, and `npm run preview` to serve `dist/`. The browser suite uses Chrome and builds to `.astro/verification-dist/` with an isolated test hostname. Set `BUILDMETRIC_CHROME` to a Chromium executable path to use a different installation.

## Production search configuration

Build with `npm run build:release` and publish `dist/`, including its hidden `.htaccess` file, at the document root for `https://buildmetric.online`. The release command verifies canonical URLs and sitemap coverage against that origin. `BUILDMETRIC_SITE` overrides the origin for local or test builds only. Set `PUBLIC_BUILDMETRIC_CONTACT_EMAIL` to the site's real public feedback address before building to activate the email link on the contact page.

Check these on the public host:

- Connect the apex and `www` hostnames and provision HTTPS for both. The included Apache rules redirect HTTP and www requests when Apache terminates HTTPS. For a proxy that terminates TLS before Apache, disable those rewrite rules and set equivalent redirects at the proxy. Confirm the document root permits the directives in `.htaccess`.
- `https://buildmetric.online/` and `https://buildmetric.online/calculators/` return HTTP 200. Preserve the trailing-slash URLs and redirect variants to those URLs where the hosting provider supports it.
- `https://buildmetric.online/robots.txt` is public and references `https://buildmetric.online/sitemap-index.xml`. The sitemap lists 27 URLs, including the calculator directory and five information pages.
- An unknown URL returns HTTP 404 and stays out of the sitemap. The host serves the generated `404.html` for missing paths.
- In Google Search Console, verify the property, submit `sitemap-index.xml`, and use URL Inspection to check the home page, directory, and representative calculators. Private previews can use hosting access controls or an `X-Robots-Tag: noindex` header on the preview host.
- After publishing, review the Page indexing and Core Web Vitals reports for coverage and real-user mobile performance.

[Google Search Central’s sitemap instructions](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap)
