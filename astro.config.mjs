// @ts-check
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { loadEnv } from 'vite';

const productionSite = 'https://jobmath.online';
const site = loadEnv(process.env.NODE_ENV ?? 'production', process.cwd(), 'JOBSITE_MATH_').JOBSITE_MATH_SITE?.trim()
  || productionSite;
const release = process.env.JOBSITE_MATH_RELEASE === '1';
const url = new URL(site);
if (url.protocol !== 'https:' || url.origin !== site.replace(/\/$/, '')) {
  throw new Error('JOBSITE_MATH_SITE must be the HTTPS origin of the production site, without a path.');
}
const reservedHost = /(?:^|\.)(?:localhost|local|test|invalid|example)$|(?:^|\.)example\.(?:com|net|org)$/.test(url.hostname);
if (release && (reservedHost || !url.hostname.includes('.'))) {
  throw new Error('JOBSITE_MATH_SITE must use the public site hostname for a release build.');
}

export default defineConfig({
  site: url.origin,
  // Keep spaces around inline links and emphasis when templates wrap onto multiple lines.
  compressHTML: true,
  integrations: [sitemap()],
});
