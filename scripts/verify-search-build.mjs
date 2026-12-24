import { readdir, readFile } from 'node:fs/promises';

const locations = (xml) => [...xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/g)].map((match) => match[1]);

function attribute(tag, name) {
  return tag.match(new RegExp(`\\s${name}=["']([^"']*)["']`, 'i'))?.[1];
}

export async function verifySearchBuild(dist) {
  const read = (file) => readFile(new URL(file, dist), 'utf8');
  const robots = await read('robots.txt');
  const directives = [...robots.matchAll(/^Sitemap:[ \t]*(\S+)[ \t]*\r?$/gim)];
  const sitemap = directives[0] && new URL(directives[0][1]);
  if (directives.length !== 1 || sitemap.protocol !== 'https:' || sitemap.href !== sitemap.origin + '/sitemap-index.xml') {
    throw new Error('robots.txt must point to the absolute HTTPS /sitemap-index.xml URL.');
  }
  if (/^Disallow:[ \t]*\/[ \t]*\r?$/im.test(robots)) {
    throw new Error('robots.txt blocks the entire site.');
  }

  const index = await read('sitemap-index.xml');
  const chunks = locations(index);
  if (!/<sitemapindex\b/.test(index) || !chunks.length || new Set(chunks).size !== chunks.length) {
    throw new Error('The sitemap index must list distinct sitemap files.');
  }

  const listed = new Set();
  for (const href of chunks) {
    const chunk = new URL(href);
    if (chunk.origin !== sitemap.origin || !/^\/sitemap-\d+\.xml$/.test(chunk.pathname) || chunk.search || chunk.hash) {
      throw new Error('Invalid sitemap file URL ' + href);
    }
    const xml = await read(chunk.pathname.slice(1));
    const urls = locations(xml);
    if (!/<urlset\b/.test(xml) || !urls.length) {
      throw new Error('Missing page URLs in ' + chunk.pathname);
    }
    for (const url of urls) {
      if (listed.has(url)) throw new Error('Duplicate sitemap URL ' + url);
      listed.add(url);
    }
  }

  const files = (await readdir(dist, { recursive: true }))
    .map((file) => file.replaceAll('\\', '/'))
    .filter((file) => file === 'index.html' || file.endsWith('/index.html'));
  if (!files.includes('index.html') || !files.includes('calculators/index.html')) {
    throw new Error('The homepage and calculator directory must be present.');
  }

  for (const file of files) {
    const head = (await read(file)).match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1] ?? '';
    const pageUrl = new URL(file.slice(0, -'index.html'.length), sitemap.origin).href;
    const canonicalLinks = [...head.matchAll(/<link\b[^>]*>/gi)]
      .map(([tag]) => tag)
      .filter((tag) => attribute(tag, 'rel') === 'canonical');

    if (canonicalLinks.length !== 1 || attribute(canonicalLinks[0], 'href') !== pageUrl) {
      throw new Error(file + ' must declare its own absolute canonical URL.');
    }
    for (const [tag] of head.matchAll(/<meta\b[^>]*>/gi)) {
      const crawler = attribute(tag, 'name')?.toLowerCase();
      const rules = attribute(tag, 'content') ?? '';
      if ((crawler === 'robots' || crawler === 'googlebot') && /\b(?:none|noindex|nofollow)\b/i.test(rules)) {
        throw new Error(file + ' has a restrictive crawler directive.');
      }
    }
    if (!listed.delete(pageUrl)) throw new Error('Missing canonical sitemap URL ' + pageUrl);
  }

  if (listed.size) throw new Error('Sitemap URLs without a canonical page: ' + [...listed].join(', '));
  return { origin: sitemap.origin, pageCount: files.length };
}
