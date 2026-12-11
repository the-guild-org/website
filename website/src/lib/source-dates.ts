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

export type Manifest = { mount: string; files: Record<string, string> };

let fetched: Map<string, Manifest[]> | undefined;

/** Manifests by repository; several fetches can share one (Yoga and Envelop). */
function fetchedDates(): Map<string, Manifest[]> {
  if (fetched) return fetched;
  fetched = new Map();
  if (!existsSync(MANIFEST_DIR)) return fetched;
  for (const file of readdirSync(MANIFEST_DIR).sort()) {
    if (!file.endsWith('.json')) continue;
    const { repo, mount, files } = JSON.parse(
      readFileSync(path.join(MANIFEST_DIR, file), 'utf8'),
    ) as { repo: string; mount: string; files: Record<string, string> };
    const key = repo.toLowerCase();
    fetched.set(key, [...(fetched.get(key) ?? []), { mount, files }]);
  }
  return fetched;
}

const underMount = (pagePath: string, mount: string) =>
  pagePath === mount || pagePath.startsWith(`${mount}/`);

/**
 * A fetched file's date, only from the manifest of the fetch that built the
 * page (the one whose mount contains it). Never another fetch's: two fetches
 * can read one repository at different refs, and a fetch without history
 * writes no manifest, so its pages get no date rather than a borrowed one.
 */
export function manifestDate(
  manifests: Manifest[],
  file: string,
  pagePath: string,
): string | undefined {
  return manifests.find(manifest => underMount(pagePath, manifest.mount))?.files[file];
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

/**
 * `pagePath` (the page's URL path) picks the manifest of the fetch that built
 * the page; see manifestDate.
 */
export function sourceDateModified(
  githubUrl: string | undefined,
  pagePath = '',
): string | undefined {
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
  return manifestDate(fetchedDates().get(repo) ?? [], file, pagePath);
}
