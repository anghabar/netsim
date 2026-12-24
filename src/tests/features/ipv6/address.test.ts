import { describe, expect, it } from 'vitest';
import {
  MAX_ADDRESS_TEXT,
  eui64Address,
  expandIpv6,
  formatIpv6,
  formatPrefix,
  inPrefix,
  isLinkLocal,
  isLoopback,
  isMulticast,
  linkLocalFromMac,
  networkOf,
  parseIpv6,
  parseMac,
  parsePrefix,
} from '../../../features/ipv6/domain/address';

const addr = (text: string) => {
  const r = parseIpv6(text);
  if (!r.ok) throw new Error(`${text}: ${r.error}`);
  return r.value;
};

describe('parseIpv6 and formatIpv6 (RFC 5952 text)', () => {
  const cases: Array<[string, string]> = [
    ['2001:db8::1', '2001:db8::1'],
    ['2001:0db8:0000:0000:0000:0000:0000:0001', '2001:db8::1'],
    ['2001:DB8::1', '2001:db8::1'],
    ['::', '::'],
    ['::1', '::1'],
    ['1::', '1::'],
    ['2001:db8:0:1:1:1:1:1', '2001:db8:0:1:1:1:1:1'],
    ['2001:0:0:1:0:0:0:1', '2001:0:0:1::1'],
    ['1:0:0:2:0:0:3:4', '1::2:0:0:3:4'],
    ['::ffff:192.0.2.1', '::ffff:c000:201'],
    ['fe80::1', 'fe80::1'],
  ];
  for (const [input, expected] of cases) {
    it(`formats ${input} as ${expected}`, () => {
      expect(formatIpv6(addr(input))).toBe(expected);
    });
  }

  it('expands to eight four-digit groups', () => {
    expect(expandIpv6(addr('2001:db8::1'))).toBe('2001:0db8:0000:0000:0000:0000:0000:0001');
  });

  const refused: string[] = [
    '',
    'gggg::1',
    '1::2::3',
    '1:2:3:4:5:6:7:8:9',
    '1:2:3',
    '12345::1',
    ':1:2:3:4:5:6:7',
    '1::2:3:4:5:6:7:8',
    '1.2.3.4',
    '::1.2.3.256',
    '2001:db8::1 ',
    'x'.repeat(MAX_ADDRESS_TEXT + 1),
  ];
  for (const input of refused) {
    it(`refuses ${JSON.stringify(input.slice(0, 20))} with a message`, () => {
      const r = parseIpv6(input);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error.length).toBeGreaterThan(0);
    });
  }
});

describe('prefixes', () => {
  it('reads address/length and refuses a missing or bad length', () => {
    expect(parsePrefix('2001:db8::/64')).toEqual({ ok: true, value: { groups: addr('2001:db8::'), length: 64 } });
    expect(parsePrefix('::/0').ok).toBe(true);
    expect(parsePrefix('::/128').ok).toBe(true);
    expect(parsePrefix('2001:db8::').ok).toBe(false);
    expect(parsePrefix('2001:db8::/129').ok).toBe(false);
    expect(parsePrefix('2001:db8::/-1').ok).toBe(false);
    expect(parsePrefix('2001:db8::/6x').ok).toBe(false);
  });

  it('keeps the network bits only', () => {
    expect(formatPrefix(addr('2001:db8:1::10'), 64)).toBe('2001:db8:1::/64');
    expect(formatPrefix(addr('2001:db8:1:ffff::10'), 48)).toBe('2001:db8:1::/48');
    expect(networkOf(addr('2001:db8::1'), 0)).toEqual(addr('::'));
  });

  it('matches addresses inside a prefix', () => {
    expect(inPrefix(addr('2001:db8:1::10'), addr('2001:db8:1::'), 64)).toBe(true);
    expect(inPrefix(addr('2001:db8:2::10'), addr('2001:db8:1::'), 64)).toBe(false);
    expect(inPrefix(addr('2001:db8:2::10'), addr('2001:db8::'), 32)).toBe(true);
    expect(inPrefix(addr('2001:db8:2::10'), addr('2001:db8::'), 48)).toBe(false);
    expect(inPrefix(addr('2001:db8:2::10'), addr('::'), 0)).toBe(true);
  });
});

describe('MAC addresses, EUI-64 and link-local', () => {
  it('reads the three common MAC spellings', () => {
    const expected = [0x00, 0x1a, 0x2b, 0x3c, 0x4d, 0x5e];
    expect(parseMac('00:1a:2b:3c:4d:5e')).toEqual({ ok: true, value: expected });
    expect(parseMac('00-1A-2B-3C-4D-5E')).toEqual({ ok: true, value: expected });
    expect(parseMac('001a.2b3c.4d5e')).toEqual({ ok: true, value: expected });
  });

  it('refuses malformed MAC text', () => {
    expect(parseMac('00:1a:2b:3c:4d').ok).toBe(false);
    expect(parseMac('zz:1a:2b:3c:4d:5e').ok).toBe(false);
    expect(parseMac('00:1a:2b:3c:4d:5e:66').ok).toBe(false);
  });

  it('builds the EUI-64 address (flip bit 7 of the first byte, insert ff:fe)', () => {
    const mac = [0x00, 0x1a, 0x2b, 0x3c, 0x4d, 0x5e];
    const prefix = addr('2001:db8:1::');
    const result = eui64Address(prefix, 64, mac);
    expect(result.ok).toBe(true);
    if (result.ok) expect(formatIpv6(result.value)).toBe('2001:db8:1:0:21a:2bff:fe3c:4d5e');
  });

  it('refuses EUI-64 on a prefix other than /64', () => {
    expect(eui64Address(addr('2001:db8::'), 48, [0, 0, 0, 0, 0, 0]).ok).toBe(false);
  });

  it('derives the link-local address from the MAC', () => {
    const ll = linkLocalFromMac([0x00, 0x1a, 0x2b, 0x3c, 0x4d, 0x5e]);
    expect(formatIpv6(ll)).toBe('fe80::21a:2bff:fe3c:4d5e');
    expect(isLinkLocal(ll)).toBe(true);
  });

  it('classifies link-local, multicast and loopback', () => {
    expect(isLinkLocal(addr('fe80::1'))).toBe(true);
    expect(isLinkLocal(addr('febf::1'))).toBe(true);
    expect(isLinkLocal(addr('fec0::1'))).toBe(false);
    expect(isMulticast(addr('ff02::1'))).toBe(true);
    expect(isMulticast(addr('2001:db8::1'))).toBe(false);
    expect(isLoopback(addr('::1'))).toBe(true);
    expect(isLoopback(addr('::2'))).toBe(false);
  });
});
