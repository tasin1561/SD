/**
 * Shiprocket refuses an address whose two lines together run past 190
 * characters ("Address 1 and Address 2 combined cannot be greater 190
 * than characters", 400). Village addresses in West Bengal routinely do:
 * "Village: …, Post Office: …, Police Station: …, District: …" plus a
 * landmark. The refusal sent the parcel to manual placement as "Courier
 * refused it" (SD-2026-26-001838, 2026-12-16), a person's job for a
 * formatting limit.
 *
 * So the two lines are fitted before they are sent, losing as little as
 * possible, in this order, stopping as soon as they fit:
 *
 * 1. Tidy: runs of spaces, spaces before commas, doubled commas.
 * 2. Line 2 repeated inside line 1 is dropped (the CSV often copies it).
 * 3. The long labels become the abbreviations every Indian courier
 *    reads: Village → Vill, Post Office → PO, Police Station → PS,
 *    District → Dist, Near → Nr, Landmark → LM.
 * 4. Line 2 (the landmark, least needed to find the house) is cut.
 * 5. Line 1 is cut.
 *
 * City, state and PIN travel in their own fields and are never touched,
 * so a cut can only ever lose descriptive tail, never where the parcel
 * goes. Our own stored address is unchanged; this is what THEY are sent.
 */
export const SHIPROCKET_ADDRESS_MAX = 190;

const LABELS: ReadonlyArray<readonly [RegExp, string]> = [
  [/\bvill(?:age)?\b\s*[:\-.]?\s*/gi, 'Vill '],
  [/\bpost\s*office\s*[:\-.]?\s*/gi, 'PO '],
  [/\bp\.?\s*o\.?\s*[:-]\s*/gi, 'PO '],
  [/\bpolice\s*station\s*[:\-.]?\s*/gi, 'PS '],
  [/\bp\.?\s*s\.?\s*[:-]\s*/gi, 'PS '],
  [/\bdist(?:rict)?\b\s*[:\-.]?\s*/gi, 'Dist '],
  [/\bdis\s*[:-]\s*/gi, 'Dist '],
  [/\blandmark\b\s*[:\-.]?\s*/gi, 'LM '],
  [/\bnear\b\s*[:\-.]?\s*/gi, 'Nr '],
];

function tidy(s: string): string {
  return s
    .replace(/\s+/g, ' ')
    .replace(/\s+,/g, ',')
    .replace(/,(?=\S)/g, ', ')
    .replace(/(,\s*){2,}/g, ', ')
    .replace(/^[\s,]+|[\s,]+$/g, '')
    .trim();
}

function abbreviate(s: string): string {
  let out = s;
  for (const [re, short] of LABELS) out = out.replace(re, short);
  return tidy(out);
}

const total = (a: string, b: string): number => a.length + b.length;

function cut(s: string, max: number): string {
  if (s.length <= max) return s;
  if (max <= 0) return '';
  // Prefer to stop at a comma or space so a word is not cut in half.
  const head = s.slice(0, max);
  const at = Math.max(head.lastIndexOf(','), head.lastIndexOf(' '));
  return tidy(at >= max * 0.6 ? head.slice(0, at) : head);
}

export function fitShiprocketAddress(
  line1: string,
  line2: string | null | undefined,
  max: number = SHIPROCKET_ADDRESS_MAX,
): { readonly line1: string; readonly line2: string } {
  let a = tidy(line1);
  // A landmark box filled with "." or "-" says nothing, and a courier may
  // read it as a broken address (SD-2026-26-002773).
  let b = /[\p{L}\p{N}]/u.test(line2 ?? '') ? tidy(line2 ?? '') : '';
  if (total(a, b) <= max) return { line1: a, line2: b };

  if (b !== '' && a.toLowerCase().includes(b.toLowerCase())) b = '';
  if (total(a, b) <= max) return { line1: a, line2: b };

  a = abbreviate(a);
  b = abbreviate(b);
  if (total(a, b) <= max) return { line1: a, line2: b };

  b = cut(b, max - a.length);
  if (total(a, b) <= max) return { line1: a, line2: b };

  return { line1: cut(a, max), line2: '' };
}

/** Longest first line sent when an address was refused as invalid. */
const PLAIN_LINE_MAX = 90;

/**
 * The same address in the plainest form, for when a carrier behind
 * Shiprocket calls it invalid: no brackets or symbols, short labels, no
 * state (it travels in its own field), and shared over BOTH lines rather
 * than one long line and an empty one. Every other word is kept.
 */
export function plainShiprocketAddress(
  line1: string,
  line2: string | null | undefined,
): { readonly line1: string; readonly line2: string } {
  const fitted = fitShiprocketAddress(line1, line2);
  const plain = (v: string): string =>
    tidy(
      abbreviate(v.replace(/[^\p{L}\p{M}\p{N}\s,/]+|(?<!\d)\/|\/(?!\d)/gu, ' ')).replace(
        /(^|,)\s*state\b[^,]*(?=,|$)/gi,
        '$1',
      ),
    );
  const words = [plain(fitted.line1), plain(fitted.line2)].filter((v) => v !== '').join(', ');
  if (words.length <= PLAIN_LINE_MAX) {
    // One short line: the last part moves down, so neither line is empty.
    const at = words.lastIndexOf(', ');
    return at > 0
      ? { line1: words.slice(0, at), line2: words.slice(at + 2) }
      : { line1: words, line2: '' };
  }
  const head = words.slice(0, PLAIN_LINE_MAX);
  const comma = head.lastIndexOf(', ');
  const at = comma > 0 ? comma : head.lastIndexOf(' ');
  if (at <= 0) return { line1: head, line2: words.slice(PLAIN_LINE_MAX).trim() };
  return { line1: words.slice(0, at), line2: tidy(words.slice(at + 1)) };
}
