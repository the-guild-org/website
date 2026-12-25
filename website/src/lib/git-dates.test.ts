import { execFileSync } from 'node:child_process';
import { mkdtempSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { articleDateModified, CONTENT_LINE, gitDates } from './git-dates';

describe('articleDateModified', () => {
  it('uses the published date when the file has no history', () => {
    expect(articleDateModified(undefined, '2021-01-14')).toBe('2021-01-14');
  });

  it('ignores the commit that added the file', () => {
    // A 2021 post moved into this repo in 2026 and never edited since.
    const dates = { published: '2026-09-03', modified: '2026-09-03', commits: 1 };
    expect(articleDateModified(dates, '2021-01-14')).toBe('2021-01-14');
  });

  it('uses the last commit when the file was edited after it was added', () => {
    const dates = { published: '2026-09-03', modified: '2026-09-12', commits: 2 };
    expect(articleDateModified(dates, '2019-01-25')).toBe('2026-09-12');
  });

  it('keeps an edit made the same day the file was added', () => {
    // Added and edited on Dec 17, published Dec 16.
    const dates = { published: '2026-12-17', modified: '2026-12-17', commits: 2 };
    expect(articleDateModified(dates, '2026-12-16')).toBe('2026-12-17');
  });

  it('never goes before the published date', () => {
    // Committed ahead of a scheduled publish date.
    const dates = { published: '2026-12-01', modified: '2026-12-03', commits: 2 };
    expect(articleDateModified(dates, '2026-12-08')).toBe('2026-12-08');
  });

  it('reads a full ISO timestamp as its day', () => {
    expect(articleDateModified(undefined, '2024-05-02T00:00:00.000Z')).toBe('2024-05-02');
  });

  it('returns nothing for a date it cannot read', () => {
    expect(articleDateModified(undefined, 'Invalid Date')).toBeUndefined();
  });
});

describe('CONTENT_LINE', () => {
  it('matches every changed line except seoTitle', () => {
    // As git does: "^" matches after a newline, and the line includes its own.
    const line = new RegExp(CONTENT_LINE, 'm');
    expect(line.test("seoTitle: 'Shorter title'\n")).toBe(false);
    for (const text of ['title: A', 'searchable: true', 'seo: x', 'seoTools', '  a', '']) {
      expect(line.test(`${text}\n`)).toBe(true);
    }
  });
});

describe('gitDates', () => {
  const cwd = process.cwd();
  afterEach(() => process.chdir(cwd));

  /** Enters a new repository in the OS temp directory with one commit per version of post.mdx. */
  function enterRepo(versions: [day: string, text: string][]) {
    const dir = realpathSync(mkdtempSync(path.join(tmpdir(), 'git-dates-')));
    execFileSync('git', ['init', '-q', '-b', 'main', '--template=', dir]);
    // fast-import needs no git identity and runs no hooks or signing.
    const input = versions.map(([day, text]) =>
      [
        'commit refs/heads/main',
        `committer Test <test@example.com> ${Date.parse(`${day}T12:00:00Z`) / 1000} +0000`,
        'data 4',
        'edit',
        'M 100644 inline post.mdx',
        `data ${Buffer.byteLength(text)}`,
        `${text}\n`,
      ].join('\n'),
    );
    execFileSync('git', ['fast-import', '--quiet'], { cwd: dir, input: input.join('') });
    process.chdir(dir);
  }

  it('counts an edit that only removes the blank line between two paragraphs', () => {
    enterRepo([
      ['2026-09-03', 'title: A\n\nOne\n\nTwo\n'],
      ['2026-09-12', 'title: A\n\nOne\nTwo\n'],
    ]);
    expect(articleDateModified(gitDates('post.mdx'), '2021-01-14')).toBe('2026-09-12');
  });

  it('counts an edit to a line that only starts like seoTitle', () => {
    const lines = ['s', 'se', 'seo', 'seoTools are useful.', 'seoTitle', 'seoTitles: A'];
    enterRepo(
      ['One', ...lines].map((_, i) => [
        `2026-09-0${i + 1}`,
        ['One', ...lines.slice(0, i), ''].join('\n'),
      ]),
    );
    expect(gitDates('post.mdx')?.commits).toBe(1 + lines.length);
  });

  it('does not count an edit that only sets seoTitle', () => {
    enterRepo([
      ['2026-09-03', 'title: A\n\nOne\n\nTwo\n'],
      ['2026-09-12', 'title: A\nseoTitle: B\n\nOne\n\nTwo\n'],
    ]);
    expect(gitDates('post.mdx')?.commits).toBe(1);
    expect(articleDateModified(gitDates('post.mdx'), '2021-01-14')).toBe('2021-01-14');
  });
});
