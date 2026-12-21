/// <reference types="node" />

import { equal } from 'node:assert/strict';
import { test } from 'node:test';
import { jsonConfig } from './config';
import { shouldHandleFavicon } from './favicon/handler';
import { shouldHandleFeed } from './feed/handler';
import { shouldHandleRobotsTxt } from './robots/handler';
import {
  buildUpstreamUrl,
  canonicalizeUrl,
  isLeakedRouteTemplate,
  markdownTwinCanonical,
  redirectTarget,
  withMarkdownCanonical,
} from './routing';

test('preservePath redirects keep the rest of the path and the query', () => {
  const record = { redirect: 'https://fets.dev', preservePath: true };
  const target = (url: string) => redirectTarget(record, new URL(url), '/openapi/fets');

  equal(target('https://the-guild.dev/openapi/fets'), 'https://fets.dev/');
  equal(
    target('https://the-guild.dev/openapi/fets/server/quick-start?x=1'),
    'https://fets.dev/server/quick-start?x=1',
  );
  equal(
    redirectTarget(
      { redirect: 'https://the-guild.dev' },
      new URL('https://the-guild.dev/about-us/x'),
      '/about-us',
    ),
    'https://the-guild.dev',
  );
});

test('Mesh preservePath redirects mirror the feTS pattern onto graphql-mesh.dev', () => {
  const record = { redirect: 'https://graphql-mesh.dev', preservePath: true };
  const target = (url: string) => redirectTarget(record, new URL(url), '/graphql/mesh');

  equal(target('https://the-guild.dev/graphql/mesh'), 'https://graphql-mesh.dev/');
  equal(
    target('https://the-guild.dev/graphql/mesh/v1/getting-started?x=1'),
    'https://graphql-mesh.dev/v1/getting-started?x=1',
  );
  equal(
    redirectTarget(
      { redirect: 'https://graphql-mesh.dev' },
      new URL('https://the-guild.dev/mesh'),
      '/mesh',
    ),
    'https://graphql-mesh.dev',
  );
});

test('Mesh legacy Guild mappings keep their specific destinations', () => {
  equal(
    redirectTarget(
      { redirect: 'https://graphql-mesh.dev/v1/getting-started' },
      new URL('https://the-guild.dev/graphql/mesh/v1/configuration'),
      '/graphql/mesh/v1/configuration',
    ),
    'https://graphql-mesh.dev/v1/getting-started',
  );
  equal(
    redirectTarget(
      { redirect: 'https://the-guild.dev/graphql/hive/docs/gateway' },
      new URL('https://the-guild.dev/graphql/mesh/v1/serve'),
      '/graphql/mesh/v1/serve',
    ),
    'https://the-guild.dev/graphql/hive/docs/gateway',
  );
  equal(
    redirectTarget(
      { redirect: 'https://the-guild.dev/graphql/hive/docs/gateway', preservePath: true },
      new URL('https://the-guild.dev/graphql/mesh/v1/serve/subscriptions'),
      '/graphql/mesh/v1/serve',
    ),
    'https://the-guild.dev/graphql/hive/docs/gateway/subscriptions',
  );
  equal(
    redirectTarget(
      { redirect: 'https://specs.graphql-mesh.dev' },
      new URL('https://the-guild.dev/graphql/mesh/spec/v1.0'),
      '/graphql/mesh/spec',
    ),
    'https://specs.graphql-mesh.dev',
  );
  equal(
    redirectTarget(
      { redirect: 'https://graphql-mesh.dev/docs/guides/persisted-operations' },
      new URL('https://the-guild.dev/graphql/mesh/docs/features/persisted-operations'),
      '/graphql/mesh/docs/features/persisted-operations',
    ),
    'https://graphql-mesh.dev/docs/guides/persisted-operations',
  );
  equal(
    redirectTarget(
      { redirect: 'https://the-guild.dev/graphql/hive/partners' },
      new URL('https://the-guild.dev/graphql/mesh/partners'),
      '/graphql/mesh/partners',
    ),
    'https://the-guild.dev/graphql/hive/partners',
  );
});

test('Mesh changelogs preservePath to graphql-mesh.dev/changelogs (no home soft-404)', () => {
  const record = { redirect: 'https://graphql-mesh.dev', preservePath: true };
  equal(
    redirectTarget(
      record,
      new URL('https://the-guild.dev/graphql/mesh/changelogs/compose-cli'),
      '/graphql/mesh',
    ),
    'https://graphql-mesh.dev/changelogs/compose-cli',
  );
  equal(
    redirectTarget(
      record,
      new URL('https://the-guild.dev/graphql/mesh/changelog'),
      '/graphql/mesh',
    ),
    'https://graphql-mesh.dev/changelog',
  );
});

test('preserveSearch keeps the original query string', () => {
  const upstreamUrl = buildUpstreamUrl({
    request: new Request(
      'https://the-guild.dev/graphql/hive/_serverFn/test?payload=%7B%22foo%22%3A1%7D',
    ),
    record: {
      preserveSearch: true,
      rewrite: 'hive-platform-docs.theguild.workers.dev',
    },
    upstreamPath: '/_serverFn/test',
  });

  equal(
    upstreamUrl.toString(),
    'https://hive-platform-docs.theguild.workers.dev/_serverFn/test?payload=%7B%22foo%22%3A1%7D',
  );
});

test('default rewrite behavior still drops search params', () => {
  const upstreamUrl = buildUpstreamUrl({
    request: new Request(
      'https://the-guild.dev/graphql/hive/_serverFn/test?payload=%7B%22foo%22%3A1%7D',
    ),
    record: {
      rewrite: 'hive-platform-docs.theguild.workers.dev',
    },
    upstreamPath: '/_serverFn/test',
  });

  equal(upstreamUrl.toString(), 'https://hive-platform-docs.theguild.workers.dev/_serverFn/test');
});

test('leaked route templates are recognised', () => {
  equal(isLeakedRouteTemplate('/_landing/blog/$/blog/some-post'), true);
  equal(isLeakedRouteTemplate('/docs/$/docs/gateway'), true);
  equal(isLeakedRouteTemplate('/blog/$'), true);
  equal(isLeakedRouteTemplate('/graphql/hive/docs/gateway'), false);
  equal(isLeakedRouteTemplate('/blog/price-of-graphql'), false);
  equal(isLeakedRouteTemplate('/'), false);
});

test('canonicalizeUrl strips www and trailing slashes in one hop', () => {
  equal(canonicalizeUrl(new URL('https://the-guild.dev/docs')), null);
  equal(canonicalizeUrl(new URL('https://the-guild.dev/')), null);
  equal(canonicalizeUrl(new URL('https://the-guild.dev/docs/')), 'https://the-guild.dev/docs');
  equal(canonicalizeUrl(new URL('https://www.the-guild.dev/docs/')), 'https://the-guild.dev/docs');
  equal(
    canonicalizeUrl(new URL('https://the-guild.dev/docs/?utm=x')),
    'https://the-guild.dev/docs?utm=x',
  );
  equal(canonicalizeUrl(new URL('https://www.the-guild.dev/')), 'https://the-guild.dev/');
});

test('special-route predicates anchor on path segments', () => {
  equal(shouldHandleRobotsTxt(new URL('https://x.dev/graphql/hive/robots.txt')), true);
  equal(shouldHandleRobotsTxt(new URL('https://x.dev/robots.txt')), false);
  equal(shouldHandleRobotsTxt(new URL('https://x.dev/foorobots.txt')), false);
  equal(shouldHandleFavicon(new URL('https://x.dev/graphql/yoga/favicon.ico')), true);
  equal(shouldHandleFavicon(new URL('https://x.dev/my-favicon.ico')), false);
  equal(shouldHandleFeed(new URL('https://x.dev/graphql/codegen/feed')), true);
  equal(shouldHandleFeed(new URL('https://x.dev/myfeed')), false);
});

test('Markdown twins point at their HTML page', () => {
  const md = 'text/markdown; charset=utf-8';
  equal(
    markdownTwinCanonical('https://the-guild.dev/graphql/scalars/docs/usage.md', md),
    'https://the-guild.dev/graphql/scalars/docs/usage',
  );
  equal(
    markdownTwinCanonical('https://the-guild.dev/graphql/hive/docs.md?ref=x', 'Text/Markdown'),
    'https://the-guild.dev/graphql/hive/docs',
  );
  equal(markdownTwinCanonical('https://the-guild.dev/graphql/hive/llms.txt', md), null);
  equal(markdownTwinCanonical('https://the-guild.dev/a.md', 'text/html; charset=utf-8'), null);
  equal(markdownTwinCanonical('https://the-guild.dev/a.md', null), null);
});

test('the canonical header is added per request, not to the shared response', () => {
  const md = { 'content-type': 'text/markdown; charset=utf-8' };
  const cached = new Response('# Usage', { headers: md });

  const lower = withMarkdownCanonical(cached, 'https://the-guild.dev/docs/usage.md');
  equal(lower.headers.get('link'), '<https://the-guild.dev/docs/usage>; rel="canonical"');
  equal(cached.headers.get('link'), null);

  const retried = withMarkdownCanonical(
    new Response('# Usage', { headers: md }),
    'https://the-guild.dev/Docs/usage.md',
    true,
  );
  equal(retried.headers.get('link'), '<https://the-guild.dev/docs/usage>; rel="canonical"');

  const notFound = new Response('', { status: 404, headers: md });
  equal(withMarkdownCanonical(notFound, 'https://the-guild.dev/a.md'), notFound);
  const html = new Response('', { headers: { 'content-type': 'text/html' } });
  equal(withMarkdownCanonical(html, 'https://the-guild.dev/a.md'), html);
});

test('renamed Mesh changelogs match their own mapping before the /graphql/mesh prefix', () => {
  const mappings = jsonConfig.mappings as Record<
    string,
    { redirect?: string; preservePath?: boolean }
  >;
  const resolve = (pathname: string) => {
    const url = new URL(`https://the-guild.dev${pathname}`);
    const parts = url.pathname.split('/');
    const match = Object.keys(mappings).find(path =>
      path.split('/').every((part, index) => parts[index] === part),
    )!;
    return redirectTarget(mappings[match] as { redirect: string }, url, match);
  };

  equal(
    resolve('/graphql/mesh/changelogs/loaders/grpc'),
    'https://graphql-mesh.dev/changelogs/omnigraph/grpc',
  );
  equal(
    resolve('/graphql/mesh/changelogs/loaders/sqlite'),
    'https://graphql-mesh.dev/changelogs/sqlite',
  );
  equal(
    resolve('/graphql/mesh/changelogs/transports/rest'),
    'https://graphql-mesh.dev/changelogs/transport-rest',
  );
  // Changelogs that kept their path still go through the prefix rule.
  equal(
    resolve('/graphql/mesh/changelogs/compose-cli'),
    'https://graphql-mesh.dev/changelogs/compose-cli',
  );
});
