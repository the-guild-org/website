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
/** Links per list at most: a comment body is capped at 65,536 characters. */
const MAX_LINKS = 150;

const SOURCE_ROOT = 'website/src/';
const HIVE_CONTENT_ROOT = 'hive/documentation/content/';
/** Hive content directory -> where its entries are served. */
const HIVE_SECTIONS = ['docs', 'blog', 'case-studies', 'product-updates'];

const stripIndex = (path: string) => path.replace(/(^|\/)index$/, '');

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
    return page.includes('[') ? undefined : `/${stripIndex(page)}`;
  }

  const markdown = source.match(/^(.+)\.mdx?$/)?.[1];
  if (markdown === undefined) return undefined;

  // Folders starting with "_" are left out of the blog collection.
  const post = markdown.match(/^content\/blog\/(.+)$/)?.[1];
  if (post !== undefined) {
    return /(^|\/)_/.test(post) ? undefined : `/blog/${stripIndex(post)}`;
  }

  if (markdown.startsWith(HIVE_CONTENT_ROOT)) {
    const [section, ...rest] = markdown.slice(HIVE_CONTENT_ROOT.length).split('/');
    if (!HIVE_SECTIONS.includes(section) || rest.length === 0) return undefined;
    const entry = stripIndex(rest.join('/'));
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
    if (status !== 'A' && status !== 'M') continue;
    const page = pageForSourceFile(file);
    if (page !== undefined && isBuilt(page)) {
      (status === 'A' ? added : changed).add(page);
    } else if (file.startsWith(SOURCE_ROOT) && !/\.test\.ts$/.test(file)) {
      otherSourceFiles++;
    }
  }
  for (const page of added) changed.delete(page);

  return { added: [...added].sort(), changed: [...changed].sort(), otherSourceFiles };
}

function linkList(title: string, pages: string[], origin: string): string[] {
  if (pages.length === 0) return [];
  const link = (page: string) => `- [\`${page}\`](${origin}${encodeURI(page)})`;
  const visible = pages.slice(0, VISIBLE_LINKS).map(link);
  const folded = pages.slice(VISIBLE_LINKS, MAX_LINKS).map(link);
  const unlisted = pages.length - visible.length - folded.length;

  const lines = [`**${title} (${pages.length})**`, '', ...visible];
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
  if (unlisted > 0) lines.push('', `…and ${unlisted} more not listed.`);
  return [...lines, ''];
}

/**
 * The comment section linking each new and changed page on the preview
 * deployment at `origin`. Empty when the pull request touches no source file.
 */
export function previewPagesMarkdown(pages: PreviewPages, origin: string): string {
  const lines = [
    ...linkList('New pages', pages.added, origin),
    ...linkList('Changed pages', pages.changed, origin),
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
