import { ShipmentStatus, TrackingEventType, type Prisma } from '@skydrop/db';
import {
  WHATSAPP_COURIER,
  WHATSAPP_FAILED_EVENTS,
  WHATSAPP_OFD_EVENTS,
  WHATSAPP_TAIL_MS,
} from './whatsapp.constants';

/** The delivery-time scans that start WhatsApp reading for a parcel. */
export const WHATSAPP_TRIGGER_EVENTS: readonly TrackingEventType[] = [
  ...WHATSAPP_OFD_EVENTS,
  ...WHATSAPP_FAILED_EVENTS,
].map((t) => TrackingEventType[t]);

/** A parcel in one of these is finished; it is read only for WHATSAPP_TAIL_MS after. */
export const WHATSAPP_FINAL_STATUSES: readonly ShipmentStatus[] = [
  ShipmentStatus.DELIVERED,
  ShipmentStatus.RTO_DELIVERED,
  ShipmentStatus.CANCELLED,
  ShipmentStatus.LOST,
  ShipmentStatus.DAMAGED,
];

/** How far back a trigger scan still counts. */
const TRIGGER_LOOKBACK_MS = 45 * 24 * 60 * 60 * 1000;

/**
 * Which parcels the WhatsApp sweep still reads — ONE rule shared by the
 * sweep itself and the "Oldest parcel waiting for a WhatsApp read" gauge
 * (2026-12-24).
 *
 * The gauge used to take the oldest due `courier_whatsapp_checks` row of
 * ANY parcel, including ones delivered a month ago that the sweep stops
 * reading on purpose. It showed 44,446 minutes (31 days) overdue,
 * CRITICAL, while the queue was empty and reads were running: an alarm
 * nobody could act on. Both now ask the same question.
 */
export function whatsappSweepShipmentWhere(nowMs: number): Prisma.ShipmentWhereInput {
  return {
    courierCode: WHATSAPP_COURIER,
    awbNumber: { not: null },
    trackingEvents: {
      some: {
        eventType: { in: [...WHATSAPP_TRIGGER_EVENTS] },
        eventAt: { gte: new Date(nowMs - TRIGGER_LOOKBACK_MS) },
      },
    },
    OR: [
      { status: { notIn: [...WHATSAPP_FINAL_STATUSES] } },
      {
        status: { in: [...WHATSAPP_FINAL_STATUSES] },
        trackingEvents: {
          some: {
            status: { in: [...WHATSAPP_FINAL_STATUSES] },
            eventAt: { gte: new Date(nowMs - WHATSAPP_TAIL_MS) },
          },
        },
      },
    ],
  };
}
