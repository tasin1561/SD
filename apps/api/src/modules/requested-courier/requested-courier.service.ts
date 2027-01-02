import { ConflictException, ForbiddenException, Injectable } from '@nestjs/common';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { SettingsResolverService } from '../settings/services/settings-resolver.service';
import {
  REQUESTED_COURIERS,
  courierCodeForRequest,
  requestedCourierLabel,
  type RequestedCourier,
  type StoredRequestedCourier,
} from './requested-courier';

/** Per client, OFF by default (SET-1). */
const COURIER_CHOICE_SETTING = 'orders.client_courier_choice_enabled';

export interface RequestedCourierOptions {
  readonly enabled: boolean;
  /** What the client may pick now. Empty while the option is off. */
  readonly options: readonly RequestedCourier[];
}

/**
 * May THIS client choose the courier, and which ones?
 *
 * The one place that answers it, so the form, the upload, the pending rows
 * and the order write cannot disagree. An R3 primitive: settings + prisma,
 * nothing order-shaped.
 */
@Injectable()
export class RequestedCourierService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsResolverService,
  ) {}

  async isEnabled(sellerId: string): Promise<boolean> {
    return (await this.settings.resolve(sellerId, COURIER_CHOICE_SETTING)).value === true;
  }

  async optionsFor(sellerId: string): Promise<RequestedCourierOptions> {
    if (!(await this.isEnabled(sellerId))) return { enabled: false, options: [] };
    const taking = await this.takingParcels();
    return {
      enabled: true,
      options: REQUESTED_COURIERS.filter((c) => this.isOffered(c, taking)),
    };
  }

  /**
   * The value to store, or a refusal the client can act on. DEFAULT (or
   * nothing) is always allowed: it is what an order without this is.
   */
  async resolveForOrder(
    sellerId: string,
    requested: RequestedCourier | undefined,
  ): Promise<StoredRequestedCourier | null> {
    if (requested === undefined || requested === 'DEFAULT') return null;
    if (!(await this.isEnabled(sellerId))) {
      throw new ForbiddenException({
        code: 'COURIER_CHOICE_NOT_ENABLED',
        message: 'Choosing the courier is not turned on for this account',
      });
    }
    if (!this.isOffered(requested, await this.takingParcels())) {
      throw new ConflictException({
        code: 'REQUESTED_COURIER_SWITCHED_OFF',
        message: `${requestedCourierLabel(requested)} is not taking new parcels right now. Choose another courier, or Default.`,
      });
    }
    return requested;
  }

  /** OTHER is our own team and DEFAULT is our own choice: always offered. */
  private isOffered(c: RequestedCourier, taking: ReadonlySet<string>): boolean {
    return c === 'DEFAULT' || c === 'OTHER' || taking.has(courierCodeForRequest(c));
  }

  /** CUR-16: `Courier.isActive` is the intake switch. */
  private async takingParcels(): Promise<ReadonlySet<string>> {
    const rows = await this.prisma.client.courier.findMany({
      where: { isActive: true, deletedAt: null },
      select: { code: true },
    });
    return new Set(rows.map((r) => r.code));
  }
}
