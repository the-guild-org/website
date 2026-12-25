/**
 * Length limits for the <title> and meta description that search results
 * show (site audits flag titles over 70 characters and descriptions over
 * 160). Social tags keep the full text.
 */
export const TITLE_MAX = 70;
export const DESCRIPTION_MAX = 160;

/**
 * The title without its trailing " | Site" parts when the whole is too long,
 * dropping as few as needed. A version a dropped part names ("GraphQL Yoga
 * v5") stays as " (v5)", so old-version pages keep titles of their own. A
 * title still too long without them is kept as written: cutting words out of
 * it is an editorial call.
 */
export function searchTitle(title: string, max = TITLE_MAX): string {
  let result = title.trim();
  let version = '';
  while (result.length + version.length > max) {
    const cut = result.lastIndexOf(' | ');
    if (cut <= 0) break;
    const dropped = / (v\d+(?:\.\d+)*)$/.exec(result.slice(cut + 3))?.[1];
    if (dropped && !version) version = ` (${dropped})`;
    result = result.slice(0, cut).trimEnd();
  }
  return `${result}${version}`;
}

/**
 * The description cut to `max` characters: at the last sentence end that
 * keeps at least half of it, otherwise at the last word, with an ellipsis.
 */
export function searchDescription(description: string, max = DESCRIPTION_MAX): string {
  const text = description.replace(/\s+/g, ' ').trim();
  if (text.length <= max) return text;
  const head = text.slice(0, max + 1);
  const sentenceEnd = Math.max(...['. ', '! ', '? '].map(mark => head.lastIndexOf(mark)));
  if (sentenceEnd >= max / 2) return head.slice(0, sentenceEnd + 1);
  const space = head.lastIndexOf(' ', max - 1);
  const words = head.slice(0, space > 0 ? space : max - 1).replace(/[\s,;:–—-]+$/, '');
  return `${words}…`;
}

/**
 * The first prose paragraph of a Markdown or MDX body as plain text, for
 * pages whose frontmatter has no description. Skips imports, code, headings,
 * lists, tables, quotes, callouts and other JSX blocks, and paragraphs too
 * short to describe anything or that only lead into a list or code ("…as
 * follows:").
 */
export function leadParagraph(markdown: string, minLength = 40): string | undefined {
  const blocks = markdown
    .replace(/\r\n?/g, '\n')
    .replace(/^(`{3,}|~{3,})[^\n]*\n[\s\S]*?^\1[^\n]*$/gm, '\n')
    .replace(/<!--[\s\S]*?-->|\{\/\*[\s\S]*?\*\/\}/g, '')
    // A callout is an aside ("Check out the official example"), not a summary.
    .replace(/<Callout\b[^>]*>[\s\S]*?<\/Callout>/g, '\n\n')
    .split(/\n\s*\n/);
  while (blocks.length > 0) {
    // A rule needs no blank line around it, so a block can start with one.
    const first = (blocks.shift() ?? '')
      .trim()
      .replace(/^(?:([-*_])(?:[ \t]*\1){2,}[ \t]*(?:\n\s*|$))+/, '');
    if (!first || /^(import|export)\s|^[#<>|{!:]|^[*+-]\s|^\d+[.)]\s|^\[[^\]]*\]:/.test(first))
      continue;
    // Or have one further down. A plain "---" or "===" there underlines the text
    // above it, which makes that a heading. What follows is a block of its own.
    const split = /^([\s\S]+?)\n[ \t]*(=+|-+|([-*_])(?:[ \t]*\3){2,})[ \t]*(?:\n([\s\S]*))?$/.exec(
      first,
    );
    if (split?.[4]) blocks.unshift(split[4]);
    if (split && /^(?:=+|-+)$/.test(split[2] ?? '')) continue;
    const text = (split?.[1] ?? first)
      // Joins the lines first (a trailing backslash is a hard break), so
      // emphasis that wraps onto the next line is stripped too.
      .replace(/\\?\n\s*/g, ' ')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/\[([^\]]*)\]\[[^\]]*\]/g, '$1')
      .replace(/<[^>]+>/g, '')
      .replace(/(\*\*|__)(.+?)\1/g, '$2')
      .replace(/(?<![\w*])[*_](?=\S)(.+?)(?<=\S)[*_](?![\w*])/g, '$1')
      .replace(/`([^`]*)`/g, '$1')
      .replace(/\\([\\`*_{}[\]()#+\-.!])/g, '$1')
      .replace(/\s+/g, ' ')
      .trim();
    if (text.length < minLength || text.endsWith(':')) continue;
    return text;
  }
  return undefined;
}

/**
 * leadParagraph for reference pages, which often open with a bare definition
 * ("A local time string…"): puts the page's title in front of it, so the
 * description says what is defined and sibling pages don't share one. A title
 * that only comes up past the length limit is cut off, so it doesn't count.
 */
export function leadDefinition(title: string, markdown: string): string | undefined {
  const lead = leadParagraph(markdown);
  return lead &&
    /^(?:An?|The) /.test(lead) &&
    !lead.slice(0, DESCRIPTION_MAX).toLowerCase().includes(title.toLowerCase())
    ? `${title}: ${lead}`
    : lead;
}
