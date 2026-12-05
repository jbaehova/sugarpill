import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * The blank envelope HTML. Built by `npm run build:envelope` into dist/envelope.html,
 * which sits next to the bundled dist/cli.js. SUGARPILL_TEMPLATE overrides the path.
 */
export async function loadTemplate(env: Record<string, string | undefined>, cwd: string): Promise<string> {
  const override = env.SUGARPILL_TEMPLATE?.trim();
  const path = override ? resolve(cwd, override) : fileURLToPath(new URL('./envelope.html', import.meta.url));
  try {
    return await readFile(path, 'utf8');
  } catch {
    if (override) throw new Error(`SUGARPILL_TEMPLATE points to a missing file: ${path}`);
    throw new Error(`Envelope template not found at ${path}. Run \`npm run build:envelope\` first.`);
  }
}
