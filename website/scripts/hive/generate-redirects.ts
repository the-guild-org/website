import { globSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { routeRules } from '../../src/hive/documentation/redirects.ts';
/**
 * The Hive site is mounted at /graphql/hive of the unified deployment, and
 * Cloudflare Pages only reads root-level _redirects — so every rule is
 * written with the mount prefix. Redirect sources/destinations in
 * redirects.ts stay un-prefixed (they predate the merge and read naturally).
 */
import { basePath as PREFIX } from '../../src/hive/lib/base-path.ts';
import { DIST, resolvesInDist } from '../lib/build-output.ts';

const outputDirectory = DIST;
const outputFile = `${DIST}/_redirects`;

const prefixPath = (path: string) =>
  path.startsWith('/') && !path.startsWith(PREFIX) ? `${PREFIX}${path}` : path;

/**
 * Redirects that only apply to the Astro deployment: the old site serves raw
 * per-page MDX at /llms.mdx/docs/*, which this site replaces with /docs/*.md.
 */
const astroOnlyRedirects = [
  {
    source: `${PREFIX}/llms.mdx/docs/*`,
    destination: `${PREFIX}/docs/:splat.md`,
    status: 301,
  },
];

/**
 * Old Guild-blog posts that migrated into the Hive blog kept their slugs; the
 * root URLs 404'd for over a year, splitting backlink equity (SEO audit,
 * SEO-02). Derived from the built output so new Hive posts are covered
 * automatically and posts that exist on the root blog are never shadowed.
 */
const rootBlogSlugs = new Set(
  globSync('blog/*.html', { cwd: outputDirectory }).map(file =>
    file.replace(/^blog\//, '').replace(/\.html$/, ''),
  ),
);
const migratedBlogRedirects = globSync('graphql/hive/blog/*.html', {
  cwd: outputDirectory,
})
  .map(file => file.replace(/^graphql\/hive\/blog\//, '').replace(/\.html$/, ''))
  .filter(slug => slug !== 'feed.xml' && !rootBlogSlugs.has(slug))
  .map(slug => ({
    source: `/blog/${slug}`,
    destination: `${PREFIX}/blog/${slug}`,
    status: 301,
  }));

/**
 * Dead-URL families Google still recrawls (SEO audit, SEO-03): pages that
 * shipped without the base path from earlier build bugs. The route-template
 * leaks (/_landing/..., $-segments) get 410s from the router worker instead —
 * Pages _redirects cannot emit 410.
 *
 * `/docs/*` is deliberately absent. The root /docs/ space was shared by
 * several products — graphql-tools, graphql-ws, apollo-angular, scalars and
 * mesh, not only Hive — so a catch-all into the Hive docs sent almost all of
 * it to a missing page (19 of 20 sampled URLs, SEO-09). Those paths are now
 * resolved per product from the build by
 * scripts/generate-legacy-root-redirects.ts.
 */
const deadFamilyRedirects = [
  { source: '/product-updates/*', destination: `${PREFIX}/product-updates/:splat`, status: 301 },
  { source: '/case-studies/*', destination: `${PREFIX}/case-studies/:splat`, status: 301 },
];

const redirects = [
  ...migratedBlogRedirects,
  ...deadFamilyRedirects,
  ...Object.entries(routeRules).map(([source, rule]) => {
    if (!rule.redirect || typeof rule.redirect === 'string') {
      throw new Error(`Expected ${source} to contain a redirect object`);
    }

    return {
      source: prefixPath(source.replace(/\/\*\*$/, '/*')),
      destination: prefixPath(rule.redirect.to),
      status: rule.redirect.status,
    };
  }),
  ...astroOnlyRedirects,
];

// A `/x/*` rule does not match `/x` itself (SEO-10): every wildcard rule gets
// a static partner for its bare parent, pointing at the destination without
// the splat, whenever that is a page in the build.
for (const rule of [...redirects]) {
  if (!rule.source.endsWith('/*')) continue;
  const bare = rule.source.slice(0, -2);
  if (redirects.some(other => other.source === bare)) continue;
  const destination = rule.destination.replace(/\/:splat.*$/, '');
  if (destination.startsWith('/') && !resolvesInDist(destination)) continue;
  redirects.push({ source: bare, destination, status: rule.status });
}
redirects.sort((a, b) => Number(a.source.endsWith('/*')) - Number(b.source.endsWith('/*')));

// A redirect that lands on a missing page is a 404 Google reports against us
// (three catch-alls did exactly that in 2026-09). Every fixed Hive
// destination must be a page in the build; splat destinations depend on the
// request path and cannot be checked statically.
const deadDestinations = redirects
  .map(({ destination }) => destination.split('#')[0]!)
  .filter(
    destination =>
      destination.startsWith(`${PREFIX}/`) &&
      !destination.includes(':splat') &&
      !resolvesInDist(destination),
  );
if (deadDestinations.length > 0) {
  throw new Error(
    `Redirect destinations that are not pages in the build:\n${[...new Set(deadDestinations)].map(d => `  ${d}`).join('\n')}`,
  );
}

/**
 * Cloudflare switches to dynamic mode at the first `*` / `:placeholder`.
 * Insert Hive statics before the first wildcard (e.g. Mesh splats in
 * public/_redirects); append Hive wildcards after the last dynamic rule.
 * Re-runs replace these blocks instead of appending past Mesh wildcards
 * (which would put static Hive rules after the first splat and fail
 * postbuild:codegen).
 */
const START =
  '# Generated from website/src/hive/documentation/redirects.ts. Do not edit manually.';
const END = '# End of Hive generated redirects';
const START_DYNAMIC =
  '# Hive generated wildcard redirects (from website/src/hive/documentation/redirects.ts)';
const END_DYNAMIC = '# End of Hive generated wildcard redirects';

const isRule = (line: string) => line.trim() !== '' && !line.startsWith('#');
const isDynamic = (line: string) => /[*:]/.test(line.split(/\s+/)[0]!);

const hiveRules = redirects.map(
  ({ source, destination, status }) => `${source} ${destination} ${status}`,
);
const staticBlock = [START, ...hiveRules.filter(rule => !isDynamic(rule)), END];
const dynamicBlock = [START_DYNAMIC, ...hiveRules.filter(isDynamic), END_DYNAMIC];

const existing = await readFile(outputFile, 'utf8').catch(() => '');
const lines = existing.split('\n');

// Drop prior Hive blocks (new markers). Also drop the legacy single-MARKER
// append that ran through EOF so Mesh wildcards are not discarded on upgrade.
for (const [start, end] of [
  [START, END],
  [START_DYNAMIC, END_DYNAMIC],
] as const) {
  const from = lines.indexOf(start);
  const to = lines.indexOf(end);
  if (from !== -1 && to > from) lines.splice(from, to - from + 1);
}
const legacyStart = lines.indexOf(START);
if (legacyStart !== -1 && lines.indexOf(END) === -1) {
  lines.splice(legacyStart);
}

const firstDynamic = lines.findIndex(line => isRule(line) && isDynamic(line));
lines.splice(firstDynamic === -1 ? lines.length : firstDynamic, 0, ...staticBlock);
while (lines.length > 0 && lines[lines.length - 1]!.trim() === '') lines.pop();
lines.push(...dynamicBlock, '');

const ruleLines = lines.filter(isRule);
const firstDynamicIndex = ruleLines.findIndex(isDynamic);
const misplaced =
  firstDynamicIndex === -1 ? [] : ruleLines.slice(firstDynamicIndex).filter(l => !isDynamic(l));
if (misplaced.length > 0) {
  throw new Error(
    `_redirects has ${misplaced.length} static rule(s) after the first wildcard rule; Cloudflare would count them as dynamic and drop the file past 100:\n${misplaced.slice(0, 5).join('\n')}`,
  );
}

await mkdir(outputDirectory, { recursive: true });
await writeFile(outputFile, lines.join('\n'));

console.log(
  `Generated ${redirects.length} Hive redirects (${staticBlock.length - 2} static, ${dynamicBlock.length - 2} wildcard) in ${outputFile}`,
);