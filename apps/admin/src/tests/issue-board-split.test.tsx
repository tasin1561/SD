/**
 * The issue board split by who acts (2026-12-03): "Needs a person"
 * (operations and money) and "System issues" (code and configuration),
 * each asking the server for its own list and gated on its own keys.
 */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { ToastProvider } from '@skydrop/ui/app/toast';
import { SystemIssuesIndex } from '@/app/(authed)/system-issues/_components/system-issues-index';
import { canSeePath } from '@/lib/page-access';
import { makeStaff, renderWithProviders } from './helpers';

const row = {
  id: 'i1',
  kind: 'INTEGRATION',
  severity: 'HIGH',
  title: 'SD-1: the courier returned this parcel and nobody has received it',
  detail: 'detail',
  source: 'OrderAttentionService',
  occurrenceCount: 1,
  firstSeenAt: '2026-12-03T00:00:00.000Z',
  lastSeenAt: '2026-12-03T00:00:00.000Z',
  acknowledgedAt: null,
  resolvedAt: null,
  resolutionNote: null,
  metadata: null,
  audience: 'OPERATIONS',
};

function render(
  audience: 'OPERATIONS' | 'SYSTEM',
  permissions: string[],
  rows: ReadonlyArray<typeof row> = [row],
) {
  const urls: string[] = [];
  const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
    urls.push(String(input));
    return new Response(JSON.stringify(String(input).includes('system-issues') ? rows : {}), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  });
  renderWithProviders(
    <ToastProvider>
      <SystemIssuesIndex audience={audience} />
    </ToastProvider>,
    { identity: makeStaff(['X'], permissions), fetchImpl },
  );
  return urls;
}

describe('the issue board, split', () => {
  it('Needs a person asks for the OPERATIONS list, under its own title', async () => {
    const urls = render('OPERATIONS', ['issues.operations.view', 'issues.operations.resolve']);
    expect(await screen.findByText(row.title)).toBeTruthy();
    expect(urls.some((u) => u.includes('audience=OPERATIONS'))).toBe(true);
    expect(screen.getAllByText('Needs a person').length).toBeGreaterThan(0);
  });

  it('System issues asks for the SYSTEM list, under its own title', async () => {
    const urls = render('SYSTEM', ['issues.system.view']);
    await waitFor(() => expect(urls.some((u) => u.includes('audience=SYSTEM'))).toBe(true));
    expect(screen.getAllByText('System issues').length).toBeGreaterThan(0);
  });

  it('a list is not even asked for without its view key', async () => {
    const urls = render('SYSTEM', ['issues.operations.view']);
    await new Promise((r) => setTimeout(r, 50));
    expect(urls.some((u) => u.includes('audience=SYSTEM'))).toBe(false);
  });

  it('Close is offered only with THAT list’s resolve key', async () => {
    render('OPERATIONS', ['issues.operations.view', 'issues.system.resolve']);
    await screen.findByText(row.title);
    expect(screen.queryByRole('button', { name: /^close$/i })).toBeNull();
  });

  it('each page is reachable with its own key and not the other’s', () => {
    const ops = makeStaff(['X'], ['issues.operations.view']);
    const sys = makeStaff(['X'], ['issues.system.view']);
    expect(canSeePath(ops, '/needs-a-person')).toBe(true);
    expect(canSeePath(ops, '/system-issues')).toBe(false);
    expect(canSeePath(sys, '/system-issues')).toBe(true);
    expect(canSeePath(sys, '/needs-a-person')).toBe(false);
  });

  it('the same job on many parcels is one line that opens', async () => {
    const many = Array.from({ length: 25 }, (_, i) => ({
      ...row,
      id: `i${i}`,
      title: `SD-2026-26-${String(i).padStart(6, '0')}: the courier returned this parcel and nobody has received it`,
    }));
    const other = { ...row, id: 'x', title: 'Something else', source: 'Other' };
    render('OPERATIONS', ['issues.operations.view'], [...many, other]);
    const line = await screen.findByRole('button', {
      name: /25 ?The courier returned this parcel/,
    });
    expect(screen.queryByText(many[0]!.title)).toBeNull();
    expect(screen.getByText('Something else')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Receive returns' }).getAttribute('href')).toBe(
      '/warehouse/rto?tab=bench',
    );
    fireEvent.click(line);
    expect(screen.getByText(many[19]!.title)).toBeTruthy();
    expect(screen.queryByText(many[20]!.title)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Show more \(5 left\)/ }));
    expect(screen.getByText(many[24]!.title)).toBeTruthy();
  });
});

describe('force close', () => {
  const three = ['a', 'b', 'c'].map((id, i) => ({
    ...row,
    id,
    source: 'DelhiveryInvoiceCheckService',
    title: `Delhivery invoice EP${'KJI'[i]}26440808 (Domestic, 2026-1${i}-15, ₹18288${i}.63) does not match what their wallet charged`,
  }));

  it('is not offered without its own key', async () => {
    render('OPERATIONS', ['issues.operations.view', 'issues.operations.resolve'], three);
    expect((await screen.findAllByText('3')).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /Force close/ })).toBeNull();
  });

  it('closes one issue, never the group', async () => {
    const urls = render('OPERATIONS', ['issues.operations.view', 'issues.force_close'], three);
    fireEvent.click(await screen.findByRole('button', { name: /does not match/ }));
    const buttons = screen.getAllByRole('button', { name: 'Force close' });
    expect(buttons).toHaveLength(3);
    fireEvent.click(buttons[1] as HTMLElement);
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Accepted as it is' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Force close' }).at(-1) as HTMLElement);
    await waitFor(() =>
      expect(urls.filter((u) => u.endsWith('/force-close'))).toEqual([
        expect.stringContaining('/system-issues/b/force-close'),
      ]),
    );
  });
});
