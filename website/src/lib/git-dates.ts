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

export type FileDates = { published: string; modified: string };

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
        '--format=%x00%cI',
        '--name-only',
        '--diff-merges=dense-combined',
        '--no-renames',
        '--',
        dir,
      ],
      { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
    );
    // Newest commit first: the first date seen for a file is its last
    // change, the last one seen is when it was added.
    for (const block of log.split('\0').slice(1)) {
      const [date, ...files] = block.trim().split('\n');
      const day = date?.slice(0, 10);
      if (!day) continue;
      for (const file of files) {
        if (!file) continue;
        const absolute = path.join(root, file);
        const existing = dates.get(absolute);
        if (existing) existing.published = day;
        else dates.set(absolute, { published: day, modified: day });
      }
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
