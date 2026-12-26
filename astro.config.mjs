// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { loadEnv } from 'vite';

const productionSite = 'https://buildmetric.online';
const release = process.env.BUILDMETRIC_RELEASE === '1';
const localSite = loadEnv(process.env.NODE_ENV ?? 'production', process.cwd(), 'BUILDMETRIC_').BUILDMETRIC_SITE?.trim();
const site = release ? productionSite : localSite || productionSite;
const url = new URL(site);
if (url.protocol !== 'https:' || url.origin !== site.replace(/\/$/, '')) {
  throw new Error('BUILDMETRIC_SITE must be the HTTPS origin of the production site, without a path.');
}

export default defineConfig({
  site: url.origin,
  // Keep spaces around inline links and emphasis when templates wrap onto multiple lines.
  compressHTML: true,
  integrations: [sitemap()],
});
