import { HIVE_SITE_URL } from './base-path';

/**
 * Content of /graphql/hive/security, written once as Markdown so the HTML page
 * and its Markdown twin (/graphql/hive/security.md, also in llms.txt and
 * llms-full.txt) cannot drift apart.
 *
 * Links are root-relative to the Hive site (/docs/..., /pricing). The page
 * prefixes them with the mount path; the Markdown twin makes them absolute.
 *
 * Every statement here was checked against the DPA, the SLA, the Trust Center
 * or the source code in December 2026. Re-check before changing a fact, and
 * never add customer names, volumes or prices quoted to a customer.
 */

export const SECURITY_TITLE = 'Security, Privacy and Compliance';

export const SECURITY_DESCRIPTION =
  'How Hive Cloud handles security, privacy and vendor reviews: SOC 2 Type II, CSA STAR, the data Hive stores and never collects, encryption, data location, the DPA, breach notification, export and deletion.';

const TRUST_CENTER = 'https://security.the-guild.dev/';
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
- **CSA STAR Level 1**: Hive is [listed in the CSA STAR registry](${CSA_STAR}).
- **ISO 27001**: we do not hold an ISO 27001 certificate.

Our [Trust Center](${TRUST_CENTER}) holds our security policies, the Incident Response Plan and
the EU/UK Data Processing Agreement (DPA). The SOC 2 Type II report, its bridge letter and the
latest penetration test are available there under NDA.

## What data Hive stores

Your gateway or server sends Hive a usage report for each operation it serves. The report holds
the operation document (normalized, see the next section), its name and type, the schema
coordinates it used, the client name and version, a timestamp, the duration, a success flag and
an error count. If you turn on field-level metrics in the JavaScript SDK
(\`fieldLevelMetricsEnabled\`, off by default), it also sends the field coordinate and error code of
each subgraph error.

| Data | Stored by Hive? | Retention |
| --- | --- | --- |
| Schemas and schema history | Yes | While the project exists |
| Normalized operation documents, operation names, client name and version | Yes | Your plan's usage retention: 7 days on Hobby, 90 days on Pro, 1 year or more on Enterprise |
| Field coordinate and error code of each subgraph error (JavaScript SDK, with field-level metrics on) | Yes | Your plan's usage retention |
| IP address and user agent of your Console users | Yes, in the [audit log](/docs/schema-registry/management/audit-logs) | 1 year |
| Variable values and response bodies | No, never sent | — |
| Request headers | No, only the client name and version you choose to send | — |
| Error messages | No, only the field coordinate and error code | — |
| IP addresses of your API's end users | No, never sent | — |

On Enterprise, we can set a shorter usage retention for your organization. Usage retention also
sets how far back [traffic-based breaking-change detection](/docs/schema-registry/management/targets)
can look.

## Redaction before data leaves your network

Before a usage report is sent, the Hive SDKs, Hive Gateway and Hive Router normalize every
operation: inline string and number values are replaced (strings become empty, numbers become
\`0\`) and aliases are removed. This is on by default and cannot be turned off, so a value written inline in
a query, such as an email address in a filter, never reaches Hive. Variables are never sent, with
no setting needed. Booleans, enum values and nulls are kept, since they describe the query
rather than your data.

The code is open source: the
[JavaScript usage collector](https://github.com/graphql-hive/console/blob/main/packages/libraries/core/src/client/usage.ts)
and the
[Hive Router usage agent](https://github.com/graphql-hive/router/blob/main/lib/hive-console-sdk/src/agent/utils.rs).

## Where data is stored

- Hive Cloud runs on Microsoft Azure and Amazon Web Services in the United States. We do not offer
  an EU region today.
- The schema registry CDN runs on Cloudflare's global network, with a full replica on AWS
  CloudFront ([high-availability CDN](/docs/schema-registry/high-availability-cdn)).
- Transfers of personal data from the EEA and the UK are covered by the Standard Contractual
  Clauses, which the DPA incorporates (section 7).
- Engineers who can access production customer data work from Israel, which has an EU adequacy
  decision, from the EU and from the US.
- If your data must stay in the EU, self-host Hive Console. It is the same software as Hive Cloud,
  MIT licensed and free. We also offer a supported self-hosted Console under a professional
  services agreement; [talk to us](https://the-guild.dev/#talk-to-an-engineer) about scope and
  price.

## Encryption and access to your data

- **In transit**: TLS 1.3 preferred, TLS 1.2 minimum, HSTS enforced, and the Cloudflare web
  application firewall on production domains.
- **At rest**: databases, logs and backups are encrypted with cloud-managed AES-256 keys that
  rotate automatically.
- **Our access**: only named, trained engineers get temporary direct access to production data,
  only when a support case needs it, and only from approved devices. These controls are audited in
  our SOC 2 Type II report.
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
  for one year and exportable as CSV.

## Availability and resilience

- The schema registry CDN targets 100% uptime on every plan. Usage reporting and the dashboard
  target 99.95% uptime on Enterprise ([pricing](/pricing)).
- Your gateway keeps serving traffic when Hive Console or the CDN is unreachable. It keeps the last
  supergraph it loaded, and usage reports are dropped instead of slowing requests down. See
  [High-Availability and Resilience](/docs/schema-registry/high-availability-resilience) for each
  runtime, and for starting a gateway when the CDN is down.
- Your runtime only makes outbound HTTPS calls to Hive. Hive never connects to it, unless you turn
  on a feature that needs it, such as webhooks. See
  [Network requirements](/docs/schema-registry/network-requirements).
- Our [standard SLA](https://the-guild.dev/graphql/hive/sla.pdf) defines support response times on
  paid plans: 09:00–17:00 CET on business days, plus 24/7 for critical problems. It has no service
  credits; uptime terms and credits are agreed in Enterprise contracts.
- Which runtime versions get fixes, and for how long:
  [Release and support policy](/docs/release-support-policy).

## Data Processing Agreement

- **Our role**: for the customer personal data processed in Hive, The Guild acts as your
  processor and follows your documented instructions (DPA section 2). Our
  [privacy policy](/privacy-policy) covers the data we control ourselves, such as our website.
- **Subprocessors**: the current list, with each subprocessor's location, comes with the DPA in the
  [Trust Center](${TRUST_CENTER}). We notify you before adding a subprocessor, and you have 14 days
  to object (DPA section 6).
- **Breach notification**: we notify you without undue delay after we become aware of a personal
  data breach that affects your data. The notice gives you what you need for your own reporting
  duties: what happened, the data affected and the measures taken (DPA section 9).
- **Data-subject requests**: we assist you under DPA section 8. Usage data is designed to hold no
  personal data: no variables, headers or end-user IP addresses, and inline strings and numbers are
  stripped. For
  your Console users, we delete their account data on request.
- **Enterprise**: a custom DPA is available.

## Export and deletion

- **Export**: schemas through the [Hive CLI](/docs/api-reference/cli) and the CDN, usage
  statistics through the [GraphQL API](/docs/api-reference/graphql-api), and audit logs as CSV.
- **Deletion on request**: within 7 business days.
- **Deleting an organization** removes all the data collected while you used Hive
  ([organizations](/docs/schema-registry/management/organizations)).
- **At the end of a contract**: you choose deletion or return of your data (DPA section 11). Export
  and deletion are free.

## Running a vendor review

1. Read this page, the [pricing page](/pricing) and the [Trust Center](${TRUST_CENTER}).
2. Request the SOC 2 Type II report, the penetration test and the DPA in the Trust Center.
3. Send your security questionnaire to [${QUESTIONNAIRE_EMAIL}](mailto:${QUESTIONNAIRE_EMAIL}).
4. [Talk to an engineer](https://the-guild.dev/#talk-to-an-engineer) about your architecture,
   volume and contract.

### Where each document lives

| Document | Where |
| --- | --- |
| SOC 2 Type II report and bridge letter | [Trust Center](${TRUST_CENTER}), under NDA |
| Penetration test | [Trust Center](${TRUST_CENTER}), under NDA |
| EU/UK DPA, with Standard Contractual Clauses and the subprocessor list | [Trust Center](${TRUST_CENTER}) |
| Incident Response Plan and security policies | [Trust Center](${TRUST_CENTER}) |
| CSA STAR Level 1 | [CSA STAR registry](${CSA_STAR}) |
| Standard SLA | [sla.pdf](https://the-guild.dev/graphql/hive/sla.pdf) |
| Terms of Use | [terms-of-use.pdf](https://the-guild.dev/graphql/hive/terms-of-use.pdf) |
| Privacy Policy | [Privacy Policy](/privacy-policy) |
| Hosts and ports your runtime calls | [Network requirements](/docs/schema-registry/network-requirements) |
| Version support | [Release and support policy](/docs/release-support-policy) |
`.trim();

/** Question and Markdown answer. Rendered as FAQPage microdata on the page. */
export const SECURITY_FAQS: [string, string][] = [
  [
    'Is Hive SOC 2 Type II compliant?',
    `Yes. Hive Cloud has held a SOC 2 Type II report since March 2025 and is [listed in the CSA STAR registry](${CSA_STAR}) at Level 1. The report, its bridge letter and the latest penetration test are available under NDA in our [Trust Center](${TRUST_CENTER}).`,
  ],
  ['Do you hold ISO 27001?', 'No. We hold SOC 2 Type II and CSA STAR Level 1.'],
  [
    'Does Hive receive our variables, headers or response data?',
    'No. Usage reports never contain variable values, response bodies, request headers (other than the client name and version you choose to send), error messages or the IP addresses of your API users. Inline string and number values in operations are replaced and aliases removed before a report leaves your network.',
  ],
  [
    'Where is Hive Cloud data stored? Is there an EU region?',
    'Hive Cloud runs on Microsoft Azure and AWS in the United States, and there is no EU region today. Transfers from the EEA and the UK are covered by the Standard Contractual Clauses in our DPA. If your data must stay in the EU, self-host Hive Console: it is the same software, MIT licensed.',
  ],
  [
    'Is The Guild a processor or a controller?',
    'For the customer personal data processed in Hive, we act as your processor under the DPA. Our privacy policy covers only the data we control ourselves, such as our website.',
  ],
  [
    'How quickly will you notify us of a data breach?',
    'Without undue delay after we become aware of a personal data breach that affects your data, with what you need for your own reporting duties: what happened, the data affected and the measures taken. This is section 9 of our DPA.',
  ],
  [
    'Who at The Guild can access our data?',
    'Only named, trained engineers, temporarily, when a support case needs it, and only from approved devices. They work from Israel (which has an EU adequacy decision), the EU and the US. These controls are audited in our SOC 2 Type II report.',
  ],
  [
    'Does Hive support SAML single sign-on?',
    'Hive uses OpenID Connect, not SAML. Any OIDC provider works, including Okta and Microsoft Entra ID. Single sign-on, SCIM provisioning, roles and audit logs are on every plan.',
  ],
  [
    'How do we export or delete our data?',
    'Export schemas with the Hive CLI or the CDN, usage statistics through the GraphQL API, and audit logs as CSV. We delete data on request within 7 business days, deleting an organization removes all of its data, and at the end of a contract you choose deletion or return. All of it is free.',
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
