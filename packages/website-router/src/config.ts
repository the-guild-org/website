export type RewriteRecord = {
  rewrite: string;
  preserveSearch?: boolean;
  crisp?: { segments: string[] };
  sitemap?: boolean;
};
export type RedirectRecord = {
  redirect: string;
  status?: number;
  /** Append the rest of the request path (and its query) to the target. */
  preservePath?: boolean;
};
export type WebsiteRecord = RewriteRecord | RedirectRecord;

export const jsonConfig = {
  // Change if you wish to invalidate/drop all caches for all websites
  cacheStorageId: 101,
  publicDomain: 'the-guild.dev',
  clientToWorkerMaxAge: 60,
  cfFetchCacheTtl: 60,
  crispWebsiteId: 'af9adec5-ddfa-4db9-a4a3-25769daf2fc2',
  fallbackRoute: {
    rewrite: 'guild-dev-website.pages.dev',
    crisp: {
      segments: ['guild-website'],
    },
  } satisfies RewriteRecord,
  mappings: {
    // Rewrites
    '/graphql/shield': {
      redirect: 'https://github.com/maticzav/graphql-shield',
      status: 302,
    },
    '/graphql/hive/federation-gateway-audit': {
      rewrite: 'federation-gateway-compatibility.pages.dev',
      crisp: { segments: ['hive-website'] },
      sitemap: false,
    },
    '/graphql/hive/federation-gateway-performance': {
      rewrite: 'federation-gateway-benchmark.pages.dev',
      crisp: { segments: ['hive-website'] },
      sitemap: false,
    },
    '/graphql/hive/federation-playground': {
      rewrite: 'federation-playground.pages.dev',
      crisp: { segments: ['hive-website'] },
      sitemap: false,
    },
    // Permanent: Hive Gateway's docs are its home (a 302 kept the old URL alive).
    '/graphql/gateway': {
      redirect: 'https://the-guild.dev/graphql/hive/docs/gateway',
    },
    // feTS lives on its own domain, with the same paths. Serving a copy here
    // gave search engines two sites with the same pages.
    '/openapi/fets': {
      redirect: 'https://fets.dev',
      preservePath: true,
    },
    // GraphQL Mesh docs live on graphql-mesh.dev. Keep Guild menu presence via
    // link-out; this mapping stops duplicate /graphql/mesh pages on the-guild.dev.
    // More-specific Mesh paths must be listed before the /graphql/mesh prefix
    // match (Object.keys().find returns the first prefix match).
    '/graphql/mesh/v1/configuration': {
      redirect: 'https://graphql-mesh.dev/v1/getting-started',
    },
    '/graphql/mesh/v1/serve': {
      redirect: 'https://the-guild.dev/graphql/hive/docs/gateway',
      // Keep /v1/serve/<page> on the Gateway docs path (Pages splat already does).
      preservePath: true,
    },
    // Old directive-import URLs (`@link(url: ".../mesh/spec/v1.0")`) never had a
    // page on graphql-mesh.dev. Send the whole family to the spec site.
    '/graphql/mesh/spec': {
      redirect: 'https://specs.graphql-mesh.dev',
    },
    // Old Mesh docs path. The live page is /docs/guides/persisted-operations.
    '/graphql/mesh/docs/features/persisted-operations': {
      redirect: 'https://graphql-mesh.dev/docs/guides/persisted-operations',
    },
    // Live Guild Mesh partners URL already lands on the Hive partners page.
    '/graphql/mesh/partners': {
      redirect: 'https://the-guild.dev/graphql/hive/partners',
    },
    // Changelogs graphql-mesh.dev renamed: keeping the path would 404 there.
    '/graphql/mesh/changelogs/loaders/grpc': {
      redirect: 'https://graphql-mesh.dev/changelogs/omnigraph/grpc',
    },
    '/graphql/mesh/changelogs/loaders/mysql': {
      redirect: 'https://graphql-mesh.dev/changelogs/omnigraph/mysql',
    },
    '/graphql/mesh/changelogs/loaders/sqlite': {
      redirect: 'https://graphql-mesh.dev/changelogs/sqlite',
    },
    '/graphql/mesh/changelogs/transports/grpc': {
      redirect: 'https://graphql-mesh.dev/changelogs/transport-grpc',
    },
    '/graphql/mesh/changelogs/transports/mysql': {
      redirect: 'https://graphql-mesh.dev/changelogs/transport-mysql',
    },
    '/graphql/mesh/changelogs/transports/odata': {
      redirect: 'https://graphql-mesh.dev/changelogs/transport-odata',
    },
    '/graphql/mesh/changelogs/transports/rest': {
      redirect: 'https://graphql-mesh.dev/changelogs/transport-rest',
    },
    '/graphql/mesh/changelogs/transports/soap': {
      redirect: 'https://graphql-mesh.dev/changelogs/transport-soap',
    },
    '/graphql/mesh/changelogs/transports/sqlite': {
      redirect: 'https://graphql-mesh.dev/changelogs/transport-sqlite',
    },
    // Changelogs live on graphql-mesh.dev/changelogs/* — preservePath on
    // /graphql/mesh sends /graphql/mesh/changelogs/<pkg> there (no home soft-404).
    '/graphql/mesh': {
      redirect: 'https://graphql-mesh.dev',
      preservePath: true,
    },
    '/mesh': {
      redirect: 'https://graphql-mesh.dev',
    },
    '/api/mesh': {
      redirect: 'https://graphql-mesh.dev',
    },
    '/graphql/mesh-2': {
      redirect: 'https://graphql-mesh.dev',
    },
    '/heltin': {
      rewrite: 'heltin.pages.dev',
      crisp: {
        segments: ['heltin'],
      },
      sitemap: false, // TODO: change to true when we have docs
    },
    // Redirects
    // Pages removed in the 2026 redesign
    '/about-us': {
      redirect: 'https://the-guild.dev',
    },
    '/blog/tag': {
      redirect: 'https://the-guild.dev/blog',
    },
    // Blog posts that moved to the Hive blog
    '/blog/graphql-eslint-3.14': {
      redirect: 'https://the-guild.dev/graphql/hive/blog/graphql-eslint-3.14',
    },
    '/blog/state-of-graphql-gateways-in-2023': {
      redirect: 'https://the-guild.dev/graphql/hive/blog/state-of-graphql-gateways-in-2023',
    },
    '/blog/supercharge-your-subgraph-with-hive': {
      redirect: 'https://the-guild.dev/graphql/hive/blog/supercharge-your-subgraph-with-hive',
    },
    '/bob': {
      redirect: 'https://github.com/kamilkisiela/bob',
      status: 302,
    },
    '/fets': {
      redirect: 'https://fets.dev',
      status: 302,
    },
    '/chat': {
      redirect: 'https://go.crisp.chat/chat/embed/?website_id=af9adec5-ddfa-4db9-a4a3-25769daf2fc2',
      status: 302,
    },
    '/newsletter': {
      redirect: 'https://newsletter.the-guild.dev',
    },
    '/twitter': {
      redirect: 'https://twitter.com/TheGuildDev',
      status: 302,
    },
    '/discord': {
      redirect: 'https://discord.com/invite/xud7bH9',
      status: 302,
    },
    '/youtube': {
      redirect: 'https://youtube.com/watch?v=d_GBgH-L5c4&list=PLhCf3AUOg4PgQoY_A6xWDQ70yaNtPYtZd',
      status: 302,
    },
    '/linkedin': {
      redirect: 'https://linkedin.com/company/the-guild-software',
      status: 302,
    },
    '/stellate': {
      redirect: 'https://stellate.co?utm_source=theguild&utm_medium=redirect&utm_campaign=router',
      status: 302,
    },
  } satisfies Record<string, WebsiteRecord>,
};

export type InjectedJsonConfig = typeof jsonConfig;
