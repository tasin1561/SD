import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { ActorType, OrderStatus, TicketHandling, TicketStatus, TicketType } from '@skydrop/db';
import { AdvisoryLock, takeAdvisoryLock } from '../../../common/db/advisory-lock';
import { PrismaService } from '../../../infrastructure/prisma/prisma.service';
import { SellerIssueEscalationService } from '../../courier-escalation/services/seller-issue-escalation.service';
import { TicketService } from '../../ticket/services/ticket.service';
import { OrderAttentionService, type NsaOrderView } from './order-attention.service';

/** The courier's own category for "it is late, where is it". */
export const NSA_COURIER_CATEGORY = 'reattempt-delay.delivery';
const OPEN: readonly TicketStatus[] = [TicketStatus.OPEN, TicketStatus.NEGOTIATING];

/** A worklist row with what only STAFF may see: who is on it, and the ticket. */
export interface StaffNsaOrderView extends NsaOrderView {
  readonly acknowledgedBy: string | null;
  readonly courierTicket: { readonly id: string; readonly number: string } | null;
}

export interface AskCourierResult {
  /** False when one was already open; that one is returned. */
  readonly created: boolean;
  readonly ticket: { readonly id: string; readonly number: string };
  /** AUTO: software carries it to the courier. MANUAL: a person has to. */
  readonly handling: TicketHandling;
}

/**
 * What staff can DO about a parcel still out past the evening cutoff.
 *
 * Kept apart from `OrderAttentionService.list`, which the seller's own page
 * reads too: a staff email must not travel there.
 */
@Injectable()
export class NsaCourierService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly attention: OrderAttentionService,
    private readonly tickets: TicketService,
    private readonly escalation: SellerIssueEscalationService,
  ) {}

  async list(): Promise<StaffNsaOrderView[]> {
    const rows = await this.attention.list();
    if (rows.length === 0) return [];
    const ids = rows.map((r) => r.orderId);
    const [orders, tickets] = await Promise.all([
      this.prisma.client.order.findMany({
        where: { id: { in: ids }, nsaAcknowledgedByStaffId: { not: null } },
        select: { id: true, nsaAcknowledgedByStaffId: true },
      }),
      this.prisma.client.ticket.findMany({
        where: {
          orderId: { in: ids },
          issueCategoryExternalId: NSA_COURIER_CATEGORY,
          status: { in: [...OPEN] },
        },
        orderBy: { createdAt: 'asc' },
        select: { id: true, ticketNumber: true, orderId: true },
      }),
    ]);
    const staffIds = [...new Set(orders.map((o) => o.nsaAcknowledgedByStaffId ?? ''))];
    const staff = await this.prisma.client.staffUser.findMany({
      where: { id: { in: staffIds } },
      select: { id: true, email: true },
    });
    const emailOf = new Map(staff.map((s) => [s.id, s.email]));
    const byOrder = new Map(
      orders.map((o) => [o.id, emailOf.get(o.nsaAcknowledgedByStaffId ?? '') ?? null]),
    );
    const ticketOf = new Map(
      tickets.map((t) => [t.orderId, { id: t.id, number: t.ticketNumber }] as const),
    );
    return rows.map((r) => ({
      ...r,
      acknowledgedBy: byOrder.get(r.orderId) ?? null,
      courierTicket: ticketOf.get(r.orderId) ?? null,
    }));
  }

  /**
   * Ask the courier where the parcel is: ONE open ticket per order (the
   * lock and the open-check of the fake-attempt ticket), then the same door
   * a client's own issue goes through to the courier. It asks a question;
   * it moves no parcel and no status. The ticket commits first, so a
   * courier desk that cannot be reached never loses it.
   */
  async ask(orderId: string, staffId: string, message: string): Promise<AskCourierResult> {
    const order = await this.prisma.client.order.findFirst({
      where: { id: orderId, nsaRaisedAt: { not: null }, nsaClearedAt: null, deletedAt: null },
      select: {
        id: true,
        sellerId: true,
        status: true,
        nsaNote: true,
        orderShipments: {
          select: { shipment: { select: { id: true, awbNumber: true, courierCode: true } } },
          orderBy: { shipmentSequence: 'desc' },
          take: 1,
        },
      },
    });
    if (order === null || order.status !== OrderStatus.OUT_FOR_DELIVERY) {
      throw new NotFoundException({
        code: 'NSA_NOT_RAISED',
        message: 'This parcel is no longer waiting here. It may have moved on already.',
      });
    }
    const ship = order.orderShipments[0]?.shipment ?? null;
    if (ship === null || ship.awbNumber === null) {
      throw new ConflictException({
        code: 'SHIPMENT_HAS_NO_AWB',
        message: 'This parcel has no waybill, so there is nothing to ask the courier about.',
      });
    }
    const { awbNumber, courierCode, id: shipmentId } = ship;

    const opened = await this.prisma.client.$transaction(async (tx) => {
      await takeAdvisoryLock(tx, AdvisoryLock.NSA_COURIER_TICKET, order.id);
      const existing = await tx.ticket.findFirst({
        where: {
          orderId: order.id,
          issueCategoryExternalId: NSA_COURIER_CATEGORY,
          status: { in: [...OPEN] },
        },
        orderBy: { createdAt: 'asc' },
        select: { id: true, ticketNumber: true },
      });
      if (existing !== null)
        return { created: false, id: existing.id, number: existing.ticketNumber };
      const { ticket } = await this.tickets.openOrFind(
        {
          ticketType: TicketType.COURIER_NDR_ESCALATION,
          sellerId: order.sellerId,
          subject: `Out for delivery, not delivered: AWB ${awbNumber}`,
          description: message,
          orderId: order.id,
          shipmentId,
          courierCode,
          issueCategoryExternalId: NSA_COURIER_CATEGORY,
        },
        { type: ActorType.STAFF, staffId },
        tx,
      );
      return { created: true, id: ticket.id, number: ticket.ticketNumber };
    });

    if (opened.created) {
      await this.escalation.escalate({
        ticketId: opened.id,
        sellerId: order.sellerId,
        staffId,
        description: message,
      });
    }
    // Asking IS chasing. A note somebody already wrote is kept.
    await this.attention.acknowledge(
      order.id,
      staffId,
      order.nsaNote === null ? `Asked the courier (${opened.number})` : null,
    );
    const { handling } = await this.prisma.client.ticket.findUniqueOrThrow({
      where: { id: opened.id },
      select: { handling: true },
    });
    return {
      created: opened.created,
      ticket: { id: opened.id, number: opened.number },
      handling,
    };
  }
}
