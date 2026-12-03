import { DelhiveryDocumentService } from '../../src/modules/courier-delhivery/services/delhivery-document.service';

/**
 * Delhivery answers HTTP 404 when a document does not exist for a waybill
 * (no signature on a parcel never delivered). Until 3 Dec 2026 that was an
 * unhandled 500 on GET /admin/courier-ops/shipments/:id/document and an
 * API_ERROR on the System issues board.
 */
function make(err: Error & { status?: number }) {
  const http = {
    isStubMode: async () => false,
    request: jest.fn(async () => {
      throw err;
    }),
  };
  return new DelhiveryDocumentService(http as never);
}

const httpError = (status: number) =>
  Object.assign(new Error(`Delhivery GET /x → HTTP ${status}`), { status });

describe('DelhiveryDocumentService — a document that does not exist', () => {
  it('a 404 is "no document yet", not an error', async () => {
    const out = await make(httpError(404)).fetch('38061110627373', 'SIGNATURE_URL');
    expect(out.url).toBeNull();
    expect(out.message).toMatch(/no such document/i);
  });

  it('any other failure still throws', async () => {
    await expect(make(httpError(500)).fetch('1', 'EPOD')).rejects.toThrow(/HTTP 500/);
    await expect(make(httpError(401)).fetch('1', 'EPOD')).rejects.toThrow(/HTTP 401/);
  });
});
