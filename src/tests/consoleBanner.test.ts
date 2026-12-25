import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildLab, readLab, typeCommands } from './features/guided-labs/fixtures';

const banner = readFileSync(join(__dirname, '..', 'components', 'Console.tsx'), 'utf8');

describe('console banner', () => {
  it('names only the help command', () => {
    expect(banner).toContain('Type &quot;?&quot; for help.</p>');
    expect(banner).not.toContain('display this');
  });

  it.each(['ospf-single-area', 'cli-ospf-single-area'])('is true on the router of %s', async (id) => {
    const built = buildLab(readLab(id));
    const lines = await typeCommands(built, 'R1', ['?']);
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.join('\n')).not.toContain('Unrecognized');
  });
});
