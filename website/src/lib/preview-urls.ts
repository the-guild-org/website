/**
 * Which pages a pull request adds or changes, for the preview comment.
 * scripts/preview-urls.ts feeds this the PR's changed files and prints the
 * list CI appends to the comment.
 *
 * Only source files that are a page on their own are mapped: a static page
 * under src/pages, a blog post, or a Hive docs / blog / case study / product
 * update entry. A shared component or layout has no URL of its own, so it is
 * counted and mentioned instead of traced to the pages that use it.
 */
import { basePath } from '../hive/lib/base-path.ts';

export interface FileChange {
  /** Path from the repository root. */
  file: string;
  /** Git status letter: A(dded), M(odified), D(eleted)... */
  status: string;
}

export interface PreviewPages {
  added: string[];
  changed: string[];
  /** Changed source files that are not a listed page. */
  otherSourceFiles: number;
}

/** Links shown outright; the rest of a list is folded away. */
const VISIBLE_LINKS = 20;
/** Links per list at most, shown and folded together. */
const MAX_LINKS = 150;
/** A comment body is capped at 65,536 characters; the rest of it is short. */
const MAX_LENGTH = 60_000;

const SOURCE_ROOT = 'website/src/';
const HIVE_CONTENT_ROOT = 'hive/documentation/content/';
/** Hive content directory -> where its entries are served. */
const HIVE_SECTIONS = ['docs', 'blog', 'case-studies', 'product-updates'];

/** "guides/index" is served at "guides". */
const stripIndex = (path: string) => path.replace(/\/index$/, '');
/** The same, and an "index" at the root is the root itself. */
const stripAnyIndex = (path: string) => path.replace(/(^|\/)index$/, '');

/**
 * The id Astro's default loader gives a blog post: each path segment
 * lowercased, punctuation dropped and spaces turned into dashes, so
 * "Some Post.v2" is served at "some-postv2". A `slug` in the frontmatter
 * would override it; no post sets one, and such a post is only left unlinked.
 */
const slugify = (path: string) =>
  path
    .split('/')
    .map(segment =>
      segment
        .toLowerCase()
        .replace(/[^\p{L}\p{M}\p{N}\p{Pc}\- ]/gu, '')
        .replaceAll(' ', '-'),
    )
    .join('/');

/** Parses `git diff --name-status --no-renames -z`. */
export function parseNameStatus(output: string): FileChange[] {
  const fields = output.split('\0').filter(Boolean);
  const changes: FileChange[] = [];
  for (let i = 0; i + 1 < fields.length; i += 2) {
    changes.push({ status: fields[i], file: fields[i + 1] });
  }
  return changes;
}

/**
 * Public path of the page a source file renders, if the file is a page on
 * its own. A guess from the path alone: the caller checks it against the
 * build output.
 */
export function pageForSourceFile(file: string): string | undefined {
  if (!file.startsWith(SOURCE_ROOT)) return undefined;
  const source = file.slice(SOURCE_ROOT.length);

  // A static page. Dynamic routes ([slug].astro) render content listed below.
  const page = source.match(/^pages\/(.+)\.astro$/)?.[1];
  if (page !== undefined) {
    return page.includes('[') ? undefined : `/${stripAnyIndex(page)}`;
  }

  const markdown = source.match(/^(.+)\.mdx?$/)?.[1];
  if (markdown === undefined) return undefined;

  // Folders starting with "_" are left out of the blog collection.
  const post = markdown.match(/^content\/blog\/(.+)$/)?.[1];
  if (post !== undefined) {
    return /(^|\/)_[^/]*\//.test(post) ? undefined : `/blog/${stripIndex(slugify(post))}`;
  }

  if (markdown.startsWith(HIVE_CONTENT_ROOT)) {
    const [section, ...rest] = markdown.slice(HIVE_CONTENT_ROOT.length).split('/');
    if (!HIVE_SECTIONS.includes(section) || rest.length === 0) return undefined;
    // Only the docs route serves a root index.mdx at the section root.
    const entry = (section === 'docs' ? stripAnyIndex : stripIndex)(rest.join('/'));
    return `${basePath}/${section}${entry ? `/${entry}` : ''}`;
  }

  return undefined;
}

/**
 * Sorts a pull request's file changes into new and changed pages. `isBuilt`
 * says whether a path is a page in the build output, so a wrong guess is
 * dropped instead of becoming a dead link.
 */
export function previewPages(
  changes: FileChange[],
  isBuilt: (pathname: string) => boolean,
): PreviewPages {
  const added = new Set<string>();
  const changed = new Set<string>();
  let otherSourceFiles = 0;

  for (const { file, status } of changes) {
    if (status !== 'A' && status !== 'M' && status !== 'D') continue;
    const page = pageForSourceFile(file);
    if (status === 'D') {
      // A deleted page has nothing to link; a deleted component still counts.
      if (page !== undefined) continue;
    } else if (page !== undefined && isBuilt(page)) {
      (status === 'A' ? added : changed).add(page);
      continue;
    }
    if (file.startsWith(SOURCE_ROOT) && !/\.test\.ts$/.test(file)) {
      otherSourceFiles++;
    }
  }
  for (const page of added) changed.delete(page);

  return { added: [...added].sort(), changed: [...changed].sort(), otherSourceFiles };
}

/**
 * A path as a link destination: each segment encoded, so a "#" or "?" in a
 * file name stays part of the path, and parentheses cannot end the link.
 */
const encodePath = (page: string) =>
  page
    .split('/')
    .map(segment =>
      encodeURIComponent(segment).replace(
        /[()]/g,
        char => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
      ),
    )
    .join('/');

function linkList(title: string, pages: string[], origin: string, maxLinks: number): string[] {
  if (pages.length === 0) return [];
  const link = (page: string) =>
    `- [\`${page.replaceAll('`', "'")}\`](${origin}${encodePath(page)})`;
  const visible = pages.slice(0, Math.min(VISIBLE_LINKS, maxLinks)).map(link);
  const folded = pages.slice(VISIBLE_LINKS, maxLinks).map(link);
  const unlisted = pages.length - visible.length - folded.length;

  const lines = [`**${title} (${pages.length})**`];
  if (visible.length > 0) lines.push('', ...visible);
  if (folded.length > 0) {
    lines.push(
      '',
      `<details><summary>${folded.length} more</summary>`,
      '',
      ...folded,
      '',
      '</details>',
    );
  }
  if (unlisted > 0) {
    lines.push('', visible.length > 0 ? `…and ${unlisted} more not listed.` : 'Too many to list.');
  }
  return [...lines, ''];
}

/**
 * The comment section linking each new and changed page on the preview
 * deployment at `origin`. Empty when the pull request touches no source file.
 */
export function previewPagesMarkdown(pages: PreviewPages, origin: string): string {
  // Fewer links, then none, if very long paths would overflow the comment.
  for (const maxLinks of [MAX_LINKS, VISIBLE_LINKS]) {
    const markdown = renderPages(pages, origin, maxLinks);
    if (markdown.length <= MAX_LENGTH) return markdown;
  }
  return renderPages(pages, origin, 0);
}

function renderPages(pages: PreviewPages, origin: string, maxLinks: number): string {
  const lines = [
    ...linkList('New pages', pages.added, origin, maxLinks),
    ...linkList('Changed pages', pages.changed, origin, maxLinks),
  ];
  if (pages.otherSourceFiles > 0) {
    const listed = lines.length > 0;
    const files =
      pages.otherSourceFiles === 1
        ? `1 ${listed ? 'other ' : ''}file`
        : `${pages.otherSourceFiles} ${listed ? 'other ' : ''}files`;
    lines.push(
      `${files} under \`website/src\` changed (components, layouts, assets...) and may affect pages not listed here.`,
    );
  }
  return lines.join('\n').trim();
}
