/**
 * Build-time SEO sweep over every rendered page in dist. Fails the build on:
 * missing head tags, placeholder or duplicate titles/descriptions, canonicals
 * that don't match the page's public URL (or og:url), relative social images,
 * stray noindex, missing <html lang>, images without alt, h1 count != 1,
 * internal links that resolve to nothing, and indexable pages missing from
 * the sitemaps.
 * Title/description length problems are reported as warnings only.
 */
import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { SITE_ORIGIN as SITE } from '../../src/hive/lib/base-path.ts';
import { ROUTER_SERVED_PAGES } from '../../src/lib/router-pages.ts';
import {
  DIST,
  publicPath,
  readRedirects,
  readSitemapPaths,
  resolvesInDist,
} from '../lib/build-output.ts';
import { loadProducts } from '../products/registry.ts';

const verbose = process.env['VERBOSE'] === 'true' || process.argv.includes('--verbose');

const OUTPUT_DIR = DIST;

const REQUIRED_TAGS = [
  'title',
  'link:canonical',
  'description',
  'og:title',
  'og:description',
  'og:url',
  'og:site_name',
  'og:locale',
  'og:image',
  'og:type',
  'twitter:card',
  'twitter:site',
  'twitter:creator',
  'twitter:title',
  'twitter:description',
  'twitter:image',
];

// Upstream content duplicates, tracked to be fixed in the source repo —
// the codegen getting-started index and installation page share one
// description in dotansimha/graphql-code-generator.
const KNOWN_DUPLICATE_DESCRIPTIONS = new Set(['graphql/codegen/docs/getting-started.html']);

// Upstream content duplicate, to be fixed in graphql-hive/graphql-yoga: the
// basic tutorial index and the advanced tutorial introduction share one title.
// Both paths are listed because the page that is checked second gets flagged.
const KNOWN_DUPLICATE_TITLES = new Set([
  'graphql/yoga-server/tutorial/basic.html',
  'graphql/yoga-server/tutorial/advanced/00-introduction.html',
]);

// The Yoga docs keep the older majors (v2, v3, v4) frozen as they were
// published; sibling pages there share descriptions and will never be edited.
/** Pages that are noindex by design: the Hive blog tag listings (SEO-15). */
const NOINDEX_ALLOWED = /^graphql\/hive\/blog\/tag\//;
const FROZEN_CONTENT = /^graphql\/(?:(?:yoga-server|envelop)\/v\d(?:\/|\.html$)|mesh\/docs\/)/;

// Paths the website-router rewrites to other targets at the edge.
const ROUTER_HANDLED_PATHS = new Set(ROUTER_SERVED_PAGES);

// Path prefixes served by other deployments through the website-router —
// links to them cannot resolve inside this dist.
// Keep in sync with packages/website-router/src/config.ts mappings.
// Registry products (src/products/<slug>) are served by this build.
const registryMounts = new Set((await loadProducts()).map(product => `/graphql/${product.slug}`));
const EXTERNAL_DEPLOYMENT_PREFIXES = [
  '/graphql/tools',
  '/graphql/scalars',
  '/graphql/apollo-angular',
  '/graphql/sofa-api',
  '/graphql/modules',
  '/graphql/eslint',
  '/graphql/config',
  '/graphql/stitching',
  '/graphql/ws',
  '/graphql/sse',
  '/heltin',
].filter(prefix => !registryMounts.has(prefix));

async function* walk(dir: string): AsyncGenerator<string> {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      yield* walk(fullPath);
      continue;
    }
    if (entry.isFile()) {
      yield fullPath;
    }
  }
}

function getAttributes(attrs: string): Record<string, string | undefined> {
  return Object.fromEntries(
    [...attrs.matchAll(/(\w+)=("|')(.*?)\2/gis)].map(match => [match[1]?.toLowerCase(), match[3]]),
  );
}

interface ParsedHead {
  /** item URLs of BreadcrumbList structured data. */
  breadcrumbUrls: string[];
  jsonldCount: number;
  jsonldInvalid: boolean;
  jsonldTypes: string[];
  parsed: Record<string, string | undefined>;
}

function parseHead(html: string): ParsedHead | null {
  const headMatch = html.match(/<head[^>]*>(.*?)<\/head>/is);
  if (!headMatch) return null;

  const head = headMatch[1];
  const parsed: Record<string, string | undefined> = {};

  const titleMatch = head?.match(/<title>(.*?)<\/title>/is);
  parsed['title'] = titleMatch?.[1]?.trim();

  for (const match of head?.matchAll(/<link\s+((?:[^>"']|"[^"]*"|'[^']*')+?)\s*\/?>/gis) || []) {
    if (!match[1]) continue;
    const attrs = getAttributes(match[1]);
    if (attrs['rel'] && attrs['href']) {
      parsed[`link:${attrs['rel']}`] = attrs['href'];
    }
  }

  for (const match of head?.matchAll(/<meta\s+((?:[^>"']|"[^"]*"|'[^']*')+?)\s*\/?>/gis) || []) {
    if (!match[1]) continue;
    const attrs = getAttributes(match[1]);
    const key = attrs['name'] ?? attrs['property'];
    if (key) {
      parsed[key] = attrs['content'];
    }
  }

  const jsonldTypes: string[] = [];
  const breadcrumbUrls: string[] = [];
  let jsonldInvalid = false;
  for (const match of head?.matchAll(
    /<script[^>]*type=("|')application\/ld\+json\1[^>]*>(.*?)<\/script>/gis,
  ) || []) {
    try {
      const data = JSON.parse(match[2] ?? '');
      const type = data?.['@type'];
      if (typeof type === 'string') jsonldTypes.push(type);
      // A node may declare several types, e.g. ['Article', 'TechArticle'].
      if (Array.isArray(type)) jsonldTypes.push(...type.filter(t => typeof t === 'string'));
      if (type === 'BreadcrumbList') {
        for (const item of data.itemListElement ?? []) {
          if (typeof item?.item === 'string') breadcrumbUrls.push(item.item);
        }
      }
    } catch {
      jsonldInvalid = true;
    }
  }

  return { breadcrumbUrls, jsonldCount: jsonldTypes.length, jsonldInvalid, jsonldTypes, parsed };
}

const redirectRules = readRedirects();
const redirectSources = {
  exact: new Set(redirectRules.filter(r => !r.source.endsWith('/*')).map(r => r.source)),
  prefixes: redirectRules.filter(r => r.source.endsWith('/*')).map(r => r.source.slice(0, -1)),
};
/**
 * Whether an internal path resolves: to a dist file, a redirect rule, or a
 * path another deployment serves through the router.
 */
function internalPathResolves(path: string): boolean {
  const target = path !== '/' ? path.replace(/\/$/, '') : path;
  // The pagefind bundle is generated by a later postbuild step.
  if (target.startsWith('/graphql/hive/pagefind/')) return true;
  if (ROUTER_HANDLED_PATHS.has(target)) return true;
  if (resolvesInDist(target)) return true;
  if (redirectSources.exact.has(target)) return true;
  if (redirectSources.prefixes.some(prefix => target.startsWith(prefix))) return true;
  return EXTERNAL_DEPLOYMENT_PREFIXES.some(
    prefix => target === prefix || target.startsWith(`${prefix}/`),
  );
}

const sitemapPaths = readSitemapPaths([...registryMounts].map(mount => `${mount}/sitemap.xml`));

const issues: string[] = [];
const warnings: string[] = [];
const titleOwners = new Map<string, string>();
const descriptionOwners = new Map<string, string>();
let scanned = 0;

for await (const filePath of walk(OUTPUT_DIR)) {
  // build.format "file": every page is <name>.html (the old directory
  // format's index.html filter silently reduced this check to zero pages).
  if (!filePath.endsWith('.html')) continue;
  if (path.basename(filePath) === '404.html') continue;
  // Static legal page copied verbatim from public/, not a rendered page.
  if (path.basename(filePath) === 'privacy-policy.html') continue;
  // The Mesh live-examples host page is only ever loaded inside an iframe.
  if (path.relative(OUTPUT_DIR, filePath) === 'graphql/mesh/codesandbox-iframe.html') continue;

  scanned += 1;
  const html = await readFile(filePath, 'utf8');

  const parsedHead = parseHead(html);
  if (!parsedHead) {
    issues.push(`${path.relative(OUTPUT_DIR, filePath)}: missing <head>`);
    continue;
  }
  const { jsonldCount, jsonldInvalid, jsonldTypes, parsed } = parsedHead;

  if (verbose) {
    console.log(filePath, { jsonldCount }, parsed);
  }

  const relativePath = path.relative(OUTPUT_DIR, filePath);
  const pagePath = publicPath(relativePath);

  for (const tag of REQUIRED_TAGS) {
    if (!parsed[tag]) {
      issues.push(`${relativePath}: missing ${tag}`);
    }
  }

  // Structured data is required where it is meaningful, and must parse:
  // BreadcrumbList across the Hive tree, Organization on the homepage,
  // BlogPosting on every blog post.
  if (jsonldInvalid) {
    issues.push(`${relativePath}: malformed application/ld+json`);
  }
  if (relativePath.startsWith('graphql/hive') && jsonldCount === 0) {
    issues.push(`${relativePath}: missing application/ld+json`);
  }
  if (relativePath === 'index.html' && !jsonldTypes.includes('Organization')) {
    issues.push(`${relativePath}: missing Organization JSON-LD`);
  }
  // Posts may live at nested slugs; the tag listings are the only non-post
  // pages under the Hive blog directory.
  const isBlogPost =
    /^(?:graphql\/hive\/)?blog\/.+\.html$/.test(relativePath) &&
    !relativePath.startsWith('graphql/hive/blog/tag/') &&
    !/^(?:graphql\/hive\/)?blog\/(?:index|feed)\.html$/.test(relativePath);
  if (isBlogPost && !jsonldTypes.includes('BlogPosting')) {
    issues.push(`${relativePath}: missing BlogPosting JSON-LD`);
  }
  // Docs pages declare Article alongside TechArticle: Google's Article
  // documentation and site audits do not recognise TechArticle on its own.
  if (jsonldTypes.includes('TechArticle') && !jsonldTypes.includes('Article')) {
    issues.push(`${relativePath}: TechArticle JSON-LD without Article`);
  }

  const title = parsed['title'];
  const description = parsed['description'];

  // Placeholder titles — the audit's "Home (GraphQL-Codegen)" class.
  if (title && /^(home\b|untitled\b|index\b)|\bhome \(/i.test(title)) {
    issues.push(`${relativePath}: placeholder title "${title}"`);
  }

  // Duplicates make search engines pick a winner among the copies.
  if (title) {
    const owner = titleOwners.get(title);
    if (owner && !KNOWN_DUPLICATE_TITLES.has(relativePath)) {
      issues.push(`${relativePath}: duplicate title (also on ${owner})`);
    } else if (!owner) {
      titleOwners.set(title, relativePath);
    }
  }
  if (description) {
    const owner = descriptionOwners.get(description);
    if (
      owner &&
      !KNOWN_DUPLICATE_DESCRIPTIONS.has(relativePath) &&
      !FROZEN_CONTENT.test(relativePath)
    ) {
      issues.push(`${relativePath}: duplicate description (also on ${owner})`);
    } else if (!owner) {
      descriptionOwners.set(description, relativePath);
    }
  }

  // Length problems are advisory: Google truncates ~60/~160 characters.
  if (title && title.length > 70) {
    warnings.push(`${relativePath}: title is ${title.length} chars`);
  }
  if (description && (description.length < 40 || description.length > 170)) {
    warnings.push(`${relativePath}: description is ${description.length} chars`);
  }

  // The canonical must be this page's own public URL and agree with og:url.
  // The main-site root keeps its trailing slash (new URL('/') shape).
  // Cross-domain canonicals are deliberate (syndicated posts declare their
  // original home); same-site ones must match this page's public URL.
  const canonical = parsed['link:canonical'];
  const expectedCanonical = `${SITE}${pagePath}`;
  const canonicalPath = canonical?.startsWith(SITE) ? canonical.slice(SITE.length) : undefined;
  const canonicalOnSiblingDeployment =
    canonicalPath !== undefined &&
    EXTERNAL_DEPLOYMENT_PREFIXES.some(prefix => canonicalPath.startsWith(`${prefix}/`));
  // A page may declare another page on this site as its canonical when both
  // carry the same content (a blog post republished as a docs guide), as long
  // as that page is actually built.
  const canonicalOnBuiltPage =
    canonicalPath !== undefined &&
    canonicalPath !== pagePath &&
    existsSync(
      path.join(
        OUTPUT_DIR,
        canonicalPath === '/' ? 'index.html' : `${canonicalPath.replace(/\/$/, '')}.html`,
      ),
    );
  if (
    canonical?.startsWith(SITE) &&
    !canonicalOnSiblingDeployment &&
    !canonicalOnBuiltPage &&
    decodeURI(canonical) !== expectedCanonical &&
    decodeURI(canonical) !== `${expectedCanonical}/` &&
    !(pagePath === '/' && canonical === `${SITE}/`)
  ) {
    issues.push(`${relativePath}: canonical "${canonical}" != expected "${expectedCanonical}"`);
  }
  if (canonical && parsed['og:url'] && canonical !== parsed['og:url']) {
    issues.push(`${relativePath}: canonical and og:url disagree`);
  }

  // Social images must be absolute or previews silently break — and when
  // they live on this site, the file has to actually exist.
  for (const tag of ['og:image', 'twitter:image']) {
    const value = parsed[tag];
    if (!value) continue;
    if (!value.startsWith('https://')) {
      issues.push(`${relativePath}: ${tag} is not an absolute URL: ${value}`);
    } else if (
      value.startsWith(`${SITE}/`) &&
      !existsSync(`${OUTPUT_DIR}${decodeURI(new URL(value).pathname)}`)
    ) {
      issues.push(`${relativePath}: ${tag} points at a missing file: ${value}`);
    }
  }

  // A stray noindex can silently deindex a section. Only the blog tag
  // listings opt out on purpose (SEO-15), and those must then stay out of
  // the sitemaps.
  const noindex = parsed['robots']?.toLowerCase().includes('noindex') ?? false;
  if (noindex && !NOINDEX_ALLOWED.test(relativePath)) {
    issues.push(`${relativePath}: noindex present`);
  }

  if (!/<html[^>]*\slang=/i.test(html)) {
    issues.push(`${relativePath}: <html> has no lang attribute`);
  }

  // Screen readers and image search need it; an empty alt marks decoration.
  const imagesWithoutAlt = (html.match(/<img\b[^>]*>/gi) ?? []).filter(
    tag => !/\salt(?:[\s=/>])/i.test(tag),
  );
  if (imagesWithoutAlt.length > 0) {
    issues.push(`${relativePath}: ${imagesWithoutAlt.length} <img> without an alt attribute`);
  }

  const h1Count = (html.match(/<h1[\s>]/gi) ?? []).length;
  if (h1Count !== 1) {
    issues.push(`${relativePath}: ${h1Count} <h1> elements`);
  }

  // Headings and table-of-contents entries must not show MDX leftovers such
  // as `{ }` or `{/* ... */}` (remark-heading-expressions.mjs strips them from
  // headings; the TOC text is derived separately in docs-markdown.ts).
  const headingLike = [
    ...html.matchAll(/<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>/gi),
    ...html.matchAll(/<a[^>]*\sdata-toc-anchor="[^"]*"[^>]*>([\s\S]*?)<\/a>/gi),
  ];
  for (const [, inner] of headingLike) {
    const text = inner.replace(/<code[\s\S]*?<\/code>/gi, '').replace(/<[^>]+>/g, '');
    if (/\{\s*(?:\/\*[\s\S]*?\*\/)?\s*\}/.test(text)) {
      issues.push(`${relativePath}: heading or TOC entry shows an MDX leftover: ${text.trim()}`);
    }
  }

  // Every internal link must resolve: to a dist file, a redirect rule, or a
  // path prefix another deployment serves through the router.
  const seenHrefs = new Set<string>();
  for (const [, href] of html.matchAll(/\shref="(\/[^"#?]*)[^"]*"/g)) {
    if (!href || href.startsWith('//') || seenHrefs.has(href)) continue;
    seenHrefs.add(href);
    if (!internalPathResolves(href)) {
      issues.push(`${relativePath}: internal link resolves to nothing: ${href}`);
    }
  }

  // Googlebot crawls BreadcrumbList item URLs like links: each must resolve.
  for (const url of parsedHead.breadcrumbUrls) {
    if (!url.startsWith(`${SITE}/`) && url !== SITE) continue;
    const target = decodeURI(url.slice(SITE.length)) || '/';
    if (!internalPathResolves(target)) {
      issues.push(`${relativePath}: breadcrumb structured data points at nothing: ${url}`);
    }
  }

  // Reverse sitemap parity: verify-sitemaps proves sitemap URLs have files;
  // this proves every indexable page is in a sitemap, and no page that is
  // noindex or canonicalises elsewhere (older majors, syndicated posts) is.
  const selfCanonical =
    !canonical || [expectedCanonical, `${expectedCanonical}/`].includes(decodeURI(canonical));
  const indexable = !noindex && selfCanonical;
  if (!indexable && sitemapPaths.has(pagePath)) {
    issues.push(
      `${relativePath}: listed in a sitemap but ${noindex ? 'noindex' : `canonical is ${canonical}`}`,
    );
  } else if (indexable && !sitemapPaths.has(pagePath)) {
    issues.push(`${relativePath}: not listed in any sitemap`);
  }
}

if (warnings.length > 0) {
  console.warn(`SEO advisories (${warnings.length}, not failing the build):`);
  for (const warning of warnings.slice(0, verbose ? warnings.length : 15)) {
    console.warn(`  ${warning}`);
  }
}

if (issues.length > 0) {
  const shown = issues.slice(0, verbose ? issues.length : 50);
  throw new Error(
    `SEO check failed with ${issues.length} issues across ${scanned} pages.\n${shown.join('\n')}`,
  );
}

console.log(`SEO check passed for ${scanned} prerendered pages (${warnings.length} advisories).`);
