import {
  shiprocketPickupStanding,
  shiprocketStatusLabel,
} from '../../src/modules/courier-shiprocket/services/shiprocket-pickup-status';

describe('shiprocketPickupStanding', () => {
  it.each([
    ['READY TO SHIP', 'BOOKABLE'],
    ['NEW', 'BOOKABLE'],
    ['AWB ASSIGNED', 'BOOKABLE'],
    ['PICKUP SCHEDULED', 'ALREADY_BOOKED'],
    ['OUT FOR PICKUP', 'ALREADY_BOOKED'],
    ['PICKUP RESCHEDULED', 'ALREADY_BOOKED'],
    ['PICKUP QUEUED', 'ALREADY_BOOKED'],
    ['PICKUP EXCEPTION', 'NEEDS_REBOOK'],
    ['PICKUP ERROR', 'NEEDS_REBOOK'],
    ['CANCELED', 'NEEDS_REBOOK'],
    ['CANCELLATION REQUESTED', 'NEEDS_REBOOK'],
    ['PICKED UP', 'COLLECTED'],
    ['IN TRANSIT', 'COLLECTED'],
    ['DELIVERED', 'COLLECTED'],
    ['RTO INITIATED', 'COLLECTED'],
    ['UNDELIVERED', 'COLLECTED'],
    ['REACHED AT DESTINATION HUB', 'COLLECTED'],
    ['MISROUTED', 'COLLECTED'],
    ['RTO NDR', 'COLLECTED'],
    ['SOMETHING NEW', 'UNKNOWN'],
  ])('%s → %s', (label, standing) => {
    expect(shiprocketPickupStanding(label)).toBe(standing);
  });

  it('an unreadable status is UNKNOWN, so the pickup is still asked for', () => {
    expect(shiprocketPickupStanding(null)).toBe('UNKNOWN');
  });
});

describe('shiprocketStatusLabel', () => {
  it('normalises labels and maps numeric codes', () => {
    expect(shiprocketStatusLabel('out_for_pickup')).toBe('OUT FOR PICKUP');
    expect(shiprocketStatusLabel(' Pickup  Exception ')).toBe('PICKUP EXCEPTION');
    expect(shiprocketStatusLabel(19)).toBe('OUT FOR PICKUP');
    expect(shiprocketStatusLabel(8)).toBe('CANCELED');
    expect(shiprocketStatusLabel(999)).toBeNull();
    expect(shiprocketStatusLabel('')).toBeNull();
    expect(shiprocketStatusLabel(undefined)).toBeNull();
  });
});
