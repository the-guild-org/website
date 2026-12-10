/**
 * Records when each docs source file in a fetched repository last changed,
 * for the dateModified of the pages built from it (site audits report docs
 * pages "missing machine-readable dates"). The content fetches clone without
 * blobs but with history, so this is one `git log` of commits and trees.
 *
 * Writes src/generated/content-dates/<name>.json (gitignored):
 *   { "repo": "owner/name", "files": { "<repo-relative path>": "YYYY-MM-DD" } }
 * DocsLayout reads it back by the page's GitHub source URL
 * (src/lib/source-dates.ts). A shallow or non-git source writes nothing, and
 * its pages simply carry no date.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const outputDir = fileURLToPath(new URL('../../src/generated/content-dates', import.meta.url));

/** Repo-relative path → day of its last commit, for markdown sources. */
export function readSourceDates(repoDir: string): Record<string, string> | undefined {
  try {
    const shallow = execFileSync('git', ['-C', repoDir, 'rev-parse', '--is-shallow-repository'], {
      encoding: 'utf8',
    }).trim();
    if (shallow !== 'false') return undefined;
    const prefix = execFileSync('git', ['-C', repoDir, 'rev-parse', '--show-prefix'], {
      encoding: 'utf8',
    }).trim();
    if (prefix) return undefined; // not the repository root
    const log = execFileSync(
      'git',
      [
        '-C',
        repoDir,
        'log',
        '--format=%x00%cI',
        '--name-only',
        // For a merge, only the files it changed against every parent.
        '--diff-merges=dense-combined',
        '--no-renames',
        'HEAD',
        '--',
        '*.md',
        '*.mdx',
      ],
      { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 },
    );
    const files: Record<string, string> = {};
    // Newest first: the first date seen for a path is its last change.
    for (const block of log.split('\0').slice(1)) {
      const [date, ...paths] = block.trim().split('\n');
      const day = date?.slice(0, 10);
      if (!day) continue;
      for (const path of paths) if (path && !(path in files)) files[path] = day;
    }
    return files;
  } catch {
    return undefined;
  }
}

/** Writes the manifest for one fetch; `repo` is "owner/name" as GitHub URLs spell it. */
export function recordSourceDates(name: string, repo: string, repoDir: string): void {
  const files = readSourceDates(repoDir);
  if (!files) {
    console.log(`[${name}] no git history in the source; its pages get no dateModified`);
    return;
  }
  mkdirSync(outputDir, { recursive: true });
  writeFileSync(join(outputDir, `${name}.json`), `${JSON.stringify({ repo, files })}\n`);
}
