import { shiprocketOrderMoney } from './shiprocket-order-money';
import { Injectable, Logger } from '@nestjs/common';
import { assertPublicHttpsUrl } from '../../../common/net/ssrf-guard';
import { DelhiveryAwbService } from '../../courier-delhivery/services/delhivery-awb.service';
import { DelhiveryServiceabilityService } from '../../courier-delhivery/services/delhivery-serviceability.service';
import { DelhiveryLabelService } from '../../courier-delhivery/services/delhivery-label.service';
import type { DelhiveryAwbRequest } from '../../courier-delhivery/types/delhivery.types';
import { ShiprocketClientService } from '../../courier-shiprocket/services/shiprocket-client.service';
import { ShiprocketHttpService } from '../../courier-shiprocket/services/shiprocket-http.service';
import { DelhiveryHttpService } from '../../courier-delhivery/services/delhivery-http.service';
import type { ShiprocketAwbRequest } from '../../courier-shiprocket/types/shiprocket.types';
import type { CourierCredentialActor } from '../../courier-shared/services/courier-credential.service';
import { CourierEnablementService } from '../../courier-shared/services/courier-enablement.service';

/** Courier codes with an integration behind them — every case of the
 *  `generate` switch. Anything else is a manual courier (CUR-8). */
const ADAPTER_COURIERS: ReadonlySet<string> = new Set(['delhivery', 'shiprocket']);

export interface DispatchAwbInput {
  readonly courierCode: string;
  readonly courierAccountId: string;
  readonly shipmentId: string;
  readonly shipmentNumber: string;
  readonly orderNumber: string;
  /**
   * Set only for a REPLACEMENT parcel (a rebook or supersede): its
   * sequence on the order. Shiprocket keys an order on our `order_id`,
   * and the first booking's id is still on their books after a cancel,
   * so a replacement books as `<order>-R<sequence>` there. Delhivery's
   * reference is unchanged.
   */
  readonly replacementSequence?: number;
  /**
   * The SELLER'S own order reference, when the order carries one.
   *
   * Delhivery captions the label's second barcode from the reference we
   * send as `order`, and the owner wants the seller's own reference
   * there rather than our shipment number (2026-11-10). Optional, and
   * absent/null means the shipment number exactly as before — a reverse
   * pickup, for instance, has no seller reference to send.
   *
   * It is a CAPTION, not an identity: it is unique only per (seller,
   * store) per ORD-9, so nothing may ever scan or match on it.
   */
  readonly sellerOrderRef?: string | null;
  readonly recipientName: string;
  readonly recipientPhoneE164: string;
  readonly addressLine1: string;
  readonly addressLine2: string;
  readonly city: string;
  readonly stateProvince: string;
  readonly postalCode: string;
  readonly countryCode: string;
  readonly totalWeightGrams: number;
  readonly declaredValueInr: string;
  readonly codAmountInr: string | null;
  readonly itemDescription: string;
  readonly items: ReadonlyArray<{
    readonly name: string;
    readonly sku: string;
    readonly quantity: number;
    readonly unitPriceInr: number;
  }>;

  /**
   * Book the RETURN leg, not a delivery.
   *
   * On the dispatcher rather than in Delhivery's own types (CUR-12): a
   * reverse pickup is a thing couriers do, not a Delhivery quirk, and
   * the caller must not have to know which one it is talking to. The
   * adapter decides what that means on the wire — for Delhivery it is
   * `payment_mode: 'Pickup'`.
   *
   * The addresses are NOT swapped by the caller: on a reverse leg the
   * recipient fields are where the parcel is COLLECTED and the account's
   * pickup location is where it goes. Swapping them here would marshal
   * the same intent twice, in two places, and they would eventually
   * disagree.
   */
  readonly isReverse?: boolean;

  /**
   * The carrier a policy already chose (CUR-17).
   *
   * Meaningful only to an AGGREGATOR — Shiprocket resells many carriers
   * and ranks them itself; Delhivery IS the carrier and has nothing to
   * choose. So this is optional on the dispatcher rather than a field
   * every caller must fill: the dispatcher is the one place that knows
   * which couriers the question even applies to, which is exactly what
   * CUR-12 asks it to know.
   */
  readonly courierCompanyId?: number;
  readonly lengthCm: number;
  readonly breadthCm: number;
  readonly heightCm: number;

  /**
   * RS-10 — the name the customer sees as the SELLER ("sold by" on the
   * courier's label), set ONLY when the order was sold by a reseller
   * store: then it is the store's name, never the underlying seller's.
   *
   * ABSENT for every other order, and absent means the courier payload
   * is exactly what it was before RS-10 — Delhivery's `seller_name`
   * stays the present-but-empty key their sample sends, Shiprocket gets
   * no `reseller_name` at all. Only the displayed name changes: the
   * pickup location, the return address and everything a courier
   * matches on are untouched.
   */
  readonly soldByName?: string;
}

export interface DispatchLabelInput {
  readonly courierCode: string;
  readonly courierAccountId: string;
  readonly awbNumber: string;
  /** Shiprocket's label endpoint takes THEIR parcel id, not the AWB. */
  readonly courierShipmentId: string | null;
}

export interface DispatchLabelResult {
  readonly bytes: Buffer;
  readonly mimeType: string;
}

export interface DispatchAwbResult {
  readonly ok: boolean;
  readonly awbNumber: string | null;
  /** Their id for the parcel, where they have one. Shiprocket's label,
   *  pickup and cancel endpoints key on it rather than on the AWB. */
  readonly courierShipmentId: string | null;
  /** Their id for the ORDER, where it differs from the parcel id.
   *  Shiprocket's portal searches on this one, so it is what an
   *  operator needs to find the parcel on their side. Null for a
   *  courier that has only one number. */
  readonly courierOrderId: string | null;
  /**
   * WHICH CARRIER took it, when the courier is an AGGREGATOR.
   *
   * Shiprocket's assign reply has named the carrier all along
   * (`response.data.courier_name`, e.g. "Blue Dart Air") and their own
   * client already parsed it — this result had nowhere to put it, so it
   * was read and thrown away on every booking. That is the one fact a
   * POD chase, a cost query and "why is this parcel slow" all begin
   * from, and it is unrecoverable afterwards: nothing else on our side
   * records it, and their reply is not stored.
   *
   * NULL for Delhivery, who IS the carrier — booking with them answers
   * both questions at once, so inventing a value there would only be a
   * copy of `courierCode` that could drift from it.
   */
  readonly carrierName: string | null;
  /** TRUE means "try again later"; FALSE means "this courier will not
   *  carry it", which is what makes failover and supersede correct. */
  readonly serviceable: boolean;
  readonly errorCode: string | null;
  readonly errorMessage: string | null;
}

/**
 * One AWB request, whichever courier answers it.
 *
 * The AWB saga should not contain a branch per courier — that is how the
 * saga's own logic (CUR-2's failure isolation, CUR-9's once-only gate)
 * ends up subtly different for each one. This is the only place that
 * knows Delhivery takes one call and Shiprocket takes two, or that one
 * returns a waybill string and the other a numeric shipment id.
 *
 * ── THE SHAPE THE CALLER NEEDS ───────────────────────────────────────
 * `serviceable` is the load-bearing field, and it means the same thing
 * for both: false is "this courier will not carry this parcel", which
 * justifies trying another one and eventually superseding; true is "ask
 * again later", which must NOT derail the order (CUR-2b — an unpicked
 * order pushed into manual placement is then refused by CUR-8 for
 * lacking phase-2 reservations).
 */
@Injectable()
export class CourierAwbDispatchService {
  private readonly logger = new Logger(CourierAwbDispatchService.name);

  constructor(
    private readonly delhivery: DelhiveryAwbService,
    private readonly delhiveryPins: DelhiveryServiceabilityService,
    private readonly delhiveryLabel: DelhiveryLabelService,
    private readonly shiprocket: ShiprocketClientService,
    private readonly delhiveryHttp: DelhiveryHttpService,
    private readonly shiprocketHttp: ShiprocketHttpService,
    private readonly enablement: CourierEnablementService,
  ) {}

  async generate(
    input: DispatchAwbInput,
    actor: CourierCredentialActor,
  ): Promise<DispatchAwbResult> {
    // ── THE INTAKE SWITCH, CHECKED WHERE THE PARCEL IS ACTUALLY BOOKED
    // The distribution paths already honoured `Courier.isActive`, and
    // this one did not — so a shipment that reached here already
    // carrying a courier code (a seller link made before the courier
    // was switched off, a supersede replacement, a manual re-run) would
    // still be booked with them. The routing layer deciding correctly
    // is not the same as the booking layer refusing.
    //
    // Reported as not-serviceable so the saga does what it does for any
    // courier that will not carry a parcel: offer it to another, then
    // route it to a human. NOT as a transient failure, which would
    // retry a switch somebody turned off on purpose.
    // ── NO ADAPTER FIRST, BEFORE THE INTAKE SWITCH ───────────────────
    // A courier with no integration (`manual`) is a DESTINATION, never a
    // carrier to book (CUR-8). Checked ahead of `isActive` because the
    // two answers route differently in the saga: COURIER_DISABLED is a
    // refusal and FAILS OVER (CUR-16), NO_ADAPTER never does. `manual`
    // is routinely switched off, so with the old order a seller pinned
    // to manual had their parcel failed over and booked with a live
    // courier — the one outcome that pin exists to prevent.
    if (!this.hasAdapter(input.courierCode)) {
      return this.noAdapter(input);
    }

    if (!(await this.enablement.canTakeNewParcels(input.courierCode))) {
      this.logger.warn(
        { courierCode: input.courierCode, shipmentId: input.shipmentId },
        'Courier is switched off for new parcels; not booking with them',
      );
      return {
        ok: false,
        awbNumber: null,
        courierShipmentId: null,
        courierOrderId: null,
        carrierName: null,
        serviceable: false,
        errorCode: 'COURIER_DISABLED',
        errorMessage: `${input.courierCode} is switched off for new parcels`,
      };
    }

    switch (input.courierCode) {
      case 'shiprocket':
        return this.viaShiprocket(input);
      case 'delhivery':
        return this.viaDelhivery(input, actor);
      default:
        return this.noAdapter(input);
    }
  }

  /**
   * Is there an integration behind this courier code at all? The ONE
   * place that knows (CUR-12) — the saga asks this rather than testing
   * for `'manual'`, so a second manual carrier inherits the rule.
   */
  hasAdapter(courierCode: string): boolean {
    return ADAPTER_COURIERS.has(courierCode);
  }

  /** Every courier code with an adapter — for a query that must ask only
   *  about couriers a label (or booking) can be fetched from. */
  adapterCourierCodes(): readonly string[] {
    return [...ADAPTER_COURIERS];
  }

  /**
   * A courier with no adapter is a MANUAL courier by definition (CUR-8)
   * — somebody books it by hand. Reported as not-serviceable-by-us so
   * the saga routes it to a person rather than retrying an integration
   * that does not exist, and as NO_ADAPTER so it never fails over.
   */
  private noAdapter(input: DispatchAwbInput): DispatchAwbResult {
    this.logger.warn(
      { courierCode: input.courierCode, shipmentId: input.shipmentId },
      'No adapter for this courier; routing to manual placement',
    );
    return {
      ok: false,
      awbNumber: null,
      courierShipmentId: null,
      courierOrderId: null,
      carrierName: null,
      serviceable: false,
      errorCode: 'NO_ADAPTER',
      errorMessage: `${input.courierCode} has no integration — book it by hand`,
    };
  }

  /**
   * The label, whichever courier issued it — always as BYTES.
   *
   * CUR-6 says the label lives in OUR Spaces, and the two couriers make
   * that differently hard: Delhivery returns the PDF, Shiprocket returns
   * a URL to a file on their storage. Handing the caller a URL would
   * quietly satisfy the code and break the rule — their link expires,
   * and when it does the label a packer needs is gone. So the URL is
   * downloaded here and the caller only ever sees bytes.
   */
  /**
   * The carrier's routing code for a destination pincode, or null.
   *
   * It lives HERE because CUR-12 keeps courier-code branches at the
   * adapter boundary: a `=== 'delhivery'` upstream of this file is the
   * thing the parity spec exists to catch, and it caught exactly that
   * when this logic was first written into AwbGenerationService.
   *
   * Only reached when the booking response did not carry one and the
   * label still needs it. Best-effort: a carrier with no such lookup,
   * or a lookup that fails, answers null and the label says so.
   */
  async sortCodeFor(
    input: { readonly courierCode: string; readonly pincode: string; readonly awbNumber: string },
    actor: CourierCredentialActor,
  ): Promise<string | null> {
    if (input.courierCode !== 'delhivery') return null;

    // THIS parcel's own slip first. A pincode lookup answers for the
    // destination in general; the slip answers for the box, and when
    // they disagree the box is what its hub sorts by (owner,
    // 2026-11-12). Both are read as DATA — never by parsing their PDF.
    const fromSlip = await this.delhiveryLabel.fetchSortCode(input.awbNumber, actor);
    if (fromSlip !== null) return fromSlip;

    const pin = await this.delhiveryPins.describePin(input.pincode, actor);
    const code = (pin.sortCode ?? '').trim();
    return code === '' ? null : code;
  }

  async fetchLabel(
    input: DispatchLabelInput,
    actor: CourierCredentialActor,
  ): Promise<DispatchLabelResult> {
    if (input.courierCode === 'shiprocket') {
      if (input.courierShipmentId === null) {
        throw new Error('SHIPROCKET_LABEL_NEEDS_SHIPMENT_ID');
      }
      const { url, message } = await this.shiprocket.fetchLabel(
        input.courierShipmentId,
        input.courierAccountId,
      );
      if (url === null) {
        throw new Error(`SHIPROCKET_LABEL_UNAVAILABLE${message === null ? '' : `: ${message}`}`);
      }
      // A URL out of a courier RESPONSE, fetched from inside the droplet,
      // whose bytes we store and later presign for a seller to open — the
      // same shape as a seller-supplied webhook URL, so it takes the same
      // guard. `redirect: 'error'` is the other half: the guard resolves
      // the host it was handed, and a redirect reaches one it never saw.
      const safe = await assertPublicHttpsUrl(url);
      const res = await fetch(safe, { redirect: 'error' });
      if (!res.ok) {
        throw new Error(`SHIPROCKET_LABEL_FETCH_${res.status}`);
      }
      return {
        bytes: Buffer.from(await res.arrayBuffer()),
        mimeType: res.headers.get('content-type') ?? 'application/pdf',
      };
    }
    // Delhivery, and anything without an adapter: a manual courier has
    // no label to fetch, and asking Delhivery for one under a different
    // courier's AWB is how a wrong label reaches a real parcel.
    if (input.courierCode !== 'delhivery') {
      throw new Error(`NO_LABEL_ADAPTER:${input.courierCode}`);
    }
    return this.delhiveryLabel.fetchLabel(input.awbNumber, actor);
  }

  /**
   * Is this courier answering from a STUB rather than from itself?
   *
   * ── WHY THE CALLER HAS TO ASK ────────────────────────────────────
   * Stub mode returns a FABRICATED success — a made-up waybill, derived
   * from the shipment id. That is exactly right in dev and CI, and it
   * is a trap the moment one courier is live and another is not: a
   * parcel the live courier refuses would fail over to the stubbed one,
   * come back "booked" with an AWB nobody issued, and be dispatched.
   * Stock decrements, the customer is told it shipped, and no van is
   * ever coming. It surfaces as a parcel that simply never moves.
   *
   * So a stub answer may decide a TEST, never a real routing decision
   * taken alongside a live courier.
   */
  async isStubMode(courierCode: string): Promise<boolean> {
    switch (courierCode) {
      case 'shiprocket':
        return this.shiprocketHttp.isStubMode();
      case 'delhivery':
        return this.delhiveryHttp.isStubMode();
      default:
        // No adapter at all — nothing to stub, and never a failover
        // target either way.
        return true;
    }
  }

  private async viaDelhivery(
    input: DispatchAwbInput,
    actor: CourierCredentialActor,
  ): Promise<DispatchAwbResult> {
    const req: DelhiveryAwbRequest = {
      // Delhivery's reverse IS a booking with payment_mode 'Pickup'.
      ...(input.isReverse === true ? { isReverse: true } : {}),
      shipmentNumber: input.shipmentNumber,
      // The label's second barcode caption. Spread conditionally so a
      // caller that does not set it (the reverse-pickup booking) sends
      // a payload byte-identical to before.
      ...(input.sellerOrderRef === undefined || input.sellerOrderRef === null
        ? {}
        : { sellerOrderRef: input.sellerOrderRef }),
      recipientName: input.recipientName,
      recipientPhoneE164: input.recipientPhoneE164,
      addressLine1: input.addressLine1,
      addressLine2: input.addressLine2,
      city: input.city,
      stateProvince: input.stateProvince,
      postalCode: input.postalCode,
      countryCode: input.countryCode,
      totalWeightGrams: input.totalWeightGrams,
      declaredValueInr: input.declaredValueInr,
      codAmountInr: input.codAmountInr,
      itemDescription: input.itemDescription,
      /*
        THE BOX SIZE. Dropped here until 2026-09-09, which is how a live
        parcel came to read `0 x 0 x 0 cm` on Delhivery's own panel.

        Everything around this was already right: DispatchAwbInput
        carries the three fields, AwbGenerationService fills them with a
        modest default when the box was never measured, and
        DelhiveryAwbService is ready to send shipment_length/width/height
        — but CONDITIONALLY on each being defined. Omitting them here
        made them undefined there, the conditional spread dropped them,
        and nothing anywhere complained.

        The comment on that default even reasons about DELHIVERY ("their
        API requires dimensions and refuses a zero") while Shiprocket was
        the only courier receiving it.

        It costs money rather than breaking: Delhivery prices on
        volumetric weight when it exceeds the actual, so with no
        dimensions they either bill on weight alone or re-measure at the
        hub and correct the invoice later — which surfaces as unexplained
        variance in the wallet reconciliation rather than as an error.
      */
      lengthCm: input.lengthCm,
      // Delhivery calls the second axis `width`, Shiprocket calls it
      // `breadth`. Same box; the dispatcher is where that stops mattering.
      widthCm: input.breadthCm,
      heightCm: input.heightCm,
      // RS-10: a reseller store's name as `seller_name` ("sold by" on
      // the label). Absent for any other order, so its payload is
      // byte-identical to before.
      ...(input.soldByName === undefined ? {} : { sellerName: input.soldByName }),
    };
    const r = await this.delhivery.generateAwb(req, actor, input.courierAccountId);
    return {
      ok: r.ok,
      awbNumber: r.ok ? r.awbNumber : null,
      // Delhivery's waybill IS the identifier for everything after.
      courierShipmentId: null,
      courierOrderId: null,
      carrierName: null,
      serviceable: r.ok ? true : r.serviceable,
      errorCode: r.ok ? null : (r.errorCode ?? null),
      errorMessage: r.ok ? null : (r.errorMessage ?? null),
    };
  }

  private async viaShiprocket(input: DispatchAwbInput): Promise<DispatchAwbResult> {
    /*
      ── THE RETURN LEG IS BUILT NOW (2026-09-19) ────────────────────

      This used to answer `REVERSE_NOT_SUPPORTED`, which meant a
      customer return on a Shiprocket parcel could never be collected:
      `ReversePickupBookingService` raised a HIGH issue and the goods
      stayed with the customer. The owner's decision is that the courier
      who delivered it collects it — one account, one cost trail.

      `isReverse` is passed STRAIGHT THROUGH to the adapter, exactly as
      it is for Delhivery. What a reverse means on the wire is the
      adapter's business (CUR-12): for Delhivery it is
      `payment_mode: 'Pickup'`, for Shiprocket a different endpoint with
      the address naming inverted. Neither shape belongs here.

      The addresses are NOT swapped by this dispatcher, for the reason
      `DispatchAwbInput.isReverse` already states: on a reverse leg the
      recipient fields are where the parcel is COLLECTED, and marshalling
      that intent twice is how the two copies come to disagree.
    */
    const money = shiprocketOrderMoney({
      codAmountInr: input.codAmountInr,
      declaredValueInr: input.declaredValueInr,
      items: input.items,
    });
    const req: ShiprocketAwbRequest = {
      ...(input.isReverse === true ? { isReverse: true } : {}),
      shipmentId: input.shipmentId,
      orderNumber:
        input.replacementSequence === undefined
          ? input.orderNumber
          : `${input.orderNumber}-R${input.replacementSequence}`,
      recipient: {
        name: input.recipientName,
        addressLine1: input.addressLine1,
        addressLine2: input.addressLine2,
        city: input.city,
        state: input.stateProvince,
        pincode: input.postalCode,
        phoneE164: input.recipientPhoneE164,
        email: null,
      },
      // COD: the total Shiprocket has the courier collect IS the COD
      // amount — it was the declared value (5 Dec 2026, ₹1,400 asked for
      // a ₹1,000 parcel). See `shiprocketOrderMoney`.
      items: input.items.map((i, k) => ({
        name: i.name,
        sku: i.sku,
        quantity: i.quantity,
        unitPriceInr: money.unitPricesInr[k] ?? i.unitPriceInr,
      })),
      paymentMode: input.codAmountInr !== null ? 'COD' : 'PREPAID',
      subTotalInr: money.subTotalInr,
      weightGrams: input.totalWeightGrams,
      lengthCm: input.lengthCm,
      breadthCm: input.breadthCm,
      heightCm: input.heightCm,
      // RS-10: the reseller store's name. Absent for any other order.
      ...(input.soldByName === undefined ? {} : { resellerName: input.soldByName }),
    };
    const r = await this.shiprocket.generateAwb(
      req,
      input.courierAccountId,
      input.courierCompanyId,
    );
    if (r.ok) {
      return {
        ok: true,
        awbNumber: r.awbNumber,
        courierShipmentId: r.courierShipmentId,
        courierOrderId: r.courierOrderId,
        carrierName: r.courierName,
        serviceable: true,
        errorCode: null,
        errorMessage: null,
      };
    }
    return {
      ok: false,
      awbNumber: null,
      courierShipmentId: null,
      courierOrderId: null,
      carrierName: null,
      // Their two failure kinds map onto the one field the saga reads.
      serviceable: r.failure === 'TRANSIENT',
      errorCode: r.failure,
      errorMessage: r.message,
    };
  }
}
