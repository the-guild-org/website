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

const NOT_PROSE = /^(import|export)\s|^[#<>|{!:]|^[*+-]\s|^\d+[.)]\s|^\[[^\]]*\]:/;
const RULE = /^ {0,3}([-*_])([ \t]*\1){2,}[ \t]*$/;
const UNDERLINE = /^ {0,3}(=+|-+)[ \t]*$/;

/**
 * Splits a block without blank lines at its horizontal rules, which need none
 * around them, and drops headings underlined with "-" or "=".
 */
function splitAtRules(block: string): string[] {
  const parts: string[][] = [];
  let part: string[] = [];
  let prose = false;
  let jsx = false;
  for (const line of block.trim().split('\n')) {
    if (part.length === 0) {
      const opener = line.trim();
      if (RULE.test(opener)) continue;
      prose = !NOT_PROSE.test(opener);
      jsx = /^[<{:]/.test(opener);
      part.push(opener);
      parts.push(part);
    } else if (!prose) {
      // An indented rule is part of the list. A block that opens with JSX or a
      // directive is kept whole, so nothing inside it is taken for prose.
      if (RULE.test(line) && !line.startsWith(' ') && !jsx) part = [];
      else part.push(line);
    } else if (UNDERLINE.test(line)) {
      parts.pop();
      part = [];
    } else if (RULE.test(line)) part = [];
    else part.push(line);
  }
  return parts.map(lines => lines.join('\n'));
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
    .split(/\n\s*\n/)
    .flatMap(splitAtRules);
  for (const block of blocks) {
    if (NOT_PROSE.test(block)) continue;
    const text = block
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
