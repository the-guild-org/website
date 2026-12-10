/**
 * The last-modified day of a docs page's source, by the GitHub URL the page
 * already links as "Edit on GitHub" (https://github.com/<owner>/<repo>/blob/<ref>/<path>).
 *
 * - Files of this repository: their last commit here (git-dates.ts).
 * - Files fetched from product repositories at build time: the manifests the
 *   content fetches write (scripts/lib/content-dates.ts).
 *
 * Anything else (another repo, no history) has no date: the page then omits
 * dateModified rather than guessing.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { gitDates } from './git-dates';

const THIS_REPO = 'the-guild-org/website';
// Builds run from website/; import.meta.url would name the bundled chunk.
const MANIFEST_DIR = path.resolve('src/generated/content-dates');

let fetched: Map<string, Record<string, string>> | undefined;

function fetchedDates(): Map<string, Record<string, string>> {
  if (fetched) return fetched;
  fetched = new Map();
  if (!existsSync(MANIFEST_DIR)) return fetched;
  for (const file of readdirSync(MANIFEST_DIR)) {
    if (!file.endsWith('.json')) continue;
    const { repo, files } = JSON.parse(readFileSync(path.join(MANIFEST_DIR, file), 'utf8')) as {
      repo: string;
      files: Record<string, string>;
    };
    // Several fetches can share a repository (Yoga and Envelop).
    fetched.set(repo.toLowerCase(), { ...fetched.get(repo.toLowerCase()), ...files });
  }
  return fetched;
}

let repoRoot: string | null | undefined;

function thisRepoRoot(): string | null {
  if (repoRoot === undefined) {
    try {
      repoRoot = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
    } catch {
      repoRoot = null;
    }
  }
  return repoRoot;
}

export function sourceDateModified(githubUrl: string | undefined): string | undefined {
  const match = githubUrl?.match(/^https:\/\/github\.com\/([^/]+\/[^/]+)\/blob\/[^/]+\/(.+)$/);
  if (!match) return undefined;
  const repo = match[1]!.toLowerCase();
  const file = decodeURIComponent(match[2]!);
  if (repo === THIS_REPO) {
    const root = thisRepoRoot();
    if (!root) return undefined;
    // One history read for all of website/, shared by every page.
    return gitDates(path.join(root, file), path.join(root, 'website'))?.modified;
  }
  return fetchedDates().get(repo)?.[file];
}
