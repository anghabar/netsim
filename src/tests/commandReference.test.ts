import { readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  COMMAND_REFERENCE_PATH,
  buildCommandReference,
  loadLabHints,
  loadRegisteredCommands,
  typedName,
} from '../docs/commandReference';

describe('command reference', () => {
  it('matches the page generated from the command registry', () => {
    const page = buildCommandReference();
    if (process.env.COMMAND_REFERENCE_WRITE === '1') writeFileSync(COMMAND_REFERENCE_PATH, page);
    expect(readFileSync(COMMAND_REFERENCE_PATH, 'utf8')).toBe(page);
  });

  it('lists every registered command', () => {
    const page = buildCommandReference();
    for (const command of loadRegisteredCommands()) {
      expect(page).toContain(`\`${typedName(command)}\``);
    }
  });

  it('says so when a listed command does not change the device or the network', () => {
    const page = buildCommandReference();
    expect(page).toContain('`save` — Prints that the configuration was saved. It does not keep a startup copy.');
    expect(page).toContain('`reset saved-configuration` — Prints a warning and changes nothing.');
    expect(page).toContain('`banner` — Prints a confirmation. The banner is not stored.');
    expect(page).toContain('`motd` — Prints a confirmation. The message is not stored.');
    expect(page).toContain('Sessions stay Idle');
    expect(page).toContain('it stays empty');
  });

  it('names the labs whose hints use a command', () => {
    const labs = loadLabHints();
    expect(labs.length).toBeGreaterThan(0);
    const page = buildCommandReference(loadRegisteredCommands(), labs);
    expect(page).toMatch(/`vlan` — .*Labs: .*vlans-and-trunks/);
    expect(page).toMatch(/`ip route-static` — .*Labs: .*static-routes/);
  });
});
