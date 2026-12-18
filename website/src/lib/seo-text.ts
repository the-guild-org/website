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
