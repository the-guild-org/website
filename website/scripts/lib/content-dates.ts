/**
 * Records when each docs source file in a fetched repository last changed,
 * for the dateModified of the pages built from it (site audits report docs
 * pages "missing machine-readable dates"). The content fetches clone without
 * blobs but with history, so this is one `git log` of commits and trees.
 *
 * Writes src/generated/content-dates/<name>.json (gitignored):
 *   { "repo": "owner/name", "mount": "/graphql/<site>",
 *     "files": { "<repo-relative path>": "YYYY-MM-DD" } }
 * DocsLayout reads it back by the page's GitHub source URL
 * (src/lib/source-dates.ts). A shallow or non-git source writes nothing, and
 * its pages simply carry no date.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const outputDir = fileURLToPath(new URL('../../src/generated/content-dates', import.meta.url));

/**
 * Parses `git log -z --format=%x01%cI --name-only`: each commit is \x01 and
 * its date, then its paths, all NUL-terminated (the first path after a
 * newline). NUL-delimited paths are literal: no quoting of non-ASCII names.
 * Yields [path, day] newest commit first.
 */
export function* parseNameLog(log: string): Generator<[string, string]> {
  let day: string | undefined;
  for (const token of log.split('\0')) {
    if (token.startsWith('\x01')) {
      day = token.slice(1, 11);
      continue;
    }
    const path = token.replace(/^\n/, '');
    if (path && day) yield [path, day];
  }
}

/**
 * Repo-relative path → day of its last commit, for the markdown files under
 * `paths` (the fetch's sparse-checkout patterns, root-anchored, globs allowed).
 */
export function readSourceDates(
  repoDir: string,
  paths: string[],
): Record<string, string> | undefined {
  try {
    const shallow = execFileSync('git', ['-C', repoDir, 'rev-parse', '--is-shallow-repository'], {
      encoding: 'utf8',
    }).trim();
    if (shallow !== 'false') return undefined;
    const prefix = execFileSync('git', ['-C', repoDir, 'rev-parse', '--show-prefix'], {
      encoding: 'utf8',
    }).trim();
    if (prefix) return undefined; // not the repository root
    // Each pattern as itself and as a directory, so `website/content` covers its tree.
    const pathspecs = paths.flatMap(path => [`:(glob)${path}`, `:(glob)${path}/**`]);
    const log = execFileSync(
      'git',
      [
        '-C',
        repoDir,
        'log',
        '-z',
        '--format=%x01%cI',
        '--name-only',
        // For a merge, only the files it changed against every parent.
        '--diff-merges=dense-combined',
        '--no-renames',
        'HEAD',
        '--',
        ...pathspecs,
      ],
      { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 },
    );
    const files: Record<string, string> = {};
    // Newest first: the first date seen for a path is its last change.
    for (const [path, day] of parseNameLog(log)) {
      if (/\.mdx?$/.test(path) && !(path in files)) files[path] = day;
    }
    return files;
  } catch {
    return undefined;
  }
}

/**
 * Writes the manifest for one fetch: `repo` is "owner/name" as GitHub URLs
 * spell it, `mount` the site path its pages live under, `paths` what the
 * fetch reads. Fetches can share a repository at different refs (Yoga and
 * Envelop, which both read Envelop's changelogs), so a page takes its date
 * from the manifest of its own mount first.
 */
export function recordSourceDates(
  name: string,
  {
    repo,
    mount,
    repoDir,
    paths,
  }: { repo: string; mount: string; repoDir: string; paths: string[] },
): void {
  const manifest = join(outputDir, `${name}.json`);
  const files = readSourceDates(repoDir, paths);
  if (!files) {
    // A manifest from an earlier fetch would date this content wrongly.
    rmSync(manifest, { force: true });
    console.log(`[${name}] no git history in the source; its pages get no dateModified`);
    return;
  }
  mkdirSync(outputDir, { recursive: true });
  writeFileSync(manifest, `${JSON.stringify({ repo, mount, files })}\n`);
}
