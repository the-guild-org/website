import { getSecurityMarkdown } from '~hive/lib/security-page';

export const prerender = true;

/** Markdown twin of /security for AI agents; also listed in llms.txt and llms-full.txt. */
export function GET() {
  return new Response(getSecurityMarkdown(), {
    headers: { 'Content-Type': 'text/markdown; charset=utf-8' },
  });
}
