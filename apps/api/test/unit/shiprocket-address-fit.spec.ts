import {
  SHIPROCKET_ADDRESS_MAX,
  fitShiprocketAddress,
} from '../../src/modules/courier-shiprocket/services/shiprocket-address';

/**
 * Shiprocket refuses two address lines over 190 characters together
 * (SD-2026-26-001838 went to manual placement for it, 2026-12-16).
 */
const within = (r: { line1: string; line2: string }) =>
  r.line1.length + r.line2.length <= SHIPROCKET_ADDRESS_MAX;

describe('fitShiprocketAddress', () => {
  it('a short address goes as it is (only tidied)', () => {
    expect(fitShiprocketAddress('House 12,  Rail Pull ', 'Kali  Mandir')).toEqual({
      line1: 'House 12, Rail Pull',
      line2: 'Kali Mandir',
    });
  });

  it('abbreviates the long labels before cutting anything', () => {
    const line1 =
      'Village: Sujapur bakharpur,Post office: Bakharpur,police station: Kaliyachok,District: Malda, West Bengal, near the old primary school building';
    const line2 =
      'Landmark: Sujapur bakharpur firan sebur dokan ar pase, beside the big mosque gate';
    expect(line1.length + line2.length).toBeGreaterThan(SHIPROCKET_ADDRESS_MAX);
    const r = fitShiprocketAddress(line1, line2);
    expect(within(r)).toBe(true);
    expect(r.line1).toContain('Vill Sujapur bakharpur');
    expect(r.line1).toContain('PO Bakharpur');
    expect(r.line1).toContain('PS Kaliyachok');
    expect(r.line1).toContain('Dist Malda');
  });

  it('drops a line 2 that line 1 already contains', () => {
    const line1 = 'A'.repeat(120) + ' Kali Mandir road';
    const r = fitShiprocketAddress(line1, 'Kali Mandir road ' + 'x'.repeat(60));
    expect(within(r)).toBe(true);
    const dup = fitShiprocketAddress(line1 + ' ' + 'b'.repeat(40), 'Kali Mandir road');
    expect(dup.line2).toBe('');
  });

  it('cuts the landmark before the house line, at a word boundary', () => {
    const line1 = 'House 4, ' + 'Sector five lane '.repeat(8);
    const line2 = 'Opposite the ' + 'long landmark description '.repeat(6);
    const r = fitShiprocketAddress(line1, line2);
    expect(within(r)).toBe(true);
    expect(r.line1).toBe(line1.trim());
    expect(r.line2.endsWith(' ')).toBe(false);
  });

  it('cuts line 1 only when it alone is over the limit', () => {
    const r = fitShiprocketAddress('word '.repeat(60), 'landmark');
    expect(within(r)).toBe(true);
    expect(r.line2).toBe('');
  });

  it('never shortens part of a word (villa, nearby, distance)', () => {
    const r = fitShiprocketAddress(
      'Green villa nearby the distance marker ' + 'x '.repeat(70),
      'y '.repeat(40),
    );
    expect(r.line1).toContain('Green villa nearby the distance marker');
  });

  it('a missing line 2 is an empty string', () => {
    expect(fitShiprocketAddress('House 1', null)).toEqual({ line1: 'House 1', line2: '' });
  });
});
