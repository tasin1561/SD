import { Injectable, Logger } from '@nestjs/common';
import { sanitiseForDelhivery } from '../../courier-delhivery/services/delhivery-awb.service';
import { DelhiveryShipmentEditService } from '../../courier-delhivery/services/delhivery-shipment-edit.service';
import {
  DelhiveryEwaybillService,
  EWAYBILL_THRESHOLD_INR,
} from '../../courier-delhivery/services/delhivery-ewaybill.service';
import { DelhiveryPickupService } from '../../courier-delhivery/services/delhivery-pickup.service';
import { DelhiveryWarehouseService } from '../../courier-delhivery/services/delhivery-warehouse.service';
import { ShiprocketClientService } from '../../courier-shiprocket/services/shiprocket-client.service';
import {
  shiprocketPickupStanding,
  type ShiprocketPickupStanding,
} from '../../courier-shiprocket/services/shiprocket-pickup-status';
import type { CourierCredentialActor } from '../../courier-shared/services/courier-credential.service';
import { DelhiveryHttpService } from '../../courier-delhivery/services/delhivery-http.service';
import { ShiprocketHttpService } from '../../courier-shiprocket/services/shiprocket-http.service';
import { EnvService } from '../../../config/env.service';

export interface OpsActionResult {
  readonly success: boolean;
  readonly message: string | null;
}

export interface PickupDispatchInput {
  readonly courierCode: string;
  readonly courierAccountId: string | null;
  /** Must match a location registered with THAT courier, exactly. */
  readonly pickupLocation: string;
  readonly pickupDate: string;
  readonly pickupTime: string;
  readonly expectedPackageCount: number;
  /** Shiprocket schedules a pickup for a specific parcel, not for a
   *  location and a day — see the note on `requestPickup` below. */
  readonly courierShipmentIds: readonly string[];
  /**
   * Read each parcel's status and report it, but book nothing — the
   * hourly check when the courier's auto-pickup switch is off
   * (CUR-10: no physical-world call nobody switched on).
   */
  readonly checkOnly?: boolean;
}

/**
 * What happened to ONE parcel of a per-parcel pickup (Shiprocket).
 *
 * - BOOKED          asked for, and the courier scheduled it.
 * - ALREADY_BOOKED  the courier already has a pickup for it: not re-asked.
 * - COLLECTED       the courier already has the parcel: not asked.
 * - NEEDS_REBOOK    cancelled / excepted at the courier: not asked, and
 *                   nobody is coming — a person must rebook it.
 * - REFUSED         asked for, and the courier said no (message says why).
 * - NOT_BOOKED      waiting for a pickup, not asked for (`checkOnly`).
 */
export interface ParcelPickupOutcome {
  readonly courierShipmentId: string;
  readonly outcome:
    | 'BOOKED'
    | 'ALREADY_BOOKED'
    | 'COLLECTED'
    | 'NEEDS_REBOOK'
    | 'REFUSED'
    | 'NOT_BOOKED';
  /** The courier's own status label, when it could be read. */
  readonly courierStatus: string | null;
  readonly message: string | null;
}

export interface WarehouseDispatchInput {
  readonly courierCode: string;
  readonly courierAccountId: string | null;
  readonly name: string;
  readonly phone: string;
  readonly pin: string;
  readonly address: string;
  readonly city: string;
  readonly state: string;
  readonly country: string;
  readonly email: string;
  /** Where undelivered parcels come back to; may equal the pickup
   *  address. Delhivery requires it; Shiprocket takes the pickup
   *  address as the return address, so it is unused there. */
  readonly returnAddress: string;
}

const manualCourier = (courierCode: string, verb: string): OpsActionResult => ({
  success: false,
  message: `${courierCode} is booked by hand — ${verb} directly with them`,
});

/**
 * The physical-world courier actions, whichever courier has the parcel.
 *
 * Same reasoning as the AWB and NDR dispatchers: `courier-ops` owns the
 * things that must happen identically — the audit row, the operator
 * attribution, the one-open-pickup-per-location-per-day claim — and
 * none of that should be written twice with a chance of drifting.
 *
 * ── THE ONE ASYMMETRY WORTH KNOWING ABOUT ────────────────────────────
 * Delhivery schedules a pickup for a LOCATION and a DAY: one request
 * covers every parcel waiting there, which is why our
 * `courier_pickup_requests` row is keyed on (courier, warehouse, date).
 * Shiprocket schedules per PARCEL. So a Shiprocket "pickup" is a loop
 * over the day's parcels, and it reports partial success honestly
 * rather than collapsing to a boolean — twelve of fifteen parcels
 * scheduled is a real state an operator has to be able to see.
 */
@Injectable()
export class CourierOpsDispatchService {
  private readonly logger = new Logger(CourierOpsDispatchService.name);

  constructor(
    private readonly delhiveryEdit: DelhiveryShipmentEditService,
    private readonly delhiveryEwaybill: DelhiveryEwaybillService,
    private readonly delhiveryPickup: DelhiveryPickupService,
    private readonly delhiveryWarehouse: DelhiveryWarehouseService,
    private readonly shiprocket: ShiprocketClientService,
    private readonly delhiveryHttp: DelhiveryHttpService,
    private readonly shiprocketHttp: ShiprocketHttpService,
    private readonly env: EnvService,
  ) {}

  /**
   * In production, is this courier answering from its STUB? A stub
   * reports every write as a success before any guard runs (Delhivery's
   * edit/cancel, Shiprocket's cancel), so a write it "accepts" never
   * reached the courier — and anything we RECORD on the strength of that
   * reply is false. The same rule the label leg applies (COURIER_STUBBED,
   * CUR-15's spirit): outside production a stub is the point.
   */
  async isStubbedInProduction(courierCode: string): Promise<boolean> {
    if (!this.env.isProduction) return false;
    switch (courierCode) {
      case 'delhivery':
        return this.delhiveryHttp.isStubMode();
      case 'shiprocket':
        return this.shiprocketHttp.isStubMode();
      default:
        return false;
    }
  }

  /** Cancel a live consignment. */
  async cancel(
    courierCode: string,
    courierAccountId: string | null,
    awbNumber: string,
    actor: CourierCredentialActor,
  ): Promise<OpsActionResult> {
    switch (courierCode) {
      case 'shiprocket': {
        if (courierAccountId === null) {
          return { success: false, message: 'No Shiprocket account recorded on this shipment' };
        }
        const r = await this.shiprocket.cancelShipment(awbNumber, courierAccountId);
        return { success: r.ok, message: r.message };
      }
      case 'delhivery': {
        const r = await this.delhiveryEdit.cancel(awbNumber, actor);
        return { success: r.success, message: r.message };
      }
      default:
        return manualCourier(courierCode, 'cancel it');
    }
  }

  /**
   * The name and address a correction at this courier would REPLACE, so a
   * form can open filled with exactly that text.
   *
   * Shiprocket's edit replaces line 1 and re-sends line 2 as it stands, so
   * joining them would print line 2 twice. Delhivery holds ONE string,
   * without the characters it refuses.
   */
  editableRecipient(
    courierCode: string,
    d: {
      readonly name: string;
      readonly addressLine1: string;
      readonly addressLine2: string | null;
    },
  ): { name: string; address: string; addressLine2: string | null } {
    const line2 = (d.addressLine2 ?? '').trim();
    if (courierCode === 'shiprocket') {
      return { name: d.name, address: d.addressLine1, addressLine2: line2 === '' ? null : line2 };
    }
    return {
      name: sanitiseForDelhivery(d.name),
      address: sanitiseForDelhivery([d.addressLine1, line2].filter(Boolean).join(', ')),
      addressLine2: null,
    };
  }

  /**
   * Correct the consignee details on a live parcel.
   *
   * `productsDesc` is Delhivery-only: Shiprocket has no field for it and
   * dropping it silently would let an operator believe they had changed
   * something they had not.
   */
  async edit(
    input: {
      readonly courierCode: string;
      readonly courierAccountId: string | null;
      readonly courierShipmentId: string | null;
      /** Shiprocket's address update keys on their ORDER id, not the
       *  parcel id — the parcel id is refused as invalid. */
      readonly courierOrderId?: string | null;
      /** The destination as it stands. Their endpoint validates the
       *  whole shipping block, so a one-line edit is merged over this. */
      readonly currentDestination?: {
        readonly name: string;
        readonly addressLine1: string;
        readonly addressLine2: string | null;
        readonly city: string;
        readonly stateProvince: string;
        readonly postalCode: string;
        readonly phoneE164: string;
        readonly email: string | null;
      };
      readonly awbNumber: string;
      readonly name?: string;
      readonly phone?: string;
      readonly address?: string;
      readonly productsDesc?: string;
    },
    actor: CourierCredentialActor,
  ): Promise<OpsActionResult> {
    switch (input.courierCode) {
      case 'shiprocket': {
        if (
          input.courierAccountId === null ||
          input.courierOrderId === null ||
          input.courierOrderId === undefined ||
          input.currentDestination === undefined
        ) {
          // Named separately from the parcel id, because the ORDER id is
          // the one their address endpoint keys on and a parcel booked
          // before we started persisting it has none.
          return {
            success: false,
            message:
              'This parcel carries no Shiprocket order id, so their address endpoint cannot ' +
              'address it. Change it in their panel, or cancel and rebook.',
          };
        }
        /*
          THE DESCRIPTION CANNOT CHANGE, BUT THE REST STILL CAN.

          Measured against the live API on 2026-09-09, because the old
          claim came from their docs and the NDR path had already proved
          those wrong once:

            update/adhoc BEFORE an AWB  → 200, the name changes, and
              every field we did not send is PRESERVED (they answer
              `partially_update` and name what they refused)
            update/adhoc AFTER an AWB   → 400 "Order update not allowed"

          Our edit path only ever runs on a parcel that HAS a waybill, so
          the refusal is real rather than assumed. What was wrong was the
          BLAST RADIUS: this refused the entire edit whenever a
          description was included, so an operator correcting a wrong
          flat number AND tidying the description lost the flat number
          too — the part that would have worked.

          Now the consignee half is applied and the description is
          reported as the one thing that did not land. That mirrors
          Shiprocket's own `not_updated_fields` shape, which is the right
          instinct: say precisely what did not happen instead of refusing
          everything.
        */
        const consigneeChanged =
          input.name !== undefined || input.phone !== undefined || input.address !== undefined;
        if (input.productsDesc !== undefined && !consigneeChanged) {
          return {
            success: false,
            message:
              'Shiprocket will not change a product description once a waybill exists ' +
              '("Order update not allowed"). Cancel and rebook if it must change.',
          };
        }
        const r = await this.shiprocket.editShipment(
          {
            courierOrderId: input.courierOrderId,
            current: input.currentDestination,
            ...(input.name === undefined ? {} : { name: input.name }),
            ...(input.phone === undefined ? {} : { phone: input.phone }),
            ...(input.address === undefined ? {} : { address: input.address }),
          },
          input.courierAccountId,
        );
        if (input.productsDesc !== undefined) {
          // Partial: whatever the consignee edit did, plus the honest
          // note. Reported as a FAILURE when the consignee edit itself
          // failed, so a half-applied change never reads as done.
          return {
            success: r.ok,
            message:
              `${r.message ?? 'Consignee details updated.'} The product description was NOT ` +
              'changed — Shiprocket refuses that once a waybill exists. Cancel and rebook if it must change.',
          };
        }
        return { success: r.ok, message: r.message };
      }
      case 'delhivery': {
        const r = await this.delhiveryEdit.edit(
          {
            awbNumber: input.awbNumber,
            ...(input.name === undefined ? {} : { name: input.name }),
            ...(input.phone === undefined ? {} : { phone: input.phone }),
            ...(input.address === undefined ? {} : { address: input.address }),
            ...(input.productsDesc === undefined ? {} : { productsDesc: input.productsDesc }),
          },
          actor,
        );
        return { success: r.success, message: r.message };
      }
      default:
        return manualCourier(input.courierCode, 'change the address');
    }
  }

  /**
   * Attach an e-way bill number to a live consignment.
   *
   * ── WHY THIS IS HERE AND NOT A DIRECT ADAPTER CALL ───────────────
   * It used to be one: `CourierShipmentActionService.attachEwaybill`
   * called Delhivery's e-way bill endpoint with NO courier branch at
   * all. So a Shiprocket (or manual) parcel's number was sent to
   * DELHIVERY'S account, under a waybill Delhivery never issued — a
   * live write against the wrong carrier, recorded in our audit as a
   * success. CUR-12: the courier is reached through a dispatcher, and
   * a courier with no support is refused BY NAME, never handed to
   * somebody else's API.
   *
   * ── WHY SHIPROCKET IS REFUSED RATHER THAN BUILT ──────────────────
   * An e-way bill is required above ₹50,000 (`EWAYBILL_THRESHOLD_INR`)
   * and nothing Skydrop ships comes near that — the owner's own figure
   * is that no parcel exceeds ₹10,000. Building a second courier's
   * e-way bill integration would be building for a case that does not
   * occur. The Delhivery leg stays because it already exists and is
   * proven; the day a parcel crosses the threshold on Shiprocket, THIS
   * is the one place that has to learn about it.
   */
  async attachEwaybill(
    input: {
      readonly courierCode: string;
      readonly awbNumber: string;
      readonly invoiceNumber: string;
      readonly ewaybillNumber: string;
    },
    actor: CourierCredentialActor,
  ): Promise<OpsActionResult> {
    switch (input.courierCode) {
      case 'delhivery': {
        const r = await this.delhiveryEwaybill.update(
          {
            awbNumber: input.awbNumber,
            invoiceNumber: input.invoiceNumber,
            ewaybillNumber: input.ewaybillNumber,
          },
          actor,
        );
        return { success: r.success, message: r.message };
      }
      case 'shiprocket':
        return {
          success: false,
          message:
            'Shiprocket e-way bill attachment is not implemented. Nothing Skydrop ships reaches ' +
            `the ₹${EWAYBILL_THRESHOLD_INR.toLocaleString('en-IN')} threshold, so this was never built — ` +
            'add it on their panel, or tell us if parcels above the threshold are now normal.',
        };
      default:
        return manualCourier(input.courierCode, 'attach the e-way bill');
    }
  }

  /**
   * Does this courier's pickup call need a registered LOCATION NAME?
   *
   * Delhivery schedules for a location and a day, and matches that name
   * byte for byte — so booking without one is impossible. Shiprocket
   * schedules per PARCEL: their `generate/pickup` call takes shipment
   * ids and nothing else, so a location name is neither sent nor used.
   *
   * Asked here rather than tested at the call site because it is the
   * same fact as `schedulesPerParcel` seen from the other side, and the
   * pickup service used to demand a DELHIVERY-keyed location name from
   * every courier — which refused a Shiprocket pickup that would have
   * worked, quoting a setting that has nothing to do with it.
   */
  pickupNeedsLocationName(courierCode: string): boolean {
    return courierCode === 'delhivery';
  }

  /**
   * Every courier whose van can be asked for at all — the `requestPickup`
   * switch, as a list.
   *
   * The pickup service tested `!== 'delhivery' && !== 'shiprocket'`
   * itself, which is this switch restated at the call site and drifts
   * the moment a third courier is added on one side and not the other.
   */
  pickupCourierCodes(): readonly string[] {
    return ['delhivery', 'shiprocket'];
  }

  /**
   * Does this courier want the day's PARCELS rather than a headcount?
   *
   * The other half of the asymmetry in the class doc. The caller
   * resolves which parcels are waiting (our question, not the
   * adapter's) but must know whether to bother asking.
   */
  pickupSchedulesPerParcel(courierCode: string): boolean {
    return courierCode === 'shiprocket';
  }

  /**
   * One parcel's status as the COURIER shows it, and what that means for
   * its pickup. Null for a courier that has no per-parcel status read, or
   * when the read fails. A read, never a write.
   */
  async readParcelStatus(
    courierCode: string,
    courierAccountId: string,
    courierShipmentId: string,
  ): Promise<{ label: string | null; standing: ShiprocketPickupStanding } | null> {
    switch (courierCode) {
      case 'shiprocket': {
        const label = await this.shiprocket.fetchShipmentStatus(
          courierShipmentId,
          courierAccountId,
        );
        return { label, standing: shiprocketPickupStanding(label) };
      }
      default:
        return null;
    }
  }

  /** The prepaid wallet balance in rupees, for a courier that has one. */
  async readWalletBalance(courierCode: string, courierAccountId: string): Promise<number | null> {
    switch (courierCode) {
      case 'shiprocket':
        return this.shiprocket.fetchWalletBalance(courierAccountId);
      default:
        return null;
    }
  }

  /**
   * Ask for a collection.
   *
   * Delhivery: one call for the location and day. Shiprocket: one call
   * per parcel, so the result counts what actually got scheduled.
   */
  async requestPickup(
    input: PickupDispatchInput,
    actor: CourierCredentialActor,
  ): Promise<
    OpsActionResult & {
      pickupId: string | null;
      scheduled: number;
      failed: number;
      /** Per parcel, for a courier that books per parcel. Absent otherwise. */
      parcels?: readonly ParcelPickupOutcome[];
    }
  > {
    switch (input.courierCode) {
      case 'shiprocket': {
        if (input.courierAccountId === null) {
          return {
            success: false,
            message: 'No Shiprocket account recorded for this pickup',
            pickupId: null,
            scheduled: 0,
            failed: 0,
            parcels: [],
          };
        }
        const parcels: ParcelPickupOutcome[] = [];
        for (const id of input.courierShipmentIds) {
          // READ FIRST (2026-12-05). Shiprocket refuses a pickup for any
          // parcel that is no longer "Ready to ship" — one already
          // scheduled, out for pickup, cancelled — with the same
          // "Invalid Status for pickup generation". Re-asking every day
          // turned a handful of real problems into an anonymous "9
          // failed". See `shiprocket-pickup-status.ts`.
          const courierStatus = await this.shiprocket.fetchShipmentStatus(
            id,
            input.courierAccountId,
          );
          const standing = shiprocketPickupStanding(courierStatus);
          if (
            standing === 'ALREADY_BOOKED' ||
            standing === 'COLLECTED' ||
            standing === 'NEEDS_REBOOK'
          ) {
            parcels.push({
              courierShipmentId: id,
              outcome: standing,
              courierStatus,
              message: null,
            });
            continue;
          }
          if (input.checkOnly === true) {
            parcels.push({
              courierShipmentId: id,
              outcome: 'NOT_BOOKED',
              courierStatus,
              message: null,
            });
            continue;
          }
          try {
            const r = await this.shiprocket.requestPickup(id, input.courierAccountId);
            parcels.push({
              courierShipmentId: id,
              outcome: r.ok ? 'BOOKED' : 'REFUSED',
              courierStatus,
              message: r.ok ? null : (r.message ?? 'Shiprocket did not schedule the pickup'),
            });
          } catch (err) {
            // One parcel failing must not lose the rest of the day's
            // collection — the van is still coming for the others.
            const message = err instanceof Error ? err.message : String(err);
            parcels.push({ courierShipmentId: id, outcome: 'REFUSED', courierStatus, message });
            this.logger.warn(
              { courierShipmentId: id, courierStatus, err: message },
              'Shiprocket pickup failed for one parcel; continuing',
            );
          }
        }
        const count = (o: ParcelPickupOutcome['outcome']): number =>
          parcels.filter((p) => p.outcome === o).length;
        const booked = count('BOOKED');
        const already = count('ALREADY_BOOKED');
        const collected = count('COLLECTED');
        const rebook = count('NEEDS_REBOOK');
        const refused = parcels.filter((p) => p.outcome === 'REFUSED');
        const notBooked = count('NOT_BOOKED');
        const parts: string[] = [`${booked} booked`];
        if (notBooked > 0) parts.push(`${notBooked} waiting for a pickup`);
        if (already > 0) parts.push(`${already} already had a pickup`);
        if (collected > 0) parts.push(`${collected} already collected`);
        if (rebook > 0) parts.push(`${rebook} cancelled at Shiprocket — rebook`);
        if (refused.length > 0) {
          parts.push(`${refused.length} refused: ${refused[0]?.message ?? ''}`.trim());
        }
        return {
          // A van is coming if anything was booked now OR already
          // booked — that is the fact the pickup row records.
          success: booked + already > 0,
          message: booked === parcels.length ? null : parts.join(', '),
          pickupId: null,
          scheduled: booked + already,
          failed: refused.length + rebook,
          parcels,
        };
      }
      case 'delhivery': {
        const r = await this.delhiveryPickup.requestPickup(
          {
            pickupLocation: input.pickupLocation,
            pickupDate: input.pickupDate,
            pickupTime: input.pickupTime,
            expectedPackageCount: input.expectedPackageCount,
          },
          actor,
        );
        return {
          success: r.success,
          message: r.message,
          pickupId: r.pickupId,
          // Delhivery's single request covers every parcel at the
          // location, so the count is what we told them to expect.
          scheduled: r.success ? input.expectedPackageCount : 0,
          failed: r.success ? 0 : input.expectedPackageCount,
        };
      }
      default:
        return {
          ...manualCourier(input.courierCode, 'arrange the collection'),
          pickupId: null,
          scheduled: 0,
          failed: 0,
        };
    }
  }

  /**
   * Register a pickup location on the courier's own account.
   *
   * Both couriers match the name EXACTLY on every shipment they create,
   * so a wrong name here is a rejected manifest rather than a warning.
   *
   * ── DISCOVERING A TYPO: ONE COURIER CAN, THE OTHER CANNOT ────────
   * This used to say NEITHER offers a "list my locations" endpoint.
   * That was true of Delhivery and got generalised. Measured against
   * the live Shiprocket API on 2026-09-09:
   * `GET /v1/external/settings/company/pickup` returns every registered
   * pickup location. So on Shiprocket a name can be CHECKED; on
   * Delhivery the only ways are their panel or a create attempt.
   */
  async registerWarehouse(
    input: WarehouseDispatchInput,
    actor: CourierCredentialActor,
  ): Promise<OpsActionResult> {
    switch (input.courierCode) {
      case 'shiprocket': {
        if (input.courierAccountId === null) {
          return { success: false, message: 'No Shiprocket account selected' };
        }
        const r = await this.shiprocket.registerPickupLocation(
          {
            name: input.name,
            phone: input.phone,
            pin: input.pin,
            address: input.address,
            city: input.city,
            state: input.state,
            country: input.country,
            email: input.email,
          },
          input.courierAccountId,
        );
        return { success: r.success, message: r.message };
      }
      case 'delhivery': {
        const r = await this.delhiveryWarehouse.register(
          {
            name: input.name,
            phone: input.phone,
            pin: input.pin,
            address: input.address,
            city: input.city,
            country: input.country,
            email: input.email,
            returnAddress: input.returnAddress,
          },
          actor,
          input.courierAccountId,
        );
        return { success: r.success, message: r.message };
      }
      default:
        return manualCourier(input.courierCode, 'register the location');
    }
  }
}
