import { spawnSync } from 'node:child_process';
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { verifySearchBuild } from './verify-search-build.mjs';

const root = new URL('../', import.meta.url);
const cli = new URL('node_modules/astro/bin/astro.mjs', root);
const build = spawnSync(process.execPath, [fileURLToPath(cli), 'build'], {
  cwd: fileURLToPath(root),
  env: { ...process.env, BUILDMETRIC_RELEASE: '1' },
  stdio: 'inherit',
});
if (build.error) throw build.error;
if (build.status !== 0) process.exit(build.status ?? 1);

const dist = new URL('dist/', root);
const { origin, pageCount } = await verifySearchBuild(dist);
if (origin !== 'https://buildmetric.online') throw new Error('Unexpected release origin: ' + origin);
const required = ['404.html', '.htaccess', 'favicon.svg', 'favicon.ico', 'favicon-96.png',
  'about/index.html', 'privacy-policy/index.html', 'contact/index.html', 'terms/index.html', 'methodology/index.html'];
await Promise.all(required.map((file) => readFile(new URL(file, dist))));
for (const file of await readdir(dist, { recursive: true })) {
  if (!/\.(?:html|xml|txt|js|css|svg|webmanifest)$/i.test(file)) continue;
  const contents = await readFile(new URL(file.replaceAll('\\', '/'), dist), 'utf8');
  if (/\b(?:jobsite math|jobmath(?:\.online)?|takeoffkit)\b/i.test(contents)) {
    throw new Error('Obsolete branding in ' + file);
  }
}
console.log(`Verified robots.txt, sitemap files, and ${pageCount} canonical pages for ${origin}.`);
