/**
 * Fetches the GraphQL Mesh docs from the graphql-mesh repository. The content
 * is authored in that repo's website/ folder — plain MDX with meta.json
 * ordering for the v1 docs and the frozen v0 docs, the generated
 * config-reference Markdown those pages import, images, and the Hive
 * Gateway install script served from this mount — and every package's
 * CHANGELOG.md becomes a changelog page. This script is the only bridge into
 * this site.
 *
 * Set MESH_REPO_DIR to a local clone to skip the network fetch (useful for
 * development); otherwise a blobless sparse clone (history kept, for page dates) of the default branch is
 * made into a temporary directory. MESH_REPO_REF overrides the ref to fetch
 * — a branch, tag, SHA, or refs/pull/<n>/head — used by the docs preview
 * workflow to build a Mesh PR's content.
 *
 * Outputs (all gitignored):
 *   src/mesh/content/{v1,docs,changelogs}/**
 *   src/mesh/generated/*.generated.md
 *   public/graphql/mesh/assets/** and install-hive-gateway.sh
 */
import { execFileSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { collectChangelogs } from '../lib/changelogs.ts';
import { recordSourceDates } from '../lib/content-dates.ts';

const MESH_REPO = 'https://github.com/ardatan/graphql-mesh.git';
const SPARSE_PATHS = [
  'website/content',
  'website/generated',
  'website/assets',
  'website/install-hive-gateway.sh',
  'packages/**/CHANGELOG.md',
  'packages/**/package.json',
];

const projectDir = fileURLToPath(new URL('../..', import.meta.url));
const contentDir = join(projectDir, 'src/mesh/content');
const generatedDir = join(projectDir, 'src/mesh/generated');
const publicDir = join(projectDir, 'public/graphql/mesh');

function fetchSource(): string {
  const local = process.env.MESH_REPO_DIR;
  if (local) {
    // The changelogs come from packages/, so a docs-only checkout is not enough.
    for (const required of ['website/content', 'packages']) {
      if (!existsSync(join(local, required))) {
        throw new Error(
          `MESH_REPO_DIR does not look like the Mesh repo (missing ${required}): ${local}`,
        );
      }
    }
    console.log(`Using local Mesh repo at ${local}`);
    return local;
  }
  const tmp = mkdtempSync(join(tmpdir(), 'mesh-content-'));
  // TEMPORARY: default to the Mesh content PR branch until ardatan/graphql-mesh#9655 merges.
  const ref = process.env.MESH_REPO_REF ?? 'website-content-only';
  console.log(`Sparse-cloning ${MESH_REPO}${ref ? ` at ${ref}` : ''}`);
  execFileSync('git', ['clone', '--filter=blob:none', '--sparse', MESH_REPO, tmp], {
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  if (ref) {
    execFileSync('git', ['-C', tmp, 'fetch', 'origin', ref], {
      stdio: ['ignore', 'ignore', 'inherit'],
    });
    execFileSync('git', ['-C', tmp, 'checkout', '--detach', 'FETCH_HEAD'], {
      stdio: ['ignore', 'ignore', 'inherit'],
    });
  }
  // --no-cone: the sparse list mixes directories, a single file and globs,
  // which cone mode rejects. Patterns are root-anchored.
  execFileSync(
    'git',
    ['-C', tmp, 'sparse-checkout', 'set', '--no-cone', ...SPARSE_PATHS.map(path => `/${path}`)],
    {
      stdio: ['ignore', 'ignore', 'inherit'],
    },
  );
  return tmp;
}

const source = fetchSource();
recordSourceDates('mesh', {
  repo: 'ardatan/graphql-mesh',
  mount: '/graphql/mesh',
  repoDir: source,
  paths: SPARSE_PATHS,
});
const website = join(source, 'website');

rmSync(contentDir, { recursive: true, force: true });
rmSync(generatedDir, { recursive: true, force: true });
rmSync(publicDir, { recursive: true, force: true });

cpSync(join(website, 'content'), contentDir, { recursive: true });
cpSync(join(website, 'generated'), generatedDir, { recursive: true });

// The pages import the generated config-reference Markdown as a component
// (`import API from '…/X.generated.md'`). Astro exposes a Markdown module's
// rendered body as its `Content` export, so rewrite the default import.
let rewritten = 0;
function rewriteGeneratedImports(dir: string) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      rewriteGeneratedImports(path);
      continue;
    }
    if (!/\.mdx$/.test(entry.name)) continue;
    const before = readFileSync(path, 'utf8');
    const after = before.replace(
      /^import (\w+) from '([^']*\/generated\/[^']+\.generated\.md)'$/gm,
      (_, name: string, from: string) => `import { Content as ${name} } from '${from}'`,
    );
    if (after !== before) {
      writeFileSync(path, after);
      rewritten++;
    }
  }
}
rewriteGeneratedImports(contentDir);

// Changelogs: every published package's CHANGELOG.md, one page per package,
// at the package's path under packages/ (so /changelogs/plugins/hive; the v0
// packages sit under legacy/).
const changelogs = collectChangelogs(join(source, 'packages'), join(contentDir, 'changelogs'));

mkdirSync(publicDir, { recursive: true });
cpSync(join(website, 'assets'), join(publicDir, 'assets'), { recursive: true });
cpSync(join(website, 'install-hive-gateway.sh'), join(publicDir, 'install-hive-gateway.sh'));

if (!process.env.MESH_REPO_DIR) rmSync(source, { recursive: true, force: true });

const docsCount = execFileSync('find', [contentDir, '-name', '*.mdx'], { encoding: 'utf8' })
  .trim()
  .split('\n').length;
console.log(
  `Mesh content ready: ${docsCount} MDX files, ${rewritten} pages import generated config docs, ${changelogs} changelogs`,
);
