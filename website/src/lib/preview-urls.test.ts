import { expect, test } from 'vitest';
import {
  pageForSourceFile,
  parseNameStatus,
  previewPages,
  previewPagesMarkdown,
} from './preview-urls';

const ORIGIN = 'https://pr-1.example.pages.dev';
const allBuilt = () => true;

test('git name-status output is parsed into file changes', () => {
  expect(parseNameStatus('A\0website/src/pages/a.astro\0M\0website/src/pages/b c.astro\0')).toEqual(
    [
      { status: 'A', file: 'website/src/pages/a.astro' },
      { status: 'M', file: 'website/src/pages/b c.astro' },
    ],
  );
  expect(parseNameStatus('')).toEqual([]);
});

test.each([
  ['website/src/pages/index.astro', '/'],
  ['website/src/pages/logos.astro', '/logos'],
  ['website/src/pages/graphql/hive/federation.astro', '/graphql/hive/federation'],
  ['website/src/pages/graphql/hive/case-studies/index.astro', '/graphql/hive/case-studies'],
  ['website/src/content/blog/nextra-2.mdx', '/blog/nextra-2'],
  ['website/src/content/blog/nextra-3/index.mdx', '/blog/nextra-3'],
  ['website/src/hive/documentation/content/docs/index.mdx', '/graphql/hive/docs'],
  [
    'website/src/hive/documentation/content/docs/schema-registry/self-hosting/get-started.mdx',
    '/graphql/hive/docs/schema-registry/self-hosting/get-started',
  ],
  ['website/src/hive/documentation/content/docs/gateway/index.mdx', '/graphql/hive/docs/gateway'],
  [
    'website/src/hive/documentation/content/blog/accounts.js-1.0-rc/index.mdx',
    '/graphql/hive/blog/accounts.js-1.0-rc',
  ],
  [
    'website/src/hive/documentation/content/case-studies/buffer.mdx',
    '/graphql/hive/case-studies/buffer',
  ],
  [
    'website/src/hive/documentation/content/product-updates/2026-01-01-thing/index.mdx',
    '/graphql/hive/product-updates/2026-01-01-thing',
  ],
  // Only docs serves a root index at the section root; elsewhere that is the listing page.
  ['website/src/hive/documentation/content/blog/index.mdx', '/graphql/hive/blog/index'],
  ['website/src/content/blog/index.mdx', '/blog/index'],
  ['website/src/content/blog/_note.mdx', '/blog/_note'],
  // The Guild blog's ids are slugified; Hive's keep the file name.
  ['website/src/content/blog/Some Post.v2.mdx', '/blog/some-postv2'],
  ['website/src/content/blog/GraphQL_Tips/index.mdx', '/blog/graphql_tips'],
])('%s is the page %s', (file, page) => {
  expect(pageForSourceFile(file)).toBe(page);
});

test.each([
  'website/src/pages/blog/[...id].astro',
  'website/src/pages/feed.xml.ts',
  'website/src/hive/components/SiteNavigation.astro',
  'website/src/content/blog/_drafts/post.mdx',
  'website/src/content/blog/nextra-3/first-pr.png',
  'website/src/hive/documentation/content/case-studies/sound-xyz.webp',
  'website/src/hive/README.md',
  'website/astro.config.mjs',
  '.github/workflows/ci.yaml',
])('%s is not a page on its own', file => {
  expect(pageForSourceFile(file)).toBeUndefined();
});

test('added files are new pages, modified ones changed, the rest is counted', () => {
  expect(
    previewPages(
      [
        { status: 'M', file: 'website/src/pages/graphql/hive/federation.astro' },
        { status: 'A', file: 'website/src/pages/graphql/hive/alternatives/apollo.astro' },
        { status: 'A', file: 'website/src/hive/components/Section.astro' },
        { status: 'M', file: 'website/src/hive/components/SiteNavigation.astro' },
        { status: 'D', file: 'website/src/pages/graphql/hive/gone.astro' },
        { status: 'M', file: 'website/src/lib/indexnow.test.ts' },
        { status: 'M', file: '.github/workflows/ci.yaml' },
      ],
      allBuilt,
    ),
  ).toEqual({
    added: ['/graphql/hive/alternatives/apollo'],
    changed: ['/graphql/hive/federation'],
    otherSourceFiles: 2,
  });
});

test('a page missing from the build output is not linked', () => {
  expect(
    previewPages([{ status: 'A', file: 'website/src/content/blog/Some Post.mdx' }], () => false),
  ).toEqual({ added: [], changed: [], otherSourceFiles: 1 });
});

test('the comment section links every page on the preview deployment', () => {
  expect(
    previewPagesMarkdown({ added: ['/a b'], changed: ['/', '/c'], otherSourceFiles: 2 }, ORIGIN),
  ).toBe(
    [
      '**New pages (1)**',
      '',
      `- [\`/a b\`](${ORIGIN}/a%20b)`,
      '',
      '**Changed pages (2)**',
      '',
      `- [\`/\`](${ORIGIN}/)`,
      `- [\`/c\`](${ORIGIN}/c)`,
      '',
      '2 other files under `website/src` changed (components, layouts, assets...) and may affect pages not listed here.',
    ].join('\n'),
  );
});

test('nothing to say when no source file changed', () => {
  expect(previewPagesMarkdown({ added: [], changed: [], otherSourceFiles: 0 }, ORIGIN)).toBe('');
  expect(previewPagesMarkdown({ added: [], changed: [], otherSourceFiles: 1 }, ORIGIN)).toBe(
    '1 file under `website/src` changed (components, layouts, assets...) and may affect pages not listed here.',
  );
});

test('a long list is folded, and capped to fit a comment', () => {
  const pages = Array.from({ length: 200 }, (_, i) => `/p${String(i).padStart(3, '0')}`);
  const markdown = previewPagesMarkdown({ added: pages, changed: [], otherSourceFiles: 0 }, ORIGIN);
  expect(markdown).toContain('**New pages (200)**');
  expect(markdown).toContain('<details><summary>130 more</summary>');
  expect(markdown).toContain('…and 50 more not listed.');
  expect(markdown.indexOf('/p019')).toBeLessThan(markdown.indexOf('<details>'));
  expect(markdown.indexOf('/p020')).toBeGreaterThan(markdown.indexOf('<details>'));
  expect(markdown).not.toContain('/p150');
});

test('a page both added and modified is listed once, as new', () => {
  expect(
    previewPages(
      [
        { status: 'M', file: 'website/src/content/blog/post/index.mdx' },
        { status: 'A', file: 'website/src/content/blog/post.mdx' },
      ],
      allBuilt,
    ),
  ).toEqual({ added: ['/blog/post'], changed: [], otherSourceFiles: 0 });
});

test('characters that would break a link are encoded', () => {
  expect(
    previewPagesMarkdown(
      { added: ['/docs/c#-guide (v2)?'], changed: [], otherSourceFiles: 0 },
      ORIGIN,
    ),
  ).toContain(`- [\`/docs/c#-guide (v2)?\`](${ORIGIN}/docs/c%23-guide%20%28v2%29%3F)`);
});

test('links are dropped before the comment grows past its size limit', () => {
  const long = (prefix: string) =>
    Array.from({ length: 150 }, (_, i) => `/${prefix}${i}/${'x'.repeat(200)}`);
  const some = previewPagesMarkdown(
    { added: long('a'), changed: long('c'), otherSourceFiles: 0 },
    ORIGIN,
  );
  expect(some.length).toBeLessThan(60_000);
  expect(some).toContain('…and 130 more not listed.');
  expect(some).not.toContain('<details>');

  const huge = Array.from({ length: 40 }, (_, i) => `/${i}/${'x'.repeat(2000)}`);
  expect(previewPagesMarkdown({ added: huge, changed: [], otherSourceFiles: 3 }, ORIGIN)).toBe(
    [
      '**New pages (40)**',
      '',
      'Too many to list.',
      '',
      '3 other files under `website/src` changed (components, layouts, assets...) and may affect pages not listed here.',
    ].join('\n'),
  );
});

test('a deleted shared file is counted, a deleted page is neither linked nor counted', () => {
  expect(
    previewPages(
      [
        { status: 'D', file: 'website/src/hive/components/Section.astro' },
        { status: 'D', file: 'website/src/content/blog/old-post.mdx' },
        { status: 'D', file: 'website/src/lib/indexnow.test.ts' },
      ],
      allBuilt,
    ),
  ).toEqual({ added: [], changed: [], otherSourceFiles: 1 });
});
