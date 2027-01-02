import { buildCsvExtras, type CsvExtras } from '../order-csv-extras';
import { Injectable } from '@nestjs/common';
import { PaymentMode } from '@skydrop/db';
import Papa from 'papaparse';
import { isXlsxBuffer, parseXlsx } from '../order-xlsx';
import {
  ORDER_CSV_REQUIRED_FIELDS,
  ignoredReasonForHeader,
  lookupFieldForHeader,
  orderCsvFieldLabel,
  suggestFieldForHeader,
  type OrderCsvField,
} from '../order-csv-fields';
import { stripCsvSeparatorHint } from '../../../common/text/csv-separator-hint';
import {
  parseRequestedCourier,
  requestedCourierProblem,
  type RequestedCourier,
} from '../../requested-courier/requested-courier';

export interface ParsedCsv {
  headers: string[];
  rows: Array<Record<string, string>>;
  rowCount: number;
}

export interface DetectedMapping {
  mapping: Partial<Record<OrderCsvField, string>>;
  matchedHeaders: string[];
  unmatchedHeaders: Array<{ header: string; suggestion: OrderCsvField | null }>;
  /** Columns we know and deliberately do not use, each with the reason. */
  ignoredHeaders: Array<{ header: string; reason: string }>;
  missingRequired: OrderCsvField[];
}

export interface CoerceError {
  field?: string;
  reason: string;
}

/** One SKU × quantity. Several of these make one order (see `groupRows`). */
export interface CoercedOrderLine {
  productSku: string;
  quantity: number;
  /**
   * `*Unit Item Price` / `Retail Price`. On a reseller store's order this
   * is the RETAIL (RS-5); on a seller's own it lands on the line's
   * `unitPriceInr`, which the order model has always carried.
   */
  retailUnitPrice?: number;
}

/**
 * What ONE ROW states.
 *
 * Every order-level field is optional here because a multi-line order may
 * repeat the customer block on each of its rows or state it once and
 * leave the continuation rows blank — both shapes are in the wild, and
 * only the assembled ORDER has to be complete. `groupRows` is where
 * completeness is judged.
 */
export interface CoercedOrderRow extends CoercedOrderLine {
  externalRef: string;
  customerName?: string;
  customerPhone?: string;
  addressLine1?: string;
  /** The landmark — required on the assembled order. See ORD-5. */
  addressLine2?: string;
  /** Read out on the confirmation call. */
  notes?: string;
  /** Which shopfront, BY NAME — a seller knows their shop's name, not
   *  its uuid. Resolved to a store id when the order is built. */
  storeName?: string;
  landmark?: string;
  /** Optional: Delhivery resolves the locality from the PIN. */
  city?: string;
  state?: string;
  pinCode?: string;
  codAmount?: number;
  /** Stated `*Payment Mode`. Absent ⇒ inferred from the COD amount. */
  paymentMode?: PaymentMode;
  /** Stated Courier. Absent ⇒ Default. */
  requestedCourier?: RequestedCourier;
  advanceAmount?: number;
  deliveryFee?: number;
  declaredValue?: number;
  /** Raw `Discount Value` + `Discount Type`; resolved to rupees per group. */
  discountValue?: number;
  discountType?: string;
  totalWeightGrams?: number;
}

/** One order: its lines, plus the order-level block they agreed on. */
export interface CoercedOrderGroup {
  externalRef: string;
  /** 1-based file row numbers (header counted), in file order. */
  rowNumbers: number[];
  customerName: string;
  customerPhone: string;
  notes?: string;
  storeName?: string;
  addressLine1: string;
  addressLine2: string;
  landmark?: string;
  city?: string;
  state?: string;
  pinCode: string;
  codAmount?: number;
  paymentMode?: PaymentMode;
  requestedCourier?: RequestedCourier;
  advanceAmount?: number;
  deliveryFee?: number;
  declaredValue?: number;
  /** Resolved to rupees — a percentage is applied to the group's own goods total. */
  discountInr?: number;
  totalWeightGrams?: number;
  lines: CoercedOrderLine[];
  /** Cells we do not use, per file row — recorded on the order, never acted on. */
  csvExtras?: CsvExtras;
}

export interface GroupedCsv {
  groups: CoercedOrderGroup[];
  /** Every row that will not be imported, with why. */
  rowErrors: Array<{
    rowNumber: number;
    raw: Record<string, string>;
    errors: CoerceError[];
  }>;
}

/**
 * Required PER ROW. A continuation row of a multi-line order may state
 * nothing but these three, and must still be readable.
 */
export const ROW_REQUIRED_FIELDS: OrderCsvField[] = ['productSku', 'quantity', 'externalRef'];

/**
 * Required on the ASSEMBLED ORDER. These are the columns
 * `ORDER_CSV_REQUIRED_FIELDS` demands be mapped, minus the per-row three
 * — derived from it rather than restated, because a second hand-written
 * copy of this list is exactly how `coerceRow` and the column check drifted
 * apart before (see `order-csv-required-fields.spec.ts`).
 */
export const ORDER_REQUIRED_FIELDS: OrderCsvField[] = ORDER_CSV_REQUIRED_FIELDS.filter(
  (f) => !ROW_REQUIRED_FIELDS.includes(f),
);

/** `CreateOrderDto.items` takes 1–200 lines; so does one CSV order. */
const MAX_LINES_PER_ORDER = 200;

/** Order-level fields whose value must AGREE across a group's rows. */
const GROUPED_FIELDS = [
  'customerName',
  'customerPhone',
  'notes',
  'storeName',
  'addressLine1',
  'addressLine2',
  'landmark',
  'city',
  'state',
  'pinCode',
  'codAmount',
  'paymentMode',
  'requestedCourier',
  'advanceAmount',
  'deliveryFee',
  'declaredValue',
  'discountValue',
  'discountType',
  'totalWeightGrams',
] as const;

type GroupedField = (typeof GROUPED_FIELDS)[number];

/**
 * A money cell as a spreadsheet writes it.
 *
 * `Number("15,000")` is NaN, and a thousands separator or a currency
 * symbol is a rendering of the same number, not a different one — so a
 * file exported from Excel would have failed every COD row on nothing.
 * Returns null when what is left is not a plain amount, so the caller
 * still refuses genuine rubbish by name.
 */
function parseAmount(raw: string): number | null {
  const cleaned = raw
    .replace(/[₹$]/g, '')
    .replace(/\b(?:rs|inr)\b\.?/gi, '')
    .replace(/,/g, '')
    .replace(/\s+/g, '');
  if (cleaned === '' || !/^-?\d+(\.\d+)?$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

/** Round to the paisa without the usual float drift. */
function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/**
 * An Indian mobile as another system writes it → E.164.
 *
 * Delhivery's own sample is `9999999999`: ten bare digits. Our API
 * demands E.164 at its boundary and should keep doing so (it is the rule
 * every other caller obeys), but a CSV is a file exported from somewhere
 * else, and the import boundary is exactly where a known national format
 * becomes the canonical one. Without this, EVERY row of a real Delhivery
 * file fails on the phone column.
 *
 * Anything not recognised is returned unchanged, so the address
 * validator still refuses it by name rather than this quietly inventing a
 * country code for it.
 */
export function normalizeIndianPhone(raw: string): string {
  const s = raw.replace(/[\s()\-.]/g, '');
  if (s.startsWith('+')) return s;
  if (/^00\d{7,}$/.test(s)) return `+${s.slice(2)}`;
  if (/^91[6-9]\d{9}$/.test(s)) return `+${s}`;
  if (/^0[6-9]\d{9}$/.test(s)) return `+91${s.slice(1)}`;
  if (/^[6-9]\d{9}$/.test(s)) return `+91${s}`;
  return raw.trim();
}

/**
 * A phone Excel stored as a Number: `9.19877E+11` is what a 12-digit number
 * becomes when it outgrows the column.
 *
 * Expanded EXACTLY (string arithmetic, no float), it is accepted only when
 * NOTHING was lost: the mantissa must state at least as many digits as the
 * expanded number has. `9.19876543210E+11` states all twelve and is the phone;
 * `9.19877E+11` states six of twelve, the sixth already rounded, and expands to
 * a different valid-looking number — a stranger's phone. That case is refused,
 * never guessed back.
 */
export const EXCEL_MANGLED_NUMBER = /^\d(\.\d+)?[eE][+-]?\d+$/;

export type ExcelPhoneExpansion =
  | { readonly kind: 'not-scientific' }
  | { readonly kind: 'lossless'; readonly digits: string }
  | { readonly kind: 'lossy' };

export function expandExcelScientificPhone(raw: string): ExcelPhoneExpansion {
  const s = raw.trim();
  if (!EXCEL_MANGLED_NUMBER.test(s)) return { kind: 'not-scientific' };
  const [mantissa = '', exp = ''] = s.toLowerCase().split('e');
  const [whole = '', frac = ''] = mantissa.split('.');
  const e = Number(exp);
  const digits = whole + frac;
  const pad = e - frac.length;
  // A negative exponent, or one that leaves a fraction, is not a phone at all.
  if (!Number.isInteger(e) || pad < 0) return { kind: 'lossy' };
  // Lossless only when the mantissa states every digit: no zeros had to be invented.
  if (pad > 0) return { kind: 'lossy' };
  return { kind: 'lossless', digits };
}

/** The phone with a LOSSLESS scientific form expanded; anything else unchanged. */
function excelPhoneDigits(raw: string): string {
  const x = expandExcelScientificPhone(raw);
  return x.kind === 'lossless' ? x.digits : raw;
}

export function excelMangledPhoneReason(raw: string): string {
  return `Customer Phone "${raw.trim()}" was saved as a number by Excel, so most of its digits are lost and we cannot recover them. Format the phone column as Text before typing the numbers (select the column, Format Cells, Text), then enter this phone again.`;
}

/** `*Payment Mode` → our enum. Null when the word is not one we know. */
export function parsePaymentMode(raw: string): PaymentMode | null {
  const s = raw.toLowerCase().replace(/[^a-z]/g, '');
  if (s === 'cod' || s === 'cashondelivery' || s === 'cashondeliverycod') return PaymentMode.COD;
  if (s === 'prepaid' || s === 'paid' || s === 'online' || s === 'ppd') return PaymentMode.PREPAID;
  return null;
}

function isPercentageDiscount(discountType: string | undefined): boolean {
  if (discountType === undefined) return false;
  return /^(percentage|percent|pct|%)$/i.test(discountType.trim());
}

/** A group being assembled, row by row. */
interface PendingGroup {
  ref: string;
  rowNumbers: number[];
  raws: Record<string, string>[];
  lines: CoercedOrderLine[];
  order: Partial<Record<GroupedField, string | number | PaymentMode>>;
  /** Keyed by the row that broke it, so the report names the right one. */
  failures: Map<number, CoerceError[]>;
  /**
   * Order-level fields an UNREADABLE row of this order did state. Its
   * values never reach `order` (the row could not be coerced), so without
   * this the completeness check below reported every one of them as
   * "required" — a bad phone or a quantity of 0 read as six missing
   * values, on a row whose name, address and PIN were all there.
   */
  stated: Set<GroupedField>;
}

@Injectable()
export class OrderCsvParserService {
  /**
   * Parse an UPLOAD: `.xlsx` (recognised by its zip magic bytes, never by the
   * file name) or CSV. Both come out as the same `ParsedCsv`, so everything
   * after this point is one importer.
   */
  async parseUpload(buffer: Buffer, maxRows: number): Promise<ParsedCsv> {
    return isXlsxBuffer(buffer) ? parseXlsx(buffer, maxRows) : this.parse(buffer);
  }

  /** Parse a CSV buffer (BOM-stripped, UTF-8, header row, trimmed). */
  parse(buffer: Buffer): ParsedCsv {
    // BOM + Excel `sep=` hint line; delimiter stays unset (auto-detect) without one.
    const { text, delimiter } = stripCsvSeparatorHint(buffer.toString('utf8'));

    const result = Papa.parse<Record<string, string>>(text, {
      header: true,
      ...(delimiter !== undefined ? { delimiter } : {}),
      skipEmptyLines: 'greedy',
      transformHeader: (h) => h.trim(),
      transform: (v) => (typeof v === 'string' ? v.trim() : v),
    });

    const headers = (result.meta.fields ?? []).map((h) => h.trim());
    const rows = (result.data ?? []).filter((r) =>
      Object.values(r).some((v) => v !== undefined && v !== ''),
    );
    return { headers, rows, rowCount: rows.length };
  }

  /**
   * Auto-detect header → field. First header to claim a field wins.
   *
   * A header we do not know is never a failure — a seller pasting a
   * template they downloaded from their courier cannot delete the columns
   * that template requires. A header we DO know and deliberately do not
   * use is reported separately, with the reason, so nobody maps
   * `Pickup Location Name` onto something it is not.
   */
  detectMapping(headers: string[]): DetectedMapping {
    const mapping: Partial<Record<OrderCsvField, string>> = {};
    const matchedHeaders: string[] = [];
    const unmatchedHeaders: Array<{ header: string; suggestion: OrderCsvField | null }> = [];
    const ignoredHeaders: Array<{ header: string; reason: string }> = [];

    for (const header of headers) {
      const field = lookupFieldForHeader(header);
      if (field && mapping[field] === undefined) {
        mapping[field] = header;
        matchedHeaders.push(header);
        continue;
      }
      const reason = ignoredReasonForHeader(header);
      if (reason !== null) {
        ignoredHeaders.push({ header, reason });
      } else {
        unmatchedHeaders.push({ header, suggestion: suggestFieldForHeader(header) });
      }
    }
    const missingRequired = ORDER_CSV_REQUIRED_FIELDS.filter((f) => mapping[f] === undefined);
    return { mapping, matchedHeaders, unmatchedHeaders, ignoredHeaders, missingRequired };
  }

  /** One raw row → what that row states. Collects per-field errors instead
   *  of throwing so the caller can build a per-row error report. */
  coerceRow(
    raw: Record<string, string>,
    mapping: Partial<Record<OrderCsvField, string>>,
  ): { row: CoercedOrderRow | null; errors: CoerceError[] } {
    const errors: CoerceError[] = [];
    const get = (f: OrderCsvField): string | undefined => {
      const header = mapping[f];
      if (header === undefined) return undefined;
      const v = raw[header];
      if (v === undefined) return undefined;
      const t = v.trim();
      return t === '' ? undefined : t;
    };

    // Only the three a CONTINUATION row of a multi-line order must carry.
    // The rest are judged on the assembled order in `groupRows` — a file
    // that states the customer block once and blanks it on the following
    // rows of the same order is a shape in the wild, and demanding it
    // per row would refuse every such file.
    // `quantity` is excluded because it gets its own numeric coercion
    // below and would otherwise be reported missing twice.
    const values: Partial<Record<OrderCsvField, string>> = {};
    for (const f of ROW_REQUIRED_FIELDS) {
      if (f === 'quantity') continue;
      const v = get(f);
      if (v === undefined) {
        errors.push({ field: f, reason: `${orderCsvFieldLabel(f)} is required` });
      } else {
        values[f] = v;
      }
    }

    let quantity: number | undefined;
    const qRaw = get('quantity');
    if (qRaw === undefined) {
      errors.push({ field: 'quantity', reason: 'quantity is required' });
    } else {
      const n = Number(qRaw.replace(/,/g, ''));
      if (!Number.isInteger(n) || n <= 0) {
        errors.push({
          field: 'quantity',
          reason: `quantity must be a positive integer: "${qRaw}"`,
        });
      } else {
        quantity = n;
      }
    }

    const money = (f: OrderCsvField): number | undefined => {
      const rawValue = get(f);
      if (rawValue === undefined) return undefined;
      const n = parseAmount(rawValue);
      if (n === null || n < 0 || round2(n) !== n) {
        errors.push({
          field: f,
          reason: `${f} must be a non-negative amount with at most 2 decimals: "${rawValue}"`,
        });
        return undefined;
      }
      return n;
    };
    const codAmount = money('codAmount');
    const advanceAmount = money('advanceAmount');
    const retailUnitPrice = money('retailUnitPrice');
    const discountValue = money('discountValue');
    const deliveryFee = money('deliveryFee');
    const declaredValue = money('declaredValue');

    let totalWeightGrams: number | undefined;
    const weightRaw = get('totalWeightGrams');
    if (weightRaw !== undefined) {
      const n = parseAmount(weightRaw);
      if (n === null || n < 0) {
        errors.push({
          field: 'totalWeightGrams',
          reason: `totalWeightGrams must be a non-negative number of grams: "${weightRaw}"`,
        });
      } else {
        totalWeightGrams = Math.round(n);
      }
    }

    let paymentMode: PaymentMode | undefined;
    const modeRaw = get('paymentMode');
    if (modeRaw !== undefined) {
      const parsed = parsePaymentMode(modeRaw);
      if (parsed === null) {
        errors.push({
          field: 'paymentMode',
          reason: `paymentMode must be "COD" or "Prepaid": "${modeRaw}"`,
        });
      } else {
        paymentMode = parsed;
      }
    }

    let requestedCourier: RequestedCourier | undefined;
    const courierRaw = get('requestedCourier');
    if (courierRaw !== undefined) {
      const parsed = parseRequestedCourier(courierRaw);
      if (parsed === null) {
        errors.push({ field: 'requestedCourier', reason: requestedCourierProblem(courierRaw) });
      } else {
        requestedCourier = parsed;
      }
    }

    const phoneRaw = get('customerPhone');
    if (phoneRaw !== undefined && expandExcelScientificPhone(phoneRaw).kind === 'lossy') {
      errors.push({ field: 'customerPhone', reason: excelMangledPhoneReason(phoneRaw) });
    }

    if (errors.length > 0) return { row: null, errors };

    const row: CoercedOrderRow = {
      productSku: values.productSku as string,
      quantity: quantity as number,
      externalRef: values.externalRef as string,
    };
    const set = <K extends keyof CoercedOrderRow>(key: K, v: CoercedOrderRow[K]): void => {
      if (v !== undefined) row[key] = v;
    };
    set('customerName', get('customerName'));
    set(
      'customerPhone',
      get('customerPhone') === undefined
        ? undefined
        : normalizeIndianPhone(excelPhoneDigits(get('customerPhone') as string)),
    );
    set('notes', get('notes'));
    set('storeName', get('storeName'));
    set('addressLine1', get('addressLine1'));
    set('addressLine2', get('addressLine2'));
    set('landmark', get('landmark'));
    // Optional, but honoured when a seller does supply them — a row that
    // carries a state is still checked against ops.allowed_indian_states.
    set('city', get('city'));
    set('state', get('state'));
    set('pinCode', get('pinCode'));
    set('codAmount', codAmount);
    set('paymentMode', paymentMode);
    set('requestedCourier', requestedCourier);
    set('advanceAmount', advanceAmount);
    set('discountValue', discountValue);
    set('deliveryFee', deliveryFee);
    set('declaredValue', declaredValue);
    set('discountType', get('discountType'));
    set('totalWeightGrams', totalWeightGrams);
    set('retailUnitPrice', retailUnitPrice);
    return { row, errors: [] };
  }

  /**
   * Rows → ORDERS (ORD-9, widened 2026-09-29).
   *
   * Rows sharing an `externalRef` are ONE order with several lines, which
   * is how Delhivery's bulk template expresses a multi-item order.
   * Grouping was not a Phase-2 feature waiting to be built: `create`
   * has always taken 1–200 lines. What existed before was WORSE than
   * unsupported — the second row found the first by its reference and
   * PATCHED it, so a two-item order silently became a one-item order
   * carrying the LAST row's SKU.
   *
   * ── ROWS THAT DISAGREE ARE SEPARATE ORDERS (owner, 2026-11-19) ───────
   * References may repeat, and a client once typed the CUSTOMER NAME as
   * the reference, so "Susmita" on three rows can be three different
   * parcels. Rows sharing a reference are ONE order only while every
   * order-level column they state agrees (a file that repeats the
   * customer block repeats it identically; one that states it once leaves
   * the rest blank — first stated wins, blanks never overwrite and never
   * split). A row stating a DIFFERENT value opens a NEW order under the
   * same reference; line-level columns (SKU, quantity, price) never
   * split. This replaces the old "contradiction refuses the whole group".
   * A group that is itself broken (an unreadable row, a missing required
   * field) is still refused whole: half an order is worse than none.
   */
  groupRows(
    rows: Array<Record<string, string>>,
    mapping: Partial<Record<OrderCsvField, string>>,
  ): GroupedCsv {
    const byRef = new Map<string, PendingGroup[]>();
    const rowErrors: GroupedCsv['rowErrors'] = [];

    for (let i = 0; i < rows.length; i++) {
      const raw = rows[i];
      if (!raw) continue;
      const rowNumber = i + 2; // 1 header + 1-based

      const { row, errors } = this.coerceRow(raw, mapping);
      if (row === null) {
        // Unreadable, and we do not know which order it belonged to
        // unless it managed to state a reference.
        const ref = this.refOf(raw, mapping);
        if (ref === null) {
          rowErrors.push({ rowNumber, raw, errors });
          continue;
        }
        const g = this.groupsFor(byRef, ref)[0] ?? this.openFirst(byRef, ref);
        g.rowNumbers.push(rowNumber);
        g.raws.push(raw);
        g.failures.set(rowNumber, errors);
        for (const field of GROUPED_FIELDS) {
          const header = mapping[field as OrderCsvField];
          if (header !== undefined && (raw[header] ?? '').trim() !== '') g.stated.add(field);
        }
        continue;
      }

      // OWNER RULE 2026-11-19: references may repeat, so rows sharing a
      // reference are ONE order only while their order-level fields
      // agree. A row that contradicts every group already opened under
      // this reference starts a NEW order (a client who typed the customer
      // name as the reference). Line-level fields never split.
      const siblings = this.groupsFor(byRef, row.externalRef);
      let g = siblings.find((c) => this.conflictsWith(c, row).length === 0);
      if (g === undefined) {
        g = this.newPending(row.externalRef);
        siblings.push(g);
      }
      g.rowNumbers.push(rowNumber);
      g.raws.push(raw);

      for (const field of GROUPED_FIELDS) {
        const v = row[field];
        if (v === undefined) continue; // a blank never overwrites
        if (g.order[field] === undefined) g.order[field] = v;
      }

      const line: CoercedOrderLine = { productSku: row.productSku, quantity: row.quantity };
      if (row.retailUnitPrice !== undefined) line.retailUnitPrice = row.retailUnitPrice;
      g.lines.push(line);
    }

    const groups: CoercedOrderGroup[] = [];
    for (const g of [...byRef.values()].flat()) {
      const problems = new Map(g.failures);

      // Completeness is judged HERE, on the assembled order.
      const missing: CoerceError[] = [];
      for (const f of ORDER_REQUIRED_FIELDS) {
        if (g.order[f as GroupedField] === undefined && !g.stated.has(f as GroupedField)) {
          missing.push({
            field: f,
            reason:
              f === 'addressLine2'
                ? // ORD-5: line 2 is the landmark, and the courier address is
                  // line 1 + line 2 — nothing else reaches the driver. Say what
                  // it is, not just that a column is empty.
                  `${orderCsvFieldLabel(f as OrderCsvField)} is required — it is the landmark, and it is the part of the address that makes a delivery findable. Delhivery's template leaves it optional; ours does not.`
                : `${orderCsvFieldLabel(f as OrderCsvField)} is required`,
          });
        }
      }
      if (missing.length > 0) {
        const first = g.rowNumbers[0] ?? 0;
        problems.set(first, [...(problems.get(first) ?? []), ...missing]);
      }

      if (g.lines.length > MAX_LINES_PER_ORDER) {
        const first = g.rowNumbers[0] ?? 0;
        problems.set(first, [
          ...(problems.get(first) ?? []),
          {
            field: 'externalRef',
            reason: `order "${g.ref}" has ${g.lines.length} lines; the limit is ${MAX_LINES_PER_ORDER}`,
          },
        ]);
      }

      const mode = g.order.paymentMode as PaymentMode | undefined;
      const cod = g.order.codAmount as number | undefined;
      if (mode === PaymentMode.COD && (cod === undefined || cod <= 0)) {
        const first = g.rowNumbers[0] ?? 0;
        problems.set(first, [
          ...(problems.get(first) ?? []),
          {
            field: 'codAmount',
            reason: `order "${g.ref}" is marked COD but states no amount to collect`,
          },
        ]);
      }
      if (mode === PaymentMode.PREPAID && cod !== undefined && cod > 0) {
        // Silently dropping it would send a parcel the seller expects to
        // be paid for and collect nothing.
        const first = g.rowNumbers[0] ?? 0;
        problems.set(first, [
          ...(problems.get(first) ?? []),
          {
            field: 'paymentMode',
            reason: `order "${g.ref}" is marked Prepaid but states a COD amount of ${cod} — say which one is true`,
          },
        ]);
      }

      if (problems.size > 0) {
        // The rows a seller has to fix, so a sibling is told WHICH row.
        const broken = [...problems.keys()].sort((a, b) => a - b).join(', ');
        for (let i = 0; i < g.rowNumbers.length; i++) {
          const rowNumber = g.rowNumbers[i] ?? 0;
          const raw = g.raws[i] ?? {};
          const own = problems.get(rowNumber);
          rowErrors.push({
            rowNumber,
            raw,
            errors:
              own !== undefined && own.length > 0
                ? own
                : [
                    {
                      field: 'externalRef',
                      reason: `not imported: another row of order "${g.ref}" (row${problems.size === 1 ? '' : 's'} ${broken}) has a problem to fix, and half an order is worse than none`,
                    },
                  ],
          });
        }
        continue;
      }

      const group = this.assemble(g.ref, g.rowNumbers, g.order, g.lines);
      const extras = buildCsvExtras(
        g.rowNumbers.map((rowNumber, idx) => ({ rowNumber, raw: g.raws[idx] ?? {} })),
        mapping,
      );
      if (extras !== undefined) group.csvExtras = extras;
      groups.push(group);
    }

    rowErrors.sort((a, b) => a.rowNumber - b.rowNumber);
    return { groups, rowErrors };
  }

  // ── internal ──────────────────────────────────────────────────────

  private refOf(
    raw: Record<string, string>,
    mapping: Partial<Record<OrderCsvField, string>>,
  ): string | null {
    const header = mapping.externalRef;
    if (header === undefined) return null;
    const v = raw[header];
    const t = v === undefined ? '' : v.trim();
    return t === '' ? null : t;
  }

  private groupsFor(byRef: Map<string, PendingGroup[]>, ref: string): PendingGroup[] {
    let list = byRef.get(ref);
    if (list === undefined) {
      list = [];
      byRef.set(ref, list);
    }
    return list;
  }

  private openFirst(byRef: Map<string, PendingGroup[]>, ref: string): PendingGroup {
    const created = this.newPending(ref);
    this.groupsFor(byRef, ref).push(created);
    return created;
  }

  private newPending(ref: string): PendingGroup {
    return {
      ref,
      rowNumbers: [],
      raws: [],
      lines: [],
      order: {},
      failures: new Map(),
      stated: new Set(),
    };
  }

  /** Order-level fields where `row` states a value different from the group's. */
  private conflictsWith(g: PendingGroup, row: CoercedOrderRow): CoerceError[] {
    const out: CoerceError[] = [];
    for (const field of GROUPED_FIELDS) {
      const v = row[field];
      if (v === undefined) continue;
      const held = g.order[field];
      if (held !== undefined && held !== v) {
        out.push({ field, reason: `${field} differs: "${String(held)}" vs "${String(v)}"` });
      }
    }
    return out;
  }

  private assemble(
    ref: string,
    rowNumbers: number[],
    order: Partial<Record<GroupedField, string | number | PaymentMode>>,
    lines: CoercedOrderLine[],
  ): CoercedOrderGroup {
    const str = (f: GroupedField): string | undefined => {
      const v = order[f];
      return typeof v === 'string' ? v : undefined;
    };
    const num = (f: GroupedField): number | undefined => {
      const v = order[f];
      return typeof v === 'number' ? v : undefined;
    };

    const group: CoercedOrderGroup = {
      externalRef: ref,
      rowNumbers,
      customerName: str('customerName') ?? '',
      customerPhone: str('customerPhone') ?? '',
      addressLine1: str('addressLine1') ?? '',
      addressLine2: str('addressLine2') ?? '',
      pinCode: str('pinCode') ?? '',
      lines,
    };
    const set = <K extends keyof CoercedOrderGroup>(key: K, v: CoercedOrderGroup[K]): void => {
      if (v !== undefined) group[key] = v;
    };
    set('notes', str('notes'));
    set('storeName', str('storeName'));
    set('landmark', str('landmark'));
    set('city', str('city'));
    set('state', str('state'));
    set('codAmount', num('codAmount'));
    set('advanceAmount', num('advanceAmount'));
    set('totalWeightGrams', num('totalWeightGrams'));
    const mode = order.paymentMode;
    if (mode === PaymentMode.COD || mode === PaymentMode.PREPAID) group.paymentMode = mode;
    const courier = order.requestedCourier;
    if (typeof courier === 'string') group.requestedCourier = courier as RequestedCourier;

    /*
      `Discount Value` → rupees.

      Delhivery's discount is a VALUE plus a TYPE. A flat one is already
      rupees; a percentage needs a base, and the only base the file gives
      is the goods total of this order — Σ(unit item price × qty) — so
      that is what it is applied to, and a group that states no unit price
      records no discount rather than a figure invented from a base we do
      not have.

      This never moves the COLLECTABLE: `codAmount` is authoritative and
      already has the discount inside it. `OrderService.create` keeps
      advance / delivery fee / discount as "the figures the collectable
      was built from" and re-applies none of them, which is exactly the
      readback this is for.
    */
    const df = num('deliveryFee');
    if (df !== undefined) group.deliveryFee = df;
    const dvl = num('declaredValue');
    if (dvl !== undefined) group.declaredValue = dvl;
    const discountValue = num('discountValue');
    if (discountValue !== undefined && discountValue > 0) {
      if (!isPercentageDiscount(str('discountType'))) {
        group.discountInr = discountValue;
      } else {
        const priced = lines.every((l) => l.retailUnitPrice !== undefined);
        if (priced) {
          const base = lines.reduce((s, l) => s + (l.retailUnitPrice ?? 0) * l.quantity, 0);
          group.discountInr = round2((base * discountValue) / 100);
        }
      }
    }
    return group;
  }
}
