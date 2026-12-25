import { describe, expect, it } from 'vitest';
import { leadDefinition, leadParagraph, searchDescription, searchTitle } from './seo-text';

describe('searchTitle', () => {
  it('keeps a title that fits', () => {
    expect(searchTitle('Schema Registry | Hive')).toBe('Schema Registry | Hive');
  });

  it('drops the site suffix when the title is too long', () => {
    const title = 'Federation composition in Rust: up to 40x faster with 20x less memory | Hive';
    expect(searchTitle(title)).toBe(
      'Federation composition in Rust: up to 40x faster with 20x less memory',
    );
  });

  it('drops only as many suffixes as needed', () => {
    expect(searchTitle('Getting started with the client preset | Codegen | The Guild', 50)).toBe(
      'Getting started with the client preset | Codegen',
    );
  });

  it('keeps the version of a dropped suffix', () => {
    const title = 'Comparison with other JavaScript GraphQL Server Libraries | GraphQL Yoga v5';
    expect(searchTitle(title)).toBe(
      'Comparison with other JavaScript GraphQL Server Libraries (v5)',
    );
  });

  it('keeps a long title without a suffix as written', () => {
    const title = 'A'.repeat(80);
    expect(searchTitle(title)).toBe(title);
  });
});

describe('searchDescription', () => {
  it('keeps a description that fits', () => {
    expect(searchDescription('Short and sweet.')).toBe('Short and sweet.');
  });

  it('cuts at the last sentence that fits', () => {
    const first =
      'Hive is a schema registry for GraphQL that tracks changes and usage of your schemas.';
    const description = `${first} It also ships a gateway, a router and a CDN for federated supergraphs everywhere.`;
    expect(searchDescription(description)).toBe(first);
  });

  it('cuts at a word with an ellipsis when no sentence fits', () => {
    const description = `${'word '.repeat(40)}end`;
    const result = searchDescription(description);
    expect(result.length).toBeLessThanOrEqual(160);
    expect(result).toMatch(/word…$/);
  });

  it('collapses whitespace', () => {
    expect(searchDescription('one\n  two')).toBe('one two');
  });
});

describe('leadParagraph', () => {
  it('returns the first paragraph as plain text', () => {
    const body = [
      'import { Callout } from "x";',
      '',
      'The `jwt` configuration lets you add **JWT-based** authentication to your',
      'GraphQL endpoint. See [the guide](/docs/jwt) and _more_.',
      '',
      'Second paragraph.',
    ].join('\n');
    expect(leadParagraph(body)).toBe(
      'The jwt configuration lets you add JWT-based authentication to your GraphQL endpoint. See the guide and more.',
    );
  });

  it('skips headings, code, lists, callouts and lead-ins', () => {
    const body = [
      '## Install',
      '',
      '```sh',
      'npm install graphql-yoga with a long enough line to count as prose',
      '```',
      '',
      '<Callout>Note: this is a callout that is long enough to count.</Callout>',
      '',
      '- a list item that is long enough to be mistaken for a paragraph',
      '',
      'Short line.',
      '',
      'You can configure the plugin with the following options:',
      '',
      'Yoga ships with a response cache plugin that reduces server load.',
    ].join('\n');
    expect(leadParagraph(body)).toBe(
      'Yoga ships with a response cache plugin that reduces server load.',
    );
  });

  it('keeps a paragraph that starts with emphasis, unlike a list or a rule', () => {
    const body = [
      '* a list item that is long enough to count as a paragraph',
      '',
      '***',
      '',
      '**Metric Alerts** notify you when the latency of your operations changes.',
    ].join('\n');
    expect(leadParagraph(body)).toBe(
      'Metric Alerts notify you when the latency of your operations changes.',
    );
  });

  it('drops a rule with no blank line after it', () => {
    const body = '---\nThis paragraph explains how to configure the GraphQL endpoint.';
    expect(leadParagraph(body)).toBe(
      'This paragraph explains how to configure the GraphQL endpoint.',
    );
  });

  it('ends the text at a rule', () => {
    const body = 'Yoga ships with a response cache plugin that reduces load.\n***\nAnother part.';
    expect(leadParagraph(body)).toBe('Yoga ships with a response cache plugin that reduces load.');
  });

  it('goes on after a rule when the text above it is too short', () => {
    const prose = 'Yoga ships with a response cache plugin that reduces load.';
    expect(leadParagraph(`Too short.\n***\n${prose}`)).toBe(prose);
  });

  it('skips a heading underlined with "-" or "="', () => {
    const heading = 'How to configure the GraphQL endpoint of your server';
    const prose = 'Yoga ships with a response cache plugin that reduces load.';
    for (const underline of ['---', '===', '-']) {
      expect(leadParagraph(`${heading}\n${underline}\n${prose}`)).toBe(prose);
      expect(leadParagraph(`${heading}\n${underline}\n\n${prose}`)).toBe(prose);
    }
    expect(leadParagraph(`${heading}\n---\n- ${prose}`)).toBeUndefined();
  });

  it('keeps a paragraph above dashes that are too indented to underline it', () => {
    const prose = 'This paragraph explains how to configure the GraphQL endpoint.';
    const other = 'Yoga ships with a response cache plugin that reduces load.';
    expect(leadParagraph(`${prose}\n    ---\n\n${other}`)).toBe(`${prose} ---`);
    expect(leadParagraph(`${prose}\n   ---\n\n${other}`)).toBe(other);
  });

  it('goes on after a rule that ends a list', () => {
    const prose = 'Yoga ships with a response cache plugin that reduces load.';
    expect(leadParagraph(`- Parent item\n---\n${prose}`)).toBe(prose);
    expect(leadParagraph(`1. Parent item\n***\n${prose}`)).toBe(prose);
  });

  it('skips a list, JSX or indented block that contains a rule', () => {
    const prose = 'Yoga ships with a response cache plugin that reduces load.';
    for (const block of [
      '<Example>\n---\nThis example contains a long line that is not the page summary.\n</Example>',
      '- Parent item\n  ---\n  This list item describes how to configure the GraphQL endpoint.',
      `***\n<Example>\n---\nThis example contains a long line, not the summary.\n</Example>`,
      `    ${'-'.repeat(50)}`,
      `    ${'-'.repeat(50)}\n    ${'-'.repeat(50)}`,
    ]) {
      expect(leadParagraph(`${block}\n\n${prose}`)).toBe(prose);
    }
  });

  it('strips emphasis and hard breaks that span lines', () => {
    const body = [
      'Prevents returning field suggestions and **leaking your',
      'schema** to unauthorized actors.\\',
      'Enabled by default.',
    ].join('\n');
    expect(leadParagraph(body)).toBe(
      'Prevents returning field suggestions and leaking your schema to unauthorized actors. Enabled by default.',
    );
  });

  it('skips prose inside a callout', () => {
    const body = [
      '<Callout type="info">',
      '',
      'Check out [the official examples](https://github.com/x) for ESLint Flat Config.',
      '',
      '</Callout>',
      '',
      'Lint the GraphQL documents embedded in your Svelte components.',
    ].join('\n');
    expect(leadParagraph(body)).toBe(
      'Lint the GraphQL documents embedded in your Svelte components.',
    );
  });

  it('returns undefined when there is no prose', () => {
    expect(leadParagraph('# Title\n\n```ts\nconst a = 1;\n```\n')).toBeUndefined();
  });
});

describe('leadDefinition', () => {
  it('names what a bare definition defines', () => {
    expect(leadDefinition('LocalTime', 'A local time string with no associated timezone.')).toBe(
      'LocalTime: A local time string with no associated timezone.',
    );
  });

  it('names it when the paragraph only does so past the length limit', () => {
    const lead = `A local time string ${'with a long format '.repeat(9)}like LocalEndTime.`;
    expect(leadDefinition('LocalEndTime', lead)).toBe(`LocalEndTime: ${lead}`);
  });

  it('leaves a paragraph that is not a bare definition, or names it already', () => {
    const named = 'The LocalTime scalar is a time string with no timezone.';
    expect(leadDefinition('LocalTime', named)).toBe(named);
    const prose = 'GraphQL Scalars provides mock implementations out of the box.';
    expect(leadDefinition('Using Mocks', prose)).toBe(prose);
  });
});
