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
  let b = tidy(line2 ?? '');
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
