import { AwbGenerationService } from '../../src/modules/courier-awb/services/awb-generation.service';

/**
 * Shiprocket prints its OWN label again (owner, 2026-12-06: "in
 * Shiprocket, instead of using our own custom labels, use their own
 * labels — like before"). `courier.<code>_use_own_label_pdf` wins over
 * the global `courier.use_own_label_pdf` for that courier alone; no row
 * (or a null value) follows the global switch, exactly as before.
 *
 * Whether our own label is attempted shows as whether the shipment is
 * read at all: the per-courier decision is made before that read.
 */
function make(settings: Record<string, boolean | null | undefined>) {
  const shipmentRead = jest.fn(async () => null);
  const svc = new AwbGenerationService(
    {
      client: {
        systemSetting: {
          findUnique: jest.fn(async ({ where }: { where: { key: string } }) =>
            where.key in settings
              ? { valueBoolean: settings[where.key] ?? null, valueString: '' }
              : null,
          ),
        },
        shipment: { findUnique: shipmentRead },
      },
    } as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
  );
  const ownLabelBytes = (
    svc as unknown as {
      ownLabelBytes: (id: string, awb: string, code: string) => Promise<unknown>;
    }
  ).ownLabelBytes.bind(svc);
  return { ownLabelBytes, shipmentRead };
}

describe('own label, per courier', () => {
  it('Shiprocket OFF beats the global ON: Shiprocket prints its own sheet', async () => {
    const { ownLabelBytes, shipmentRead } = make({
      'courier.use_own_label_pdf': true,
      'courier.shiprocket_use_own_label_pdf': false,
    });
    expect(await ownLabelBytes('s1', 'AWB', 'shiprocket')).toBeNull();
    expect(shipmentRead).not.toHaveBeenCalled();
  });

  it('Delhivery, with no row of its own, follows the global switch', async () => {
    const { ownLabelBytes, shipmentRead } = make({
      'courier.use_own_label_pdf': true,
      'courier.shiprocket_use_own_label_pdf': false,
    });
    await ownLabelBytes('s1', 'AWB', 'delhivery');
    expect(shipmentRead).toHaveBeenCalledTimes(1);
  });

  it('a per-courier ON beats a global OFF', async () => {
    const { ownLabelBytes, shipmentRead } = make({
      'courier.use_own_label_pdf': false,
      'courier.shiprocket_use_own_label_pdf': true,
    });
    await ownLabelBytes('s1', 'AWB', 'shiprocket');
    expect(shipmentRead).toHaveBeenCalledTimes(1);
  });

  it('a null per-courier value means "follow the global switch"', async () => {
    const { ownLabelBytes, shipmentRead } = make({
      'courier.use_own_label_pdf': false,
      'courier.shiprocket_use_own_label_pdf': null,
    });
    expect(await ownLabelBytes('s1', 'AWB', 'shiprocket')).toBeNull();
    expect(shipmentRead).not.toHaveBeenCalled();
  });
});
