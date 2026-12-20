/**
 * Redirects for the root-level paths of the old, separate product sites
 * (SEO-09). Before the sites were unified, /docs/…, /tutorial/… and /v<n>/…
 * were served by graphql-tools, graphql-ws, Yoga, Envelop, Mesh, Hive and
 * others at the root of their own domains, so Google still asks for them
 * here. A single catch-all into one product sent most of them to a 404; this
 * resolves each path against the build output instead: a legacy root path
 * redirects to the first product (in PRIORITY order) that actually has that
 * page, and paths no product has stay plain 404s.
 *
 * The families are the top-level directories those sites served: the docs
 * and versioned docs of most of them, Codegen's and Envelop's /plugins,
 * GraphQL ESLint's /rules, the Schema Stitching /handbook, the per-package
 * /changelogs of Tools, Inspector and Yoga, and Mesh's /examples. Search
 * Console reported every one of them as a 404 in October 2026.
 *
 * Two more kinds of rule live here because they need every other rule in
 * place first:
 * - Docs categories without a page of their own redirect to their first page.
 *   The docs breadcrumbs' structured data used to invent URLs for them, and
 *   Google still recrawls those (GSC 404s, October 2026).
 * - A legacy root path whose product page moved follows that product's own
 *   redirect to its final page, e.g. /docs/self-hosting/get-started ->
 *   /graphql/hive/docs/schema-registry/self-hosting/get-started, instead of
 *   staying a 404 (a chain would fail verify-redirects).
 *
 * Rule budget: one wildcard per directory that a single product dominates
 * (its other owners' pages get static rules first, and static rules win),
 * static rules for the rest. Runs after every product's own redirects.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DIST, publicPath, resolvesInDist } from './lib/build-output.ts';
import {
  barePartnerRules,
  checkLimits,
  isRule,
  readRedirectLines,
  setRuleBlocks,
  sourceOf,
  writeRedirectLines,
} from './lib/redirects-file.ts';

/** Which product a shared path belongs to; the old root domains, oldest first. */
const PRIORITY = ['hive', 'codegen', 'yoga-server', 'envelop', 'inspector'];
const FAMILIES = [
  'docs',
  'tutorial',
  'v1',
  'v2',
  'v3',
  'v4',
  'v5',
  'plugins',
  'rules',
  'handbook',
  'changelogs',
  'examples',
];
/**
 * Version sections a product's old site served that this site no longer
 * has: a page under one redirects to the current docs page with the same
 * path, when there is one, and the version root to the docs root. Static
 * rules only — a wildcard would send the pages that did not survive the
 * version change into a 404 (SEO-09). A version still served as its own
 * section (Envelop's /v2 and /v3) is left alone.
 */
const RETIRED_VERSIONS: Record<string, string[]> = {
  'apollo-angular': ['v1', 'v2'],
  envelop: ['v4'],
};
/** Products whose docs chrome emitted breadcrumb URLs for page-less categories. */
const CATEGORY_PRODUCTS = ['hive', 'yoga-server', 'envelop', 'codegen', 'inspector'];
/** Directories under a product mount that hold assets or listings, not docs. */
const NON_DOCS_DIRECTORIES = new Set([
  '_astro',
  'assets',
  'blog',
  'blog-assets',
  'case-studies',
  'pagefind',
  'product-updates',
]);
/** When a category has several pages, the one most likely to be its landing page. */
const LANDING_NAMES = [
  'index',
  'introduction',
  'overview',
  'get-started',
  'getting-started',
  'quick-start',
];
const BY = 'scripts/generate-legacy-root-redirects.ts';
const LEGACY_BLOCK = 'Legacy root paths of the old product sites';
const CATEGORY_BLOCK = 'Docs categories without a page of their own';
const FETS_BLOCK = 'Root paths of the old feTS site';
const MESH_BLOCK = 'Root paths of the old GraphQL Mesh site';
/**
 * feTS kept its docs at the root of its old domain; Google still requests
 * /server/... and /client/... here, and every page lives on at fets.dev.
 */
const FETS_RULES = [
  '/server/* https://fets.dev/server/:splat 301',
  '/client/* https://fets.dev/client/:splat 301',
];
/**
 * Mesh docs moved to graphql-mesh.dev. Root aliases that Mesh used to own
 * (/docs/…, /v1/…, /examples) are external 301s so dropping the Guild Mesh
 * mount does not soft-404 Search Console. Snapshot: scripts/data/mesh-legacy-root-paths.json
 * (from graphql-mesh.dev sitemap). Skip paths another product still serves.
 */
const MESH_ROOT = 'https://graphql-mesh.dev';
const meshLegacyPaths: string[] = JSON.parse(
  readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), 'data/mesh-legacy-root-paths.json'),
    'utf8',
  ),
);
const PARTNERS_BLOCK = 'Bare parents of wildcard rules';
/** A directory owned by one product gets a wildcard once it has this many pages. */
const WILDCARD_FROM = 8;

const served = readdirSync(`${DIST}/graphql`, { withFileTypes: true })
  .filter(entry => entry.isDirectory())
  .map(entry => entry.name);
const products = [
  ...PRIORITY.filter(slug => served.includes(slug)),
  ...served.filter(slug => !PRIORITY.includes(slug)).sort(),
];

/** Every page under /graphql/<slug>/<family>, as paths relative to the family. */
function pagesOf(slug: string, family: string): string[] {
  const root = `${DIST}/graphql/${slug}/${family}`;
  const pages: string[] = [];
  if (existsSync(`${root}.html`)) pages.push('');
  if (!existsSync(root)) return pages;
  for (const file of readdirSync(root, { recursive: true, withFileTypes: true })) {
    if (!file.isFile() || !file.name.endsWith('.html') || file.name === '404.html') continue;
    const relative = `${file.parentPath}/${file.name}`.slice(
      `${DIST}/graphql/${slug}/${family}`.length,
    );
    pages.push(publicPath(relative.slice(1)).replace(/^\/$/, ''));
  }
  return pages;
}

const rules: string[] = [];
/** Legacy root paths that a remaining product still serves, including pages a wildcard would own. */
const productRootPages = new Set<string>();

for (const family of FAMILIES) {
  for (const slug of products) {
    for (const page of pagesOf(slug, family)) productRootPages.add(`/${family}${page}`);
  }
}

for (const family of FAMILIES) {
  // path (relative to the family) -> the products that have that page, PRIORITY order.
  const owners = new Map<string, string[]>();
  for (const slug of products) {
    for (const page of pagesOf(slug, family)) owners.set(page, [...(owners.get(page) ?? []), slug]);
  }
  if (owners.size === 0) continue;
  const owner = new Map([...owners].map(([page, slugs]) => [page, slugs[0]!]));
  const staticRule = (path: string, slug: string) =>
    `/${family}${path} /graphql/${slug}/${family}${path} 301`;
  const wildcardRule = (prefix: string, slug: string) =>
    `/${family}${prefix}/* /graphql/${slug}/${family}${prefix}/:splat 301`;

  const plan = (prefix: string, paths: string[]) => {
    const byOwner = new Map<string, string[]>();
    for (const path of paths)
      byOwner.set(owner.get(path)!, [...(byOwner.get(owner.get(path)!) ?? []), path]);
    if (prefix) {
      const [dominant, dominantPaths] = [...byOwner.entries()].sort(
        (a, b) => b[1].length - a[1].length,
      )[0]!;
      if (dominantPaths.length >= WILDCARD_FROM) {
        // Static rules for the other owners' pages come first in the file, so
        // they win; the directory page itself stays with the dominant product
        // when it has one (its bare-parent rule is added at the end).
        for (const [slug, own] of byOwner) {
          if (slug === dominant) continue;
          for (const path of own) {
            if (path === prefix && owners.get(path)!.includes(dominant)) continue;
            rules.push(staticRule(path, slug));
          }
        }
        rules.push(wildcardRule(prefix, dominant));
        return;
      }
    }
    const groups = new Map<string, string[]>();
    // The directory page itself goes to whichever product has most of the
    // directory (e.g. /docs/api is graphql-tools', not a smaller product's).
    const dominant = [...byOwner.entries()].sort((a, b) => b[1].length - a[1].length)[0]?.[0];
    for (const path of paths) {
      const rest = path.slice(prefix.length).replace(/^\//, '');
      if (!rest) {
        const candidates = owners.get(path)!;
        rules.push(
          staticRule(path, dominant && candidates.includes(dominant) ? dominant : candidates[0]!),
        );
        continue;
      }
      const segment = rest.split('/')[0]!;
      groups.set(segment, [...(groups.get(segment) ?? []), path]);
    }
    for (const [segment, group] of groups) plan(`${prefix}/${segment}`, group);
  };
  plan('', [...owner.keys()]);
}

for (const [slug, versions] of Object.entries(RETIRED_VERSIONS)) {
  if (!served.includes(slug)) continue;
  const docs = pagesOf(slug, 'docs');
  for (const version of versions) {
    if (existsSync(`${DIST}/graphql/${slug}/${version}`)) continue;
    for (const page of docs) {
      rules.push(`/graphql/${slug}/${version}${page} /graphql/${slug}/docs${page} 301`);
    }
  }
}

/** The first page of a page-less directory (absolute dist path), as a public path. */
function firstPageIn(directory: string): string | undefined {
  const entries = readdirSync(directory, { withFileTypes: true });
  const pages = entries
    .filter(entry => entry.isFile() && entry.name.endsWith('.html') && entry.name !== '404.html')
    .map(entry => entry.name.slice(0, -'.html'.length))
    .sort();
  const landing = LANDING_NAMES.find(name => pages.includes(name)) ?? pages[0];
  if (landing !== undefined)
    return publicPath(`${directory.slice(DIST.length + 1)}/${landing}.html`);
  for (const entry of entries
    .filter(e => e.isDirectory())
    .sort((a, b) => a.name.localeCompare(b.name))) {
    const page = firstPageIn(`${directory}/${entry.name}`);
    if (page) return page;
  }
}

const categoryRules: string[] = [];
for (const slug of CATEGORY_PRODUCTS.filter(slug => served.includes(slug))) {
  const visit = (directory: string) => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      if (!entry.isDirectory() || NON_DOCS_DIRECTORIES.has(entry.name)) continue;
      const child = `${directory}/${entry.name}`;
      const path = `/${child.slice(DIST.length + 1)}`;
      if (!resolvesInDist(path)) {
        const page = firstPageIn(child);
        if (page) categoryRules.push(`${encodeURI(path)} ${encodeURI(page)} 301`);
      }
      visit(child);
    }
  };
  visit(`${DIST}/graphql/${slug}`);
}

const lines = readRedirectLines();
// Strip this generator's own blocks first so a re-run does not treat its
// previous output as hand-written rules and drop everything as "existing".
setRuleBlocks(lines, LEGACY_BLOCK, [], BY);
setRuleBlocks(lines, CATEGORY_BLOCK, [], BY);
setRuleBlocks(lines, FETS_BLOCK, [], BY);
setRuleBlocks(lines, MESH_BLOCK, [], BY);
setRuleBlocks(lines, PARTNERS_BLOCK, [], BY);
const existing = new Set(lines.filter(isRule).map(sourceOf));
const freshCategories = categoryRules.filter(rule => !existing.has(sourceOf(rule)));

// Where a legacy root path's page went. Only Hive's own moves and Envelop's
// retired v4: the root /docs space served Hive during the base-path bug, and
// following every product's internal renames would cost ~850 rules for paths
// that were never served at the root.
const ROOT_FOLLOWS = /^\/graphql\/hive\//;
// Retired versions of the products that once owned the root (PRIORITY).
const retiredRules = Object.entries(RETIRED_VERSIONS)
  .filter(([slug]) => PRIORITY.includes(slug))
  .flatMap(([slug, versions]) => versions.map(version => `/graphql/${slug}/${version}/`));
const ownedRootPaths = new Set(rules.map(sourceOf));
const familyPattern = new RegExp(`^/graphql/[^/]+(/(?:${FAMILIES.join('|')})(?:/.*)?)$`);
for (const rule of [...lines.filter(isRule), ...rules, ...freshCategories]) {
  const [source, destination] = rule.trim().split(/\s+/);
  if (!source || !destination || /[:#]/.test(destination) || !resolvesInDist(destination)) continue;
  const follows =
    ROOT_FOLLOWS.test(source) || retiredRules.some(prefix => source.startsWith(prefix));
  if (!follows) continue;
  const rootPath = source.match(familyPattern)?.[1];
  if (!rootPath || ownedRootPaths.has(rootPath)) continue;
  // A wildcard into one fixed page stays a wildcard at the root.
  if (rootPath.includes(':') || (rootPath.includes('*') && !rootPath.endsWith('/*'))) continue;
  ownedRootPaths.add(rootPath);
  rules.push(`${rootPath} ${destination} 301`);
}

// A root path that is a real page here, or already redirected by hand, is left alone.
const fresh = rules.filter(rule => {
  const source = sourceOf(rule);
  return !existing.has(source) && !resolvesInDist(source);
});
// Product / category / feTS rules win over Mesh externals for the same source
// (e.g. `/docs` must not also redirect to graphql-mesh.dev). A product page
// owned only by a directory wildcard has no exact source in `claimed`, so
// also skip any path a remaining product still serves.
const claimed = new Set([
  ...existing,
  ...fresh.map(sourceOf),
  ...freshCategories.map(sourceOf),
  ...FETS_RULES.map(sourceOf),
]);
const meshRules = meshLegacyPaths
  .filter(path => !claimed.has(path) && !resolvesInDist(path) && !productRootPages.has(path))
  .map(path => `${path} ${MESH_ROOT}${path === '/' ? '' : path} 301`);
setRuleBlocks(lines, LEGACY_BLOCK, fresh, BY);
setRuleBlocks(lines, CATEGORY_BLOCK, freshCategories, BY);
setRuleBlocks(
  lines,
  FETS_BLOCK,
  FETS_RULES.filter(rule => !existing.has(sourceOf(rule))),
  BY,
);
setRuleBlocks(lines, MESH_BLOCK, meshRules, BY);
setRuleBlocks(lines, PARTNERS_BLOCK, barePartnerRules(lines), BY);
const { staticCount, dynamicCount } = checkLimits(lines);
writeRedirectLines(lines);
console.log(`Docs category redirects: ${freshCategories.length} static`);
console.log(`Mesh legacy root redirects: ${meshRules.length} static → ${MESH_ROOT}`);
console.log(
  `Legacy root redirects: ${fresh.filter(r => !/[*:]/.test(sourceOf(r))).length} static, ${fresh.filter(r => /[*:]/.test(sourceOf(r))).length} wildcard; _redirects now ${staticCount} static, ${dynamicCount} dynamic`,
);
