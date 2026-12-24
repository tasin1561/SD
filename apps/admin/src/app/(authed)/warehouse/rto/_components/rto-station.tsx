'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useToast } from '@skydrop/ui/components';
import { Button } from '@skydrop/ui/app/button';
import { ConfirmDialog } from '@skydrop/ui/app/dialog';
import { EmptyState } from '@skydrop/ui/app/empty-state';
import { SkeletonRows } from '@skydrop/ui/app/skeleton';
import { StatusChip } from '@skydrop/ui/app/status-chip';
import { orderStatusKind, statusLabel } from '@skydrop/ui/status';
import { TextField } from '@skydrop/ui/app/text-field';
import { PackageOpen } from 'lucide-react';
import type {
  InspectRtoItemRequest,
  RtoShipmentDetail,
  RtoShipmentItem,
} from '@skydrop/api-client';
import { useApiClient } from '@skydrop/auth/client';
import { Zap } from 'lucide-react';
import { asGood, finishLabelKey, readQuickFinish, writeQuickFinish } from './quick-return';
import { PutawayPanel } from './putaway-panel';
import { RtoItemRow, type RtoInspectPayload } from './rto-item-row';
import type { RtoItemCondition, RtoDisposition } from '@skydrop/db';
import { serverVerdict } from '@/lib/server-verdict';
import { useScanSound } from '@/lib/scan-sound';
import { ScanSoundToggle } from '@/components/scan-sound-toggle';
import { OpenReturns } from './open-returns';
import { AtOurDoorList, StillWithCourierList } from './awaiting-returns';
import { RtoTabPanel, RtoTabs, type RtoTab } from './rto-tabs';
import { BarcodeCamera, CameraScanButton } from '@/components/barcode-camera';
import {
  useReceiveRto,
  useInspectRtoItem,
  useFinalizeRto,
  useRtoShipmentDetail,
  useAwaitingRtoReceipt,
  useOpenRtoShipments,
} from '@/lib/api-hooks';
import '../../_components/benches.css';
import { useT, useLocale } from '@/i18n/client';
import { richMessage } from '@/i18n/client';
import { tEn, type MessageKey } from '@/i18n/catalog';
import type { Translate } from '@skydrop/ui/app/i18n';

/**
 * RTO workspace — three phases:
 *  1. Receive: enter AWB, click Receive → API stamps rtoReceivedAt and
 *     drives the order to RTO_RECEIVED.
 *  2. Inspect: for each shipment_item, pick a condition (GOOD / DAMAGED /
 *     MISSING) + a disposition (put back in stock / keep aside damaged /
 *     write off / decide later) + optional notes — once for the whole
 *     line, or, on a line of more than one unit, split BY QUANTITY
 *     (WMS-8d: "one good, one damaged"). The disposition decides what
 *     happens at finalize.
 *  3. Finalize: WMS-8 saga, per row (WMS-8e — receive already booked the
 *     units into the returns hold) — restocked units move to a sellable
 *     bin (floor, or their old shelf when bins are tracked); kept-aside
 *     units to the Damaged bin (never sellable); written-off units out of
 *     the hold. The order lands RTO_RESTOCKED when any unit was
 *     restocked, else RTO_DAMAGED.
 *
 * FE-2 verdict surfacing on every server error (`serverVerdict`).
 */
const TAB_VALUES: readonly RtoTab[] = ['door', 'transit', 'bench', 'receive'];

/**
 * What finalising will do, restated for the confirm: units per decision,
 * read off each line's inspection rows (or its one summary decision).
 * Display only — the server is the authority on whether it may finalise.
 */
function finalizeSummary(items: ReadonlyArray<RtoShipmentItem>): {
  readonly restock: number;
  readonly hold: number;
  readonly writeOff: number;
  readonly later: number;
  readonly uninspectedLines: number;
} {
  let restock = 0;
  let hold = 0;
  let writeOff = 0;
  let later = 0;
  let uninspectedLines = 0;
  for (const it of items) {
    const rows =
      it.rtoInspections.length > 0
        ? it.rtoInspections
        : it.rtoDisposition !== null
          ? [{ quantity: it.quantity, disposition: it.rtoDisposition }]
          : [];
    if (rows.length === 0) uninspectedLines += 1;
    for (const r of rows) {
      if (r.disposition === 'RESTOCK') restock += r.quantity;
      else if (r.disposition === 'HOLD_DAMAGED') hold += r.quantity;
      else if (r.disposition === 'WRITE_OFF') writeOff += r.quantity;
      else later += r.quantity;
    }
  }
  return { restock, hold, writeOff, later, uninspectedLines };
}

/**
 * What finalising is about to do, in a sentence — the LAST thing anybody
 * reads before an act that moves stock and cannot be undone.
 *
 * ── THE VERB HAS TO AGREE WITH THE COUNT ─────────────────────────────
 * It did not: one template was used for every number, so the commonest
 * split of all — one unit good, one damaged, which is the case WMS-8d
 * exists for — came out as "1 unit go back in stock, 1 unit are kept
 * aside damaged and 0 units are written off". Pluralising the noun and
 * not the verb reads as broken English, and it reads that way in the
 * one place on this screen where somebody is supposed to slow down.
 *
 * ── AND A ZERO IS NOT A CONSEQUENCE ──────────────────────────────────
 * "0 units are written off" is a sentence about units that are not
 * moving, in front of the ones that are. Each outcome earns its clause
 * by having something in it.
 *
 * Nothing is ready to move only when every decided unit is "decide
 * later" — the server refuses that anyway, and the dialog's own note
 * already says so; this says it in the headline rather than leaving the
 * consequence empty.
 */
export function finalizeConsequenceIn(
  tr: Translate<MessageKey>,
  t: {
    readonly restock: number;
    readonly hold: number;
    readonly writeOff: number;
  },
): string {
  const unit = (n: number): string =>
    tr(n === 1 ? 'warehouseRtoRtoStation.unitOne' : 'warehouseRtoRtoStation.unitOther', { n });
  const clauses: string[] = [];
  if (t.restock > 0) {
    clauses.push(
      tr(
        t.restock === 1
          ? 'warehouseRtoRtoStation.restockOne'
          : 'warehouseRtoRtoStation.restockOther',
        { units: unit(t.restock) },
      ),
    );
  }
  if (t.hold > 0) {
    clauses.push(
      tr(t.hold === 1 ? 'warehouseRtoRtoStation.holdOne' : 'warehouseRtoRtoStation.holdOther', {
        units: unit(t.hold),
      }),
    );
  }
  if (t.writeOff > 0) {
    clauses.push(
      tr(
        t.writeOff === 1
          ? 'warehouseRtoRtoStation.writeOffOne'
          : 'warehouseRtoRtoStation.writeOffOther',
        { units: unit(t.writeOff) },
      ),
    );
  }
  if (clauses.length === 0) {
    return tr('warehouseRtoRtoStation.nothingReady');
  }
  const listed =
    clauses.length === 1
      ? (clauses[0] ?? '')
      : tr('warehouseRtoRtoStation.listJoin', {
          head: clauses.slice(0, -1).join(tr('warehouseRtoRtoStation.listSeparator')),
          last: clauses[clauses.length - 1] ?? '',
        });
  return tr('warehouseRtoRtoStation.consequenceTail', { listed });
}

export function finalizeConsequence(t: {
  readonly restock: number;
  readonly hold: number;
  readonly writeOff: number;
}): string {
  return finalizeConsequenceIn(tEn, t);
}

export function RtoStation(): ReactElement {
  const locale = useLocale();
  const tr = useT();
  const toast = useToast();
  const router = useRouter();
  const params = useSearchParams();
  const [awb, setAwb] = useState('');
  const [shipmentId, setShipmentId] = useState<string | null>(null);
  // The AWB box takes the cursor when the Receive tab opens with no parcel
  // loaded, so a scan gun types into it without a click first. Enter (what
  // a scan gun sends) receives, since 2026-12-20.
  const awbRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [camera, setCamera] = useState(false);
  const [finalizeOpen, setFinalizeOpen] = useState(false);
  const client = useApiClient();
  /*
    "Scan = all good & finish" (owner, 2026-12-20: make the return easy).
    Off by default and remembered on this device: the bench that takes in
    a pile of unopened refusals turns it on, and every scan of a parcel
    at our door then receives it, marks it good and puts it back in stock
    in one go. A parcel that needs a look is opened as before.
  */
  const [quick, setQuick] = useState(false);
  useEffect(() => setQuick(readQuickFinish()), []);
  const [finishing, setFinishing] = useState(false);
  /*
    No "Finish return" press (owner, 2026-12-24: "no need for finish return
    button"). The return finishes itself once every line has a decision.
    `autoTriedFor` makes that happen once per parcel, so a return the
    server refuses does not retry in a loop; a refused one shows the
    button again as the way to retry after fixing the line.
  */
  const [autoTriedFor, setAutoTriedFor] = useState<string | null>(null);
  const [finishFailedFor, setFinishFailedFor] = useState<string | null>(null);
  // The same two sounds as every other bench (one pair, learned once).
  const sound = useScanSound();

  /*
    The tab lives in the URL.

    Refreshing after receiving a parcel should not throw somebody back to
    the first tab, and "look at this one" is a link somebody sends. An
    unknown or absent value falls back to `door` rather than erroring —
    a mistyped query string should show the page, not break it.
  */
  const tab: RtoTab = TAB_VALUES.includes(params.get('tab') as RtoTab)
    ? (params.get('tab') as RtoTab)
    : 'door';
  useEffect(() => {
    if (tab === 'receive' && shipmentId === null) awbRef.current?.focus();
  }, [tab, shipmentId]);
  const go = useCallback(
    (next: RtoTab) => {
      const q = new URLSearchParams(params.toString());
      q.set('tab', next);
      // `scroll: false` — switching tabs is not navigating to a new
      // page, and jumping to the top loses the row somebody was reading.
      router.replace(`?${q.toString()}`, { scroll: false });
    },
    [params, router],
  );

  // Both lists are fetched HERE rather than inside their panels: the
  // counts belong on the tabs, and a count that only loads once you open
  // the tab is a count that cannot tell you to open it.
  const awaiting = useAwaitingRtoReceipt();
  const open = useOpenRtoShipments();
  const rows = useMemo(() => awaiting.data?.items ?? [], [awaiting.data]);
  const atDoor = useMemo(() => rows.filter((r) => r.stage === 'RETURNED'), [rows]);
  const inTransit = useMemo(() => rows.filter((r) => r.stage === 'ON_THE_WAY'), [rows]);
  /** Returns we are expecting. A scan that matches one is received on the
   *  spot; anything else only fills the box (a misread digit then cannot
   *  receive somebody else's parcel). */
  const expected = useMemo(
    () => new Set(rows.flatMap((r) => (r.awbNumber === null ? [] : [r.awbNumber.toUpperCase()]))),
    [rows],
  );

  /** A row click loads the parcel AND moves to the station — otherwise
   *  it fills a field on a tab you cannot see and looks like nothing
   *  happened. */
  const pickAwb = useCallback(
    (scanned: string) => {
      setAwb(scanned);
      go('receive');
    },
    [go],
  );
  const pickShipment = useCallback(
    (id: string) => {
      setShipmentId(id);
      go('receive');
    },
    [go],
  );

  const receive = useReceiveRto();
  const detail = useRtoShipmentDetail(shipmentId);
  const inspect = useInspectRtoItem();
  const finalize = useFinalizeRto();
  // Every line decided → finish by itself, once per parcel. Covers both a
  // line just decided here and a return opened already fully decided.
  const loadedItems = detail.data?.items;
  useEffect(() => {
    if (shipmentId === null || loadedItems === undefined) return;
    if (autoTriedFor === shipmentId || finishing) return;
    autoFinish(shipmentId, loadedItems);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- autoFinish reads state at call time
  }, [shipmentId, loadedItems, autoTriedFor, finishing]);

  function fmtError(err: unknown): string {
    return serverVerdict(err, tr('warehouseRtoRtoStation.operationFailed'));
  }

  /**
   * The screen says no, so the room hears no — every refusal path on this
   * bench, including the one client-side "type an AWB first". Never throws.
   */
  function refuse(text: string): void {
    setError(text);
    sound.refused();
  }

  /** The row's payload in the API's vocabulary (the values ARE the enum). */
  function toRequest(payload: RtoInspectPayload): InspectRtoItemRequest {
    if ('rows' in payload) {
      return {
        rows: payload.rows.map((r) => ({
          quantity: r.quantity,
          condition: r.condition as RtoItemCondition,
          disposition: r.disposition as RtoDisposition,
          ...(r.notes ? { notes: r.notes } : {}),
        })),
      };
    }
    return {
      condition: payload.condition as RtoItemCondition,
      disposition: payload.disposition as RtoDisposition,
      ...(payload.notes ? { notes: payload.notes } : {}),
    };
  }

  async function onReceive(scanned?: string): Promise<void> {
    setError(null);
    sound.prime();
    const a = (scanned ?? awb).trim();
    if (!a) {
      refuse(tr('warehouseRtoRtoStation.awbIsRequired'));
      return;
    }
    try {
      const r = await receive.mutateAsync({ awbNumber: a });
      sound.accepted();
      setShipmentId(r.shipmentId);
      if (quick && !r.alreadyReceived) {
        // Straight on: good, back in stock, finished — then ready for the
        // next scan. A return somebody else already started is never
        // finished this way; it opens for a look.
        if (await finishAsGood(r.shipmentId, null)) {
          window.setTimeout(() => awbRef.current?.focus(), 50);
        }
        return;
      }
      toast.success(
        r.alreadyReceived
          ? tr('warehouseRtoRtoStation.alreadyReceivedEarlierOpeningShipment', {
              value: r.shipmentId.slice(0, 8),
            })
          : tr('warehouseRtoRtoStation.receivedOrderArrow', {
              orderId: r.orderId.slice(0, 8),
              orderStatus: r.orderStatus,
            }) +
              // WMS-8e: said plainly, because the stock ledger will not
              // show this return until it is finalised.
              (r.holdBooking?.outcome === 'NO_HOLD_BIN'
                ? tr('warehouseRtoRtoStation.thisWarehouseHasNoReturns')
                : ''),
      );
    } catch (err) {
      refuse(fmtError(err));
    }
  }

  /**
   * Every line nobody has decided is saved "good, back in stock", then the
   * return is finished — the same inspect and finalise calls a person
   * makes by hand, in order, so the server's rules are unchanged. Lines
   * already decided keep their decision.
   */
  async function finishAsGood(
    id: string,
    known: ReadonlyArray<RtoShipmentItem> | null,
  ): Promise<boolean> {
    setError(null);
    setFinishing(true);
    try {
      const items =
        known ??
        (await client.request<RtoShipmentDetail>(`/api/warehouse/rto/shipments/${id}`)).items;
      for (const it of items) {
        if (it.rtoCondition !== null && it.rtoDisposition !== null) continue;
        await inspect.mutateAsync({
          shipmentItemId: it.shipmentItemId,
          condition: 'GOOD' as RtoItemCondition,
          disposition: 'RESTOCK' as RtoDisposition,
        });
      }
      const ok = await onFinalize(id);
      if (!ok) setFinishFailedFor(id);
      return ok;
    } catch (err) {
      refuse(fmtError(err));
      setFinishFailedFor(id);
      void detail.refetch();
      return false;
    } finally {
      setFinishing(false);
    }
  }

  /**
   * Every line decided → finish without a press. All back in stock just
   * happens; anything that takes stock OUT of sale (kept aside, written
   * off) still asks once, in the confirm dialog, which opens by itself.
   * A line marked "decide later" blocks finishing, so nothing happens.
   */
  function autoFinish(id: string, items: ReadonlyArray<RtoShipmentItem>): void {
    if (items.length === 0) return;
    if (items.some((it) => it.rtoCondition === null || it.rtoDisposition === null)) return;
    const plan = finalizeSummary(items);
    if (plan.later > 0 || plan.uninspectedLines > 0) return;
    setAutoTriedFor(id);
    if (plan.hold > 0 || plan.writeOff > 0) {
      setFinalizeOpen(true);
      return;
    }
    void finishAsGood(id, items);
  }

  async function onFinalize(id: string | null = shipmentId): Promise<boolean> {
    if (!id) return false;
    setError(null);
    try {
      const r = await finalize.mutateAsync({ shipmentId: id });
      sound.accepted();
      // Units, not lines: a split line is one line and two outcomes.
      toast.success(
        tr('warehouseRtoRtoStation.finalizedSummary', {
          restocked: r.restockedUnits,
          held: r.heldDamagedUnits,
          writtenOff: r.writtenOffUnits,
          status: r.status,
        }),
      );
      setShipmentId(null);
      setAwb('');
      return true;
    } catch (err) {
      refuse(fmtError(err));
      return false;
    }
  }

  return (
    <div className="wh-stack">
      <RtoTabs
        active={tab}
        onChange={go}
        counts={{
          door: atDoor.length,
          transit: inTransit.length,
          bench: open.data?.items.length ?? 0,
        }}
      />

      {tab === 'door' && (
        <RtoTabPanel subtitle={tr('warehouseRtoRtoStation.theCourierHasHandedThese')}>
          <AtOurDoorList
            rows={atDoor}
            onPick={pickAwb}
            onReceive={(a) => {
              setAwb(a);
              go('receive');
              void onReceive(a);
            }}
            busy={receive.isPending || finishing}
          />
        </RtoTabPanel>
      )}

      {tab === 'transit' && (
        <RtoTabPanel subtitle={tr('warehouseRtoRtoStation.onTheirWayBackNothing')}>
          <StillWithCourierList rows={inTransit} />
        </RtoTabPanel>
      )}

      {tab === 'bench' && (
        <RtoTabPanel subtitle={tr('warehouseRtoRtoStation.receivedHereAndNotYet')}>
          <OpenReturns onPick={pickShipment} />
        </RtoTabPanel>
      )}

      <div className={tab === 'receive' ? 'wh-stack' : 'wh-hidden'}>
        <section className="wh-card wh-stack">
          <h2 className="wh-title">{tr('warehouseRtoRtoStation.receive')}</h2>
          <div className="wh-fields wh-receive-awb">
            <TextField
              ref={awbRef}
              label={tr('warehouseRtoRtoStation.awbNumber')}
              inputClassName="sk-ident"
              value={awb}
              onChange={(e) => setAwb(e.target.value)}
              onKeyDown={(e) => {
                // A scan gun types the AWB and presses Enter. Enter
                // receives (2026-12-20) — the server knows every returning
                // AWB, so a typo is refused, not mis-received.
                if (e.key === 'Enter' && awb.trim() !== '' && !receive.isPending && !finishing) {
                  e.preventDefault();
                  void onReceive();
                }
              }}
              placeholder="DL12345678"
              disabled={receive.isPending || finishing}
            />
            {/* The label on a returned parcel is the same barcode the
                courier printed, so the bench should not have to read
                thirteen digits off a battered box and type them. */}
            <div className="wh-row">
              <CameraScanButton onClick={() => setCamera(true)} />
              <ScanSoundToggle />
              <Button
                variant="primary"
                size="lg"
                disabled={receive.isPending || finishing || !awb.trim()}
                // NEXT (owner, 2026-12-20: "highlight the next buttons"):
                // the one button to press now glows. Here once an AWB is in
                // and no return is open.
                className={awb.trim() !== '' && shipmentId === null ? 'rto-next' : undefined}
                onClick={() => void onReceive()}
              >
                {finishing
                  ? tr('warehouseRtoRtoStation.finishing')
                  : receive.isPending
                    ? tr('warehouseRtoRtoStation.receiving')
                    : tr('warehouseRtoRtoStation.receive')}
              </Button>
            </div>
          </div>
          {/* Its own line: in the AWB row it squeezed the box. */}
          <div className="wh-row">
            <label className="rto-quick-toggle">
              <input
                type="checkbox"
                checked={quick}
                onChange={(e) => {
                  setQuick(e.target.checked);
                  writeQuickFinish(e.target.checked);
                  awbRef.current?.focus();
                }}
              />
              <Zap size={14} aria-hidden />
              <span>{tr('warehouseRtoRtoStation.quickFinishToggle')}</span>
            </label>
          </div>
          {quick && <p className="wh-note">{tr('warehouseRtoRtoStation.quickFinishNote')}</p>}
        </section>

        {error && (
          <div role="alert" className="wh-alert">
            {error}
          </div>
        )}

        {!shipmentId ? (
          <EmptyState
            icon={<PackageOpen size={26} />}
            title={tr('warehouseRtoRtoStation.noShipmentSelected')}
            description={tr('warehouseRtoRtoStation.receiveAnInboundRtoBy')}
          />
        ) : detail.isLoading ? (
          <section className="wh-card">
            <SkeletonRows rows={3} cols={3} label={tr('warehouseRtoRtoStation.loadingShipment')} />
          </section>
        ) : detail.isError || !detail.data ? (
          <div role="alert" className="wh-alert">
            {tr('warehouseRtoRtoStation.failedToLoadShipment')}
          </div>
        ) : (
          <section className="wh-card wh-stack">
            <div className="wh-row wh-row--between">
              <div>
                <div className="wh-title">
                  {richMessage(tr('warehouseRtoRtoStation.shipment'), {
                    span: <span className="sk-ident">{detail.data.shipmentNumber}</span>,
                  })}
                </div>
                <div className="wh-faint">
                  {richMessage(tr('warehouseRtoRtoStation.lineS'), {
                    span: <span className="sk-figure">{detail.data.items.length}</span>,
                  })}
                </div>
              </div>
              {detail.data.orderStatus !== null && (
                <StatusChip
                  kind={orderStatusKind(detail.data.orderStatus)}
                  label={statusLabel(detail.data.orderStatus, locale)}
                />
              )}
            </div>
            <div className="wh-stack wh-stack--tight">
              {detail.data.items.map((it) => (
                <RtoItemRow
                  key={it.shipmentItemId}
                  item={it}
                  onSave={async (payload) => {
                    setError(null);
                    try {
                      await inspect.mutateAsync({
                        shipmentItemId: it.shipmentItemId,
                        ...toRequest(payload),
                      });
                      sound.accepted();
                      toast.success(tr('warehouseRtoRtoStation.lineInspected'));
                      // The refreshed lines drive the automatic finish
                      // (the effect below), so it runs once, not twice.
                      await detail.refetch();
                    } catch (err) {
                      refuse(fmtError(err));
                    }
                  }}
                  saving={inspect.isPending}
                />
              ))}
            </div>
            {finishFailedFor === shipmentId && (
              <div className="wh-row wh-row--end">
                <Button
                  variant="primary"
                  size="lg"
                  // Shown only after an automatic finish was refused: the
                  // retry, once the line it complained about is changed.
                  className="rto-next"
                  disabled={finalize.isPending || finishing || inspect.isPending}
                  onClick={() => {
                    setError(null);
                    const plan = finalizeSummary(asGood(detail.data?.items ?? []));
                    // Only an outcome that takes stock OUT of sale is worth a
                    // second question; "all back in stock" just happens.
                    if (plan.hold > 0 || plan.writeOff > 0 || plan.later > 0) {
                      setFinalizeOpen(true);
                      return;
                    }
                    if (shipmentId !== null)
                      void finishAsGood(shipmentId, detail.data?.items ?? null);
                  }}
                >
                  {finalize.isPending || finishing
                    ? tr('warehouseRtoRtoStation.finalizing')
                    : tr(finishLabelKey(detail.data.items))}
                </Button>
              </div>
            )}
            {(finalize.isPending || finishing) && finishFailedFor !== shipmentId && (
              <div className="wh-row wh-row--end wh-note" role="status" aria-live="polite">
                {tr('warehouseRtoRtoStation.finalizing')}
              </div>
            )}
            <FinalizeConfirm
              open={finalizeOpen}
              onOpenChange={(open) => {
                setFinalizeOpen(open);
                // Closed without finishing: bring the button back so the
                // return can still be finished after a change of mind.
                if (!open && shipmentId !== null) setFinishFailedFor(shipmentId);
              }}
              shipmentNumber={detail.data.shipmentNumber}
              items={asGood(detail.data.items)}
              error={error}
              onConfirm={async () => {
                const ok =
                  shipmentId !== null &&
                  (await finishAsGood(shipmentId, detail.data?.items ?? null));
                if (!ok) throw new Error('refused');
                setFinalizeOpen(false);
              }}
            />
          </section>
        )}

        {/* Only for a unit an OLDER finalise left in the returns hold (a
          return finalised now is already sellable — WMS-8e). The panel
          renders nothing when there is nothing to shelve, so it appears
          exactly when there is work. */}
        {shipmentId !== null && <PutawayPanel shipmentId={shipmentId} />}
      </div>

      {/* Mounted outside the tab panel so a scan started here survives
          the tab switch that follows it. */}
      <BarcodeCamera
        open={camera}
        onClose={() => setCamera(false)}
        onScan={(scanned) => {
          setCamera(false);
          // Into the field always. A camera misread could name another
          // returning parcel, so only a read that matches one we are
          // expecting receives straight away.
          setAwb(scanned);
          // A parcel we are expecting is received on the spot (2026-12-20);
          // an unknown read only fills the box for a person to check.
          if (expected.has(scanned.trim().toUpperCase())) void onReceive(scanned);
        }}
        title={tr('warehouseRtoRtoStation.scanTheReturnLabel')}
      />
    </div>
  );
}

function FinalizeConfirm({
  open,
  onOpenChange,
  shipmentNumber,
  items,
  error,
  onConfirm,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly shipmentNumber: string;
  readonly items: ReadonlyArray<RtoShipmentItem>;
  readonly error: string | null;
  readonly onConfirm: () => Promise<void>;
}): ReactElement {
  const tr = useT();
  const t = finalizeSummary(items);
  const unit = (n: number): string =>
    tr(n === 1 ? 'warehouseRtoRtoStation.unitOne' : 'warehouseRtoRtoStation.unitOther', { n });
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title={tr('warehouseRtoRtoStation.finalizeThisReturn')}
      entity={shipmentNumber}
      entityIsIdentifier
      consequence={finalizeConsequenceIn(tr, t)}
      confirmLabel={tr('warehouseRtoRtoStation.finalizeDisposition')}
      destructive={t.writeOff > 0}
      error={error}
      onConfirm={onConfirm}
    >
      {t.later > 0 || t.uninspectedLines > 0 ? (
        <p className="wh-note">
          {tr('warehouseRtoRtoStation.aReturnCannotBeFinalised', {
            value:
              t.later > 0
                ? tr('warehouseRtoRtoStation.markedDecideLater', { value: unit(t.later) })
                : '',
            value2:
              t.uninspectedLines > 0
                ? tr('warehouseRtoRtoStation.lineSNotInspectedYet', {
                    uninspectedLines: t.uninspectedLines,
                  })
                : '',
          })}
        </p>
      ) : null}
    </ConfirmDialog>
  );
}
