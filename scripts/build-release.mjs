import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { verifySearchBuild } from './verify-search-build.mjs';

const root = new URL('../', import.meta.url);
const cli = new URL('node_modules/astro/bin/astro.mjs', root);
const build = spawnSync(process.execPath, [fileURLToPath(cli), 'build'], {
  cwd: fileURLToPath(root),
  env: { ...process.env, JOBSITE_MATH_RELEASE: '1' },
  stdio: 'inherit',
});
if (build.error) throw build.error;
if (build.status !== 0) process.exit(build.status ?? 1);

const { origin, pageCount } = await verifySearchBuild(new URL('dist/', root));
console.log(`Verified robots.txt, sitemap files, and ${pageCount} canonical pages for ${origin}.`);
