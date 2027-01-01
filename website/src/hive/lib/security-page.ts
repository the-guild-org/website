import { HIVE_SITE_URL } from './base-path';

/**
 * Content of /graphql/hive/security, written once as Markdown so the HTML page
 * and its Markdown twin (/graphql/hive/security.md, also in llms.txt and
 * llms-full.txt) cannot drift apart.
 *
 * Links are root-relative to the Hive site (/docs/..., /pricing). The page
 * prefixes them with the mount path; the Markdown twin makes them absolute.
 *
 * Statements were checked in January 2027 against the SLA, the Terms of Use, the
 * public policies in the Trust Center and the source code, and by reading real
 * usage reports from Hive Gateway 3.0 and Hive Router 0.6. Facts that cite a DPA
 * section were checked against the EU/UK and US templates of June 2026, which
 * share the same sections 1 to 13. Re-check before changing a fact, and never
 * add customer names, volumes or prices quoted to a customer.
 */

export const SECURITY_TITLE = 'Security, Privacy and Compliance';

export const SECURITY_DESCRIPTION =
  'What data Hive Cloud stores and for how long, plus SOC 2 Type II, encryption, data location, DPA, breach notice, export and deletion for your vendor review.';

const TRUST_CENTER = 'https://security.the-guild.dev/';
const SUBPROCESSORS = 'https://security.the-guild.dev/subprocessors';
const CSA_STAR =
  'https://cloudsecurityalliance.org/star/registry/software-products-guild-ltd-the-guild/services/graphql-hive';
const QUESTIONNAIRE_EMAIL = 'contact@the-guild.dev';

export const SECURITY_MARKDOWN = `
This page answers the questions security, privacy and procurement teams ask when they review Hive
Cloud, the hosted service at [app.graphql-hive.com](https://app.graphql-hive.com). If you
[self-host Hive](/docs/schema-registry/self-hosting/get-started), it runs in your own
infrastructure under your own controls, and most of this page does not apply.

## Certifications and the Trust Center

- **SOC 2 Type II**: Hive Cloud has held a SOC 2 Type II report since March 2025.
- **CSA STAR**: we published a self-assessment in the [CSA STAR registry](${CSA_STAR}) in October
  2022. The SOC 2 Type II report is newer and independently audited, so use that one.
- **ISO 27001**: we do not hold an ISO 27001 certificate.

In our [Trust Center](${TRUST_CENTER}) you can read most of our security policies, including the
Incident Response Plan, without asking us. You can request the SOC 2 Type II report, the Hive
penetration test and the EU/UK Data Processing Agreement (DPA) there.

## What data Hive stores

| Data | What it holds | Kept for |
| --- | --- | --- |
| Accounts | Email address, display name and sign-in method of your Console users | Until the account is deleted |
| Organization | Projects, targets, members, roles, access tokens and alert channels | Until you delete them |
| Billing, if you pay by card | Your billing email address. Stripe collects and keeps your card and billing address, and full card numbers never reach Hive | Until you delete the organization |
| Schemas and schema history | Every schema version you publish, with service names and URLs | While the target exists |
| Schema checks | The checked schema, the changes found, the author and the commit | The same time as usage reports |
| Usage reports | See [the next section](#what-a-usage-report-contains) | 7 days on Hobby, 90 days on Pro, 1 year or more on Enterprise |
| [App deployments](/docs/schema-registry/app-deployments) | The persisted documents you upload, exactly as you upload them | No fixed period. The CDN stops serving a deployment when you retire it |
| [Laboratory](/docs/schema-registry/laboratory) | The operations your team saves, with their variables and headers, and each target's [preflight script](/docs/schema-registry/laboratory/preflight-scripts) | Until you remove them |
| [Metric alert](/docs/schema-registry/metric-alerts) activity | Alert state changes and deliveries | 7 days on Hobby and Pro, 30 days on Enterprise |
| [Audit log](/docs/schema-registry/management/audit-logs) | Who did what in your organization, with the IP address and user agent of your Console users | 1 year |
| [Traces](/docs/other-integrations/opentelemetry) (preview, off by default) | The spans your gateway sends. They can hold the full operation text, the request URL and the client's IP address | 1 year |

On Enterprise, we can set a shorter usage retention for your organization. Usage retention also
sets how far back [traffic-based breaking-change detection](/docs/schema-registry/management/targets)
can look.

## What a usage report contains

Your gateway or server reports the operations it serves to Hive. For each operation, a report holds:

- the operation document (normalized, see the next section) and its name
- the schema coordinates it used, such as \`Query.user\`
- the client name and version, if your clients send them
- a timestamp, the duration, a success flag and the number of errors
- the hash of the persisted document, if the operation used one

If you turn on field-level metrics (\`fieldLevelMetricsEnabled\`, off by default), a report also lists
each subgraph request: the subgraph name, the duration, the HTTP status, how many times each field
was returned, and the field coordinate and error code of each error.

A usage report never contains:

- variable values or response data
- request headers, other than the client name and version
- error messages
- the IP addresses of your API's users

## Redaction before data leaves your network

Before they send a usage report, our JavaScript SDK, Hive Gateway and Hive Router normalize every
operation: inline strings become empty, inline numbers become \`0\` and aliases are removed. This is
on by default and cannot be turned off, so a value written inline in a query, such as an email
address in a filter, never reaches Hive in a usage report. Booleans, enum values and nulls are kept,
since they describe the query rather than your data.

The code is open source: the
[JavaScript usage collector](https://github.com/graphql-hive/console/blob/main/packages/libraries/core/src/client/usage.ts)
and the
[Hive Router usage agent](https://github.com/graphql-hive/router/blob/main/lib/hive-console-sdk/src/agent/utils.rs).

## Where data is stored

- Hive Cloud stores its data in the United States, on Microsoft Azure, Amazon Web Services and
  ClickHouse Cloud. We do not offer an EU region today.
- The schema registry CDN runs on Cloudflare's global network, with a full replica on AWS
  CloudFront ([high-availability CDN](/docs/schema-registry/high-availability-cdn)).
- Transfers of personal data from the EEA and the UK are covered by the Standard Contractual
  Clauses and, for the UK, its international data transfer addendum. The DPA incorporates both
  (section 7).
- Engineers who can access production customer data work from Israel, which has an EU adequacy
  decision, from the EU and from the US.
- If your data must stay in the EU, self-host Hive Console. It is the same software as Hive Cloud,
  MIT licensed and free. We also offer a supported self-hosted Console under a professional
  services agreement; [talk to us](https://the-guild.dev/#talk-to-an-engineer) about scope and
  price.

## Encryption and access to your data

- **In transit**: TLS 1.3 preferred, TLS 1.2 minimum. The app and the API also enforce HSTS and sit
  behind Cloudflare's web application firewall.
- **At rest**: databases, logs and backups are encrypted with AES-256, using cloud-managed keys that
  rotate automatically.
- **Our access**: access to production requires multi-factor authentication, and we review access
  rights every quarter. Only named, trained engineers get temporary direct access to production data,
  only when a support case needs it, and only from approved devices. Our SOC 2 Type II audit covers
  these controls.
- **Access logs**: we do not export our internal access logs. The SOC 2 report covers these
  controls, and once a year you can request evidence of our compliance with the DPA (section 12).

## Access control for your organization

Every plan, Hobby included, has:

- Single sign-on through any OpenID Connect provider, such as Okta or Microsoft Entra ID
  ([OIDC setup](/docs/schema-registry/management/sso-oidc-provider)). Hive uses OIDC, not SAML.
- [SCIM provisioning](/docs/schema-registry/management/scim-provisioning) of users and groups.
- [Roles and permissions](/docs/schema-registry/management/members-roles-permissions) down to a
  single project or target, and [access tokens](/docs/schema-registry/management/access-tokens)
  scoped the same way. Tokens are not seats, and seats are unlimited.
- [Audit logs](/docs/schema-registry/management/audit-logs) of your organization's actions, kept
  for one year. Export them as CSV, or read them into your SIEM through the
  [audit log API](/docs/api-reference/audit-log-api).

## Availability and resilience

- The schema registry CDN targets 100% uptime on every plan. Usage reporting and the dashboard
  target 99.95% uptime on Enterprise ([pricing](/pricing)).
- A running gateway keeps serving traffic when Hive Console or the CDN is unreachable. It keeps the
  last supergraph it loaded and drops usage reports until Hive is back. See
  [High-Availability and Resilience](/docs/schema-registry/high-availability-resilience) for each
  runtime, and for starting a gateway when the CDN is down.
- Your runtime only makes outbound HTTPS calls to Hive, and Hive never connects to it
  ([network requirements](/docs/schema-registry/network-requirements)). Optional features, such as
  webhooks, call an endpoint you choose
  ([outgoing requests](/docs/schema-registry/outgoing-requests)).
- Our [standard SLA](https://the-guild.dev/graphql/hive/sla.pdf) defines support response times on
  paid plans: 09:00–17:00 CET on business days, plus 24/7 for critical problems. It has no service
  credits; uptime terms and credits are agreed in Enterprise contracts.
- Which runtime versions get fixes, and for how long:
  [Release and support policy](/docs/release-support-policy).

## Data Processing Agreement

- **When you need it**: our [Terms of Use](https://the-guild.dev/graphql/hive/terms-of-use.pdf) do
  not allow personal data in the content you upload unless we have signed a DPA with you. Request
  the DPA in the [Trust Center](${TRUST_CENTER}). On Enterprise, we can agree a custom one.
- **Our role**: for the customer personal data processed in Hive, The Guild acts as your
  processor and follows your documented instructions (DPA section 2). Our
  [privacy policy](/privacy-policy) covers the data we control ourselves, such as our website.
- **Subprocessors**: our public list is in the [Trust Center](${SUBPROCESSORS}). We notify you of
  each new subprocessor, and you then have 14 days to object in writing (DPA section 6).
- **Breach notification**: we notify you without undue delay after we become aware of a personal
  data breach that affects your data (DPA section 9). The notice gives you what you need for your
  own reporting duties: what happened, the data affected and the measures taken.
- **Data-subject requests**: we assist you under DPA section 8. Usage reports are designed to hold no
  personal data: no variables, headers or end-user IP addresses, and inline strings and numbers are
  stripped. For your Console users, we delete their account data on request.

## Export and deletion

- **Export**: schemas through the [Hive CLI](/docs/api-reference/cli) and the CDN, usage
  statistics through the [GraphQL API](/docs/api-reference/graphql-api), and audit logs as CSV or
  through the [audit log API](/docs/api-reference/audit-log-api).
- **Deletion on request**: within 7 business days.
- **Deleting an organization** deletes its projects, schemas and settings
  ([organizations](/docs/schema-registry/management/organizations)). Usage reports, traces and audit
  logs are never kept longer than the periods above. If you need them deleted sooner, ask us.
- **At the end of a contract**: you choose whether we delete or return the personal data we process
  for you (DPA section 11). Ask for a copy of your content within 30 days
  ([Terms of Use](https://the-guild.dev/graphql/hive/terms-of-use.pdf), section 13.5). Our Data
  Management Policy, public in the [Trust Center](${TRUST_CENTER}), has us delete customer accounts
  and data within 60 days.

## Running a vendor review

1. Read this page, the [pricing page](/pricing) and the policies in the
   [Trust Center](${TRUST_CENTER}).
2. Request the SOC 2 Type II report, the penetration test and the DPA in the Trust Center.
3. Send your security questionnaire to [${QUESTIONNAIRE_EMAIL}](mailto:${QUESTIONNAIRE_EMAIL}).
4. [Talk to an engineer](https://the-guild.dev/#talk-to-an-engineer) about your architecture,
   volume and contract.

### Where each document lives

| Document | Where |
| --- | --- |
| SOC 2 Type II report | [Trust Center](${TRUST_CENTER}), on request |
| Penetration test | [Trust Center](${TRUST_CENTER}), on request |
| EU/UK DPA, with Standard Contractual Clauses | [Trust Center](${TRUST_CENTER}), on request |
| Subprocessors | [Trust Center](${SUBPROCESSORS}), public |
| Incident Response Plan and security policies | [Trust Center](${TRUST_CENTER}), most of them public |
| Standard SLA | [sla.pdf](https://the-guild.dev/graphql/hive/sla.pdf) |
| Terms of Use | [terms-of-use.pdf](https://the-guild.dev/graphql/hive/terms-of-use.pdf) |
| Privacy Policy | [Privacy Policy](/privacy-policy) |
| Hosts and ports your runtime calls | [Network requirements](/docs/schema-registry/network-requirements) |
| Requests Hive sends to you | [Outgoing requests](/docs/schema-registry/outgoing-requests) |
| Version support | [Release and support policy](/docs/release-support-policy) |
`.trim();

/** Question and Markdown answer. Rendered as FAQPage microdata on the page. */
export const SECURITY_FAQS: [string, string][] = [
  [
    'Is Hive SOC 2 Type II compliant?',
    `Yes. Hive Cloud has held a SOC 2 Type II report since March 2025. You can request the report and our penetration test in the [Trust Center](${TRUST_CENTER}).`,
  ],
  ['Do you hold ISO 27001?', 'No. Our independent security audit is SOC 2 Type II.'],
  [
    'Does Hive receive our variables, headers or response data?',
    'Not in usage reports. They never contain variable values, response data, error messages, the IP addresses of your API users or request headers other than the client name and version. Inline strings and numbers are stripped and aliases removed before a report leaves your network. Two optional features can store more: operations your team saves in the Laboratory keep their variables and headers, and traces, if you turn them on, can hold the full operation text, the request URL and the client IP address.',
  ],
  [
    'Where is Hive Cloud data stored? Is there an EU region?',
    'In the United States, on Microsoft Azure, AWS and ClickHouse Cloud. There is no EU region today. Transfers from the EEA and the UK are covered by the Standard Contractual Clauses in our DPA. If your data must stay in the EU, self-host Hive Console: it is the same software, MIT licensed.',
  ],
  [
    'Is The Guild a processor or a controller?',
    'For the customer personal data processed in Hive, we act as your processor under the DPA. Our privacy policy covers only the data we control ourselves, such as our website.',
  ],
  [
    'How quickly will you notify us of a data breach?',
    'Without undue delay after we become aware of a personal data breach that affects your data (section 9 of our DPA). The notice gives you what you need for your own reporting duties: what happened, the data affected and the measures taken.',
  ],
  [
    'Who at The Guild can access our data?',
    'Only named, trained engineers, temporarily, when a support case needs it, and only from approved devices. They work from Israel (which has an EU adequacy decision), the EU and the US. Our SOC 2 Type II audit covers these controls.',
  ],
  [
    'Does Hive support SAML single sign-on?',
    'Hive uses OpenID Connect, not SAML. Any OIDC provider works, including Okta and Microsoft Entra ID. Single sign-on, SCIM provisioning, roles and audit logs are on every plan.',
  ],
  [
    'How do we export or delete our data?',
    'Export schemas with the Hive CLI or the CDN, usage statistics through the GraphQL API, and audit logs as CSV or through the audit log API. We delete data on request within 7 business days, and at the end of a contract you choose deletion or return.',
  ],
  [
    'Where do we send a security questionnaire?',
    `To [${QUESTIONNAIRE_EMAIL}](mailto:${QUESTIONNAIRE_EMAIL}). Request the SOC 2 report, the penetration test and the DPA in the [Trust Center](${TRUST_CENTER}) first: they answer most questionnaires.`,
  ],
];

/** Root-relative Hive links (/docs/..., /pricing) as absolute URLs. */
function absoluteLinks(markdown: string) {
  return markdown.replaceAll('](/', `](${HIVE_SITE_URL}/`);
}

/** The Markdown twin served at /graphql/hive/security.md and included in llms-full.txt. */
export function getSecurityMarkdown() {
  const faq = SECURITY_FAQS.map(([question, answer]) => `### ${question}\n\n${answer}`).join(
    '\n\n',
  );
  return absoluteLinks(
    [
      '---',
      `title: ${JSON.stringify(SECURITY_TITLE)}`,
      `description: ${JSON.stringify(SECURITY_DESCRIPTION)}`,
      '---',
      '',
      `# ${SECURITY_TITLE}`,
      '',
      SECURITY_MARKDOWN,
      '',
      '## Frequently asked questions',
      '',
      faq,
      '',
    ].join('\n'),
  );
}
