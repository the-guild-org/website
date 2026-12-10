import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { parseNameLog } from '../../scripts/lib/content-dates.ts';
import { sourceDateModified } from './source-dates';

// CI's test job checks out one commit; without history there is no date, by design.
const shallow =
  execFileSync('git', ['rev-parse', '--is-shallow-repository'], { encoding: 'utf8' }).trim() !==
  'false';

describe('sourceDateModified', () => {
  it.skipIf(shallow)("dates this repository's files from their last commit", () => {
    expect(
      sourceDateModified(
        'https://github.com/the-guild-org/website/blob/master/website/src/lib/git-dates.ts',
      ),
    ).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('has no date for unknown repositories, files or URLs', () => {
    expect(
      sourceDateModified('https://github.com/someone/else/blob/main/README.md'),
    ).toBeUndefined();
    expect(
      sourceDateModified('https://github.com/the-guild-org/website/blob/master/does-not-exist.md'),
    ).toBeUndefined();
    expect(sourceDateModified('https://example.com/file.md')).toBeUndefined();
    expect(sourceDateModified(undefined)).toBeUndefined();
  });
});

describe('parseNameLog', () => {
  it('reads NUL-delimited paths literally, newest commit first', () => {
    const log =
      '\x012026-12-10T10:00:00+00:00\0\ndocs/café.mdx\0docs/a b.md\0' +
      '\x012026-11-01T10:00:00+00:00\0\ndocs/café.mdx\0';
    expect([...parseNameLog(log)]).toEqual([
      ['docs/café.mdx', '2026-12-10'],
      ['docs/a b.md', '2026-12-10'],
      ['docs/café.mdx', '2026-11-01'],
    ]);
  });
});
