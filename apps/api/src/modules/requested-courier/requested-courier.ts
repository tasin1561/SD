/**
 * The courier a CLIENT asks for on one order (owner, 2027-01-02).
 *
 * `null` in the database is DEFAULT: Skydrop chooses, exactly as before
 * this existed. OTHER is manual placement: our team books it by hand.
 *
 * Not to be confused with `CourierChoiceService` (CUR-17), which picks a
 * carrier INSIDE an aggregator after the courier is already settled.
 */
export const REQUESTED_COURIERS = ['DEFAULT', 'DELHIVERY', 'SHIPROCKET', 'OTHER'] as const;
export type RequestedCourier = (typeof REQUESTED_COURIERS)[number];
/** What `orders.requested_courier` may hold; DEFAULT is stored as null. */
export type StoredRequestedCourier = Exclude<RequestedCourier, 'DEFAULT'>;

/** Our courier code behind each choice (`couriers.code`). */
const COURIER_CODE: Readonly<Record<StoredRequestedCourier, string>> = {
  DELHIVERY: 'delhivery',
  SHIPROCKET: 'shiprocket',
  OTHER: 'manual',
};

const LABEL: Readonly<Record<RequestedCourier, string>> = {
  DEFAULT: 'Default',
  DELHIVERY: 'Delhivery',
  SHIPROCKET: 'Shiprocket',
  OTHER: 'Other',
};

export function requestedCourierLabel(c: RequestedCourier): string {
  return LABEL[c];
}

/** The stored column → a choice, or null for Default and anything unknown. */
export function asStoredRequestedCourier(
  raw: string | null | undefined,
): StoredRequestedCourier | null {
  return raw === 'DELHIVERY' || raw === 'SHIPROCKET' || raw === 'OTHER' ? raw : null;
}

export function courierCodeForRequest(c: StoredRequestedCourier): string {
  return COURIER_CODE[c];
}

/**
 * A spreadsheet cell → a choice. Null when the word is not one we know,
 * which the caller refuses by name: guessing a courier books a real parcel
 * with somebody the client did not ask for.
 */
export function parseRequestedCourier(raw: string): RequestedCourier | null {
  switch (raw.toLowerCase().replace(/[^a-z]/g, '')) {
    case 'delhivery':
      return 'DELHIVERY';
    case 'shiprocket':
      return 'SHIPROCKET';
    case 'other':
    case 'others':
    case 'manual':
    case 'manualplacement':
      return 'OTHER';
    case 'default':
    case 'auto':
    case 'automatic':
      return 'DEFAULT';
    default:
      return null;
  }
}

export function requestedCourierProblem(raw: string): string {
  return `Courier must be Delhivery, Shiprocket, Other or Default: "${raw}"`;
}
