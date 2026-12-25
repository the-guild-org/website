/**
 * First and last commit dates of the files this repo tracks, for the
 * datePublished / dateModified of their pages' structured data (site audits
 * report docs pages "missing machine-readable dates").
 *
 * One `git log` per directory, read once per build. Content fetched from
 * other repos at build time is not tracked here and gets no date. Without
 * git or history (a shallow clone), lookups return nothing rather than a
 * wrong date: CI checks out full history for the deploy build.
 */
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { parseNameLog } from '../../scripts/lib/content-dates.ts';

/** `commits`: how many commits touched the file, so a same-day edit is not
 * mistaken for the commit that added it. */
export type FileDates = { published: string; modified: string; commits: number };

/**
 * Matches a changed line that does not start with `seoTitle:`. That field only
 * shortens the <title>, so a commit that touches nothing else did not modify
 * the article. git's -G has no lookahead, so this spells out where a line can
 * differ: `[^s]`, `s[^e]`, `se[^o]`… or end. git tests each line with its
 * newline, which `[^…]` does not match; `^$` would match after every newline.
 */
export const CONTENT_LINE = `^(${[...'seoTitle:']
  .map((letter, i, field) => `${field.slice(0, i).join('')}([^${letter}]|\n)`)
  .join('|')})`;

const cache = new Map<string, Map<string, FileDates>>();

function readDir(dir: string): Map<string, FileDates> {
  const dates = new Map<string, FileDates>();
  let log: string;
  try {
    const root = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
    const shallow = execFileSync('git', ['rev-parse', '--is-shallow-repository'], {
      encoding: 'utf8',
    }).trim();
    if (shallow === 'true') return dates;
    log = execFileSync(
      'git',
      // dense-combined lists, for a merge, only the files it changed against
      // every parent (conflict resolutions), not everything it brought in.
      [
        'log',
        '-z',
        '--format=%x01%cI',
        '--name-only',
        '--diff-merges=dense-combined',
        '--no-renames',
        `-G${CONTENT_LINE}`,
        '--',
        dir,
      ],
      { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
    );
    // Newest commit first: the first date seen for a file is its last
    // change, the last one seen is when it was added.
    for (const [file, day] of parseNameLog(log)) {
      const absolute = path.join(root, file);
      const existing = dates.get(absolute);
      if (existing) {
        existing.published = day;
        existing.commits++;
      } else dates.set(absolute, { published: day, modified: day, commits: 1 });
    }
  } catch {
    return dates;
  }
  return dates;
}

/** Dates of a tracked file, by path relative to the working directory or absolute. */
export function gitDates(file: string, dir = path.dirname(file)): FileDates | undefined {
  const absoluteDir = path.resolve(dir);
  let dates = cache.get(absoluteDir);
  if (!dates) {
    dates = readDir(absoluteDir);
    cache.set(absoluteDir, dates);
  }
  return dates.get(path.resolve(file));
}

/**
 * dateModified of a dated article (blog post, product update, case study),
 * as YYYY-MM-DD: the file's last commit if it was edited after it was added
 * (even the same day), otherwise its published date. This repo's history
 * starts when the content moved in, so a file never edited since has no later
 * change to report: its first commit is the move, not an edit.
 */
export function articleDateModified(
  dates: FileDates | undefined,
  published: string,
): string | undefined {
  const day = published.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return undefined;
  if (!dates || dates.commits < 2) return day;
  return dates.modified > day ? dates.modified : day;
}
