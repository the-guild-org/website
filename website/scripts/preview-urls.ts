/**
 * Prints the part of the pull request preview comment that links the pages
 * the pull request adds or changes (src/lib/preview-urls.ts). Run by CI
 * after the build: a page is linked only if it is in the build output.
 * Prints nothing when the pull request touches no source file.
 *
 * Usage: node scripts/preview-urls.ts <preview origin> <base ref>
 */
import { execFileSync } from 'node:child_process';
import { parseNameStatus, previewPages, previewPagesMarkdown } from '../src/lib/preview-urls.ts';
import { REPO_ROOT, resolvesInDist } from './lib/build-output.ts';

const [origin, base] = process.argv.slice(2);
if (!origin || !base) {
  console.error('usage: node scripts/preview-urls.ts <preview origin> <base ref>');
  process.exit(1);
}

// Three dots: what the pull request changes since it left the base branch,
// whether HEAD is its head commit or the merge commit Actions checks out.
const diff = execFileSync(
  'git',
  ['diff', '--name-status', '--no-renames', '-z', `${base}...HEAD`],
  { cwd: REPO_ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
);

// resolvesInDist takes a URL path; these are raw file-derived paths.
const pages = previewPages(parseNameStatus(diff), page => resolvesInDist(encodeURI(page)));
const markdown = previewPagesMarkdown(pages, origin.replace(/\/$/, ''));
if (markdown) console.log(markdown);
