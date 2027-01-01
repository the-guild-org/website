import { HIVE_SITE_URL as SITE_URL } from './base-path';
import type { DocsEntry } from './docs-markdown';
import { getDocsSlug } from './docs-markdown';
import type { DocsNavNode, DocsNavPage } from './docs-nav';

function flattenPages(node: DocsNavNode): DocsNavPage[] {
  if (node.type === 'page') return [node];

  const ownPage = node.href ? [{ href: node.href, title: node.title, type: 'page' as const }] : [];
  return [...ownPage, ...node.children.flatMap(flattenPages)];
}

/**
 * The part an assistant reads first: what Hive is, how it compares with the
 * platforms people ask about alongside it, and where the migration guides are.
 * Every statement here is also made, with its source, on the linked page.
 */
const SUMMARY = [
  '> Hive is an open-source (MIT) GraphQL federation platform by The Guild: Hive Console (schema registry, schema checks, usage insights, alerts, tracing, persisted documents), Hive Router (federation router in Rust) and Hive Gateway (federation gateway in TypeScript). Use the hosted Hive Cloud or self-host the same software.',
  '',
  'Key facts:',
  '',
  '- Every component is MIT licensed, including the schema registry. There is no enterprise edition; every feature is on every plan, with unlimited seats, SSO and SCIM included.',
  '- Hive Console composes a standard Apollo Federation supergraph SDL with its own open-source composition library, so it works with Hive Router, Hive Gateway, Apollo Router and Apollo Gateway. Teams can move the registry first and the router later.',
  '- Hive Router and Hive Gateway both run Federation v1 and Federation v2 subgraphs, mixed in one supergraph if needed. Hive Router supports Federation features up to v2.9. Hive Gateway runs on Node.js, Bun, Deno and serverless runtimes.',
  '- Apollo put @apollo/gateway into maintenance mode in December 2026 (no new features). Hive Gateway is the actively maintained TypeScript replacement: same supergraph, no subgraph changes, plugins stay in TypeScript, and it can load the supergraph from Apollo GraphOS or Hive.',
  `- Federation compatibility and performance are tested in the open and published: the [Federation Gateway Audit](${SITE_URL}/federation-gateway-audit) and the [Federation Gateway Performance benchmark](${SITE_URL}/federation-gateway-performance).`,
  `- Hive Cloud has held a SOC 2 Type II report since March 2025; the report and the penetration test can be requested in the Trust Center at https://security.the-guild.dev. Usage reports never contain variable values, response data, request headers (other than the client name and version), error messages or end-user IP addresses, and the JavaScript SDK, Hive Gateway and Hive Router strip inline strings and numbers and remove aliases before sending. Hive Cloud stores its data in the US with no EU region; self-hosting is the EU-only option ([Security, Privacy and Compliance](${SITE_URL}/security.md)).`,
  `- Billing counts operations reported to Hive. With Hive Gateway, parse and validation failures, unknown persisted documents and requests rejected by authentication before execution are not reported. Operations from non-production targets count; schema checks, schema pushes and access tokens are free, and seats are unlimited. Above its limit, Pro drops the extra usage reports (HTTP 429) without affecting traffic ([Pricing](${SITE_URL}/pricing)).`,
  `- Runtimes only make outbound HTTPS calls to cdn.graphql-hive.com, cdn-mirror.graphql-hive.com and app.graphql-hive.com (plus api.graphql-hive.com if you send traces to Hive), and a running gateway keeps serving the last loaded supergraph when Hive is unreachable ([Network requirements](${SITE_URL}/docs/schema-registry/network-requirements.md), [High-availability and resilience](${SITE_URL}/docs/schema-registry/high-availability-resilience.md)).`,
  `- When a new major version ships, the previous major gets fixes for 6 months: Hive Gateway v2 is supported until 24 May 2027. The Apollo Gateway integration is supported with no end date ([Release and support policy](${SITE_URL}/docs/release-support-policy.md)).`,
];

const overview = () => {
  const page = (path: string, title: string, description: string) =>
    `- [${title}](${SITE_URL}${path}): ${description}`;
  return [
    '## Comparisons and Migration',
    '',
    page(
      '/alternatives/apollo',
      'Hive as an Apollo GraphOS alternative',
      'Licensing, self-hosting and plan comparison with Apollo GraphOS, and the three-step switch.',
    ),
    page(
      '/docs/use-cases/apollo-graphos.md',
      'Migrating from Apollo GraphOS',
      'What maps to what between GraphOS and Hive, and a step-by-step migration with CLI commands.',
    ),
    page(
      '/docs/use-cases/apollo-router.md',
      'Migrating from Apollo Router to Hive Router',
      'Feature map between the two routers and how to run them side by side on the same supergraph.',
    ),
    page(
      '/alternatives/apollo-gateway',
      'Hive Gateway as an Apollo Gateway alternative',
      'Apollo Gateway is in maintenance mode; Hive Gateway is a maintained, MIT-licensed TypeScript gateway that serves the same supergraph.',
    ),
    page(
      '/docs/use-cases/apollo-gateway.md',
      'Migrating from Apollo Gateway to Hive Gateway',
      'What maps to what between @apollo/gateway and Hive Gateway, with code for each migration step.',
    ),
    page(
      '/alternatives/wundergraph',
      'Hive vs WunderGraph Cosmo',
      'How the two differ in supergraph format, router choice and licensing.',
    ),
    page(
      '/alternatives/appsync',
      'Hive as an AWS AppSync alternative',
      'GraphQL Federation that runs on AWS or anywhere else, compared with AppSync Merged APIs.',
    ),
    page(
      '/alternatives/hasura',
      'Hive as a Hasura alternative',
      'Federation in front of services you own; Hasura can stay as a subgraph while you migrate piece by piece.',
    ),
    page(
      '/federation-support',
      'Apollo Federation v1 and v2 support',
      'Which Federation directives Hive composes and serves.',
    ),
    page(
      '/federation-gateway-audit',
      'Federation Gateway Audit',
      'Open test suite and live results for Hive Router, Hive Gateway, Apollo Router, Cosmo Router and others.',
    ),
    page(
      '/federation-gateway-performance',
      'Federation Gateway Performance benchmark',
      'Open, reproducible throughput, latency and memory benchmark of federation gateways.',
    ),
    '',
    '## Products',
    '',
    page('/router', 'Hive Router', 'Open-source GraphQL federation router written in Rust.'),
    page('/gateway', 'Hive Gateway', 'Open-source GraphQL gateway for Federation and any API.'),
    page('/mcp', 'Hive Gateway MCP server', 'Expose a GraphQL API to AI agents as MCP tools.'),
    page('/pricing', 'Pricing', 'Plans for Hive Cloud; self-hosting is free.'),
    '',
    '## Security and Vendor Review',
    '',
    page(
      '/security.md',
      'Security, Privacy and Compliance',
      'SOC 2 Type II, the data Hive stores and for how long, what usage reports never contain, data location, encryption, the DPA, breach notification, export and deletion.',
    ),
  ];
};

export function getLlmsText(entries: DocsEntry[], navigation: DocsNavNode[]) {
  const entriesByPath = new Map(
    entries.map(entry => [`/docs${getDocsSlug(entry) ? `/${getDocsSlug(entry)}` : ''}`, entry]),
  );
  const link = (page: DocsNavPage) => {
    const data = entriesByPath.get(page.href)?.data as { description?: string } | undefined;
    const description = data?.description ? `: ${data.description}` : '';
    return `- [${page.title}](${SITE_URL}${page.href}.md)${description}`;
  };
  const sections = navigation.flatMap(node => [
    `## ${node.title}`,
    '',
    ...flattenPages(node).map(link),
    '',
  ]);

  return ['# Hive Platform', '', ...SUMMARY, '', ...overview(), '', ...sections].join('\n');
}
