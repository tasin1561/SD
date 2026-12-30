'use client';

import Link from 'next/link';
import { useMemo, useState, type ReactElement } from 'react';
import { Ident, Num, ProductThumb } from '@skydrop/ui/components';
import { ChevronDown, SlidersHorizontal } from 'lucide-react';
import { Button } from '@skydrop/ui/app/button';
import { Table, TBody, Td, Th, THead, Tr } from '@skydrop/ui/app/data-table';
import { EmptyState } from '@skydrop/ui/app/empty-state';
import { Select } from '@skydrop/ui/app/select';
import { SkeletonRows } from '@skydrop/ui/app/skeleton';
import { TextField } from '@skydrop/ui/app/text-field';
import {
  useBinOverview,
  type BinStockLine,
  type BinWithLines,
  type WarehouseWithBins,
} from '@/lib/bin-contents-hooks';
import { serverVerdict } from '@/lib/server-verdict';
import {
  Code,
  InlineError,
  Panel,
  Stack,
  TextLink,
  ToneText,
  Toolbar,
} from '../../../inventory/_components/stock-kit';
import { InfoButton } from '@/components/easy/info-button';
import { BinNote, binTypeLabelIn } from './bin-note';
import './bins.css';
import { useLocale, useT } from '@/i18n/client';
import { formatDate } from '@/i18n/format';

/**
 * Every bin, and what is in it — the answer to "where can I see what
 * R-01-01 holds?" without opening anything.
 *
 * One request returns every warehouse, every bin and each bin's stock
 * lines (the API caps a bin at `linesPerBin` and says how many more there
 * are; the bin's own page has them all). The filters work on what came
 * back, so they cost no round trip — and because a large bin is capped,
 * a seller or SKU filter says so rather than implying it searched lines
 * it never received.
 */
export function BinContentsOverview(): ReactElement {
  const tr = useT();
  const overview = useBinOverview();
  const [warehouseId, setWarehouseId] = useState('');
  const [type, setType] = useState('');
  const [sellerId, setSellerId] = useState('');
  const [search, setSearch] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [pickedBinId, setPickedBinId] = useState('');

  const all = overview.data?.warehouses ?? [];
  const types = useMemo(
    () => [...new Set(all.flatMap((w) => w.bins.map((b) => b.type)))].sort(),
    [all],
  );
  const sellers = useMemo(() => {
    const m = new Map<string, string>();
    for (const w of all)
      for (const b of w.bins)
        for (const l of b.lines) m.set(l.sellerId, l.sellerName ?? l.sellerId);
    return [...m.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [all]);

  const lineFilterOn = sellerId !== '' || search.trim() !== '';
  const needle = search.trim().toLowerCase();
  const matches = (l: BinStockLine): boolean =>
    (sellerId === '' || l.sellerId === sellerId) &&
    (needle === '' ||
      [l.productName, l.skuCode, l.variantLabel, l.batchCode, l.sellerName].some(
        (s) => s !== null && s.toLowerCase().includes(needle),
      ));

  const shown: Array<{ warehouse: WarehouseWithBins; bins: BinWithLines[] }> = all
    .filter((w) => warehouseId === '' || w.id === warehouseId)
    .map((w) => ({
      warehouse: w,
      bins: w.bins
        .filter((b) => type === '' || b.type === type)
        .map((b) => (lineFilterOn ? { ...b, lines: b.lines.filter(matches) } : b))
        // A line filter hides bins with nothing matching; otherwise every
        // bin shows, the empty ones included — "empty" is an answer too.
        .filter((b) => !lineFilterOn || b.lines.length > 0),
    }))
    .filter((g) => g.bins.length > 0);

  // One bin open at a time (owner, 2026-12-30: "should not look too
  // messy"). It opens on the fullest one — or, while filtering, the one
  // with the most matching lines — so nobody has to click to see stock.
  const flat = shown.flatMap((g) => g.bins);
  const weight = (b: BinWithLines): number => (lineFilterOn ? b.lines.length : b.unitsOnHand);
  const current =
    flat.find((b) => b.id === pickedBinId) ??
    flat.reduce<BinWithLines | null>(
      (best, b) => (best === null || weight(b) > weight(best) ? b : best),
      null,
    );
  const filtersOn = [warehouseId, type, sellerId].filter((v) => v !== '').length;

  return (
    <Stack>
      <div className="bin-find">
        <TextField
          id="bc-search"
          label={tr('warehouseBinsBinContentsOverview.productSkuOrBatch')}
          value={search}
          placeholder={tr('warehouseBinsBinContentsOverview.eGKrtRedL')}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Button
          variant="ghost"
          size="md"
          icon={<SlidersHorizontal size={16} />}
          aria-expanded={filtersOpen}
          aria-controls="bc-filters"
          onClick={() => setFiltersOpen((v) => !v)}
        >
          {filtersOn > 0 ? tr('binsTabs.filtersOn', { count: filtersOn }) : tr('binsTabs.filters')}
        </Button>
        <InfoButton
          title={tr('warehouseBinsBinContentsOverview.whatSInEveryBin')}
          text={tr('warehouseBinsBinContentsOverview.eachBinWithTheProduct')}
        />
      </div>

      {filtersOpen && (
        <div id="bc-filters">
          <Toolbar>
            {all.length > 1 && (
              <Select
                id="bc-wh"
                label={tr('warehouseBinsBinContentsOverview.warehouse')}
                value={warehouseId}
                onChange={(e) => setWarehouseId(e.target.value)}
              >
                <option value="">{tr('warehouseBinsBinContentsOverview.allWarehouses')}</option>
                {all.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.code} — {w.name}
                  </option>
                ))}
              </Select>
            )}
            <Select
              id="bc-type"
              label={tr('warehouseBinsBinContentsOverview.binType')}
              value={type}
              onChange={(e) => setType(e.target.value)}
            >
              <option value="">{tr('warehouseBinsBinContentsOverview.allTypes')}</option>
              {types.map((t) => (
                <option key={t} value={t}>
                  {binTypeLabelIn(tr, t)}
                </option>
              ))}
            </Select>
            <Select
              id="bc-seller"
              label={tr('warehouseBinsBinContentsOverview.client')}
              value={sellerId}
              onChange={(e) => setSellerId(e.target.value)}
            >
              <option value="">{tr('warehouseBinsBinContentsOverview.allClients')}</option>
              {sellers.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </Select>
          </Toolbar>
        </div>
      )}

      {overview.isLoading ? (
        <SkeletonRows rows={6} cols={6} />
      ) : overview.isError ? (
        <InlineError
          message={serverVerdict(overview.error)}
          retry={() => void overview.refetch()}
        />
      ) : shown.length === 0 ? (
        <EmptyState
          title={
            all.length === 0
              ? tr('warehouseBinsBinContentsOverview.noWarehousesYet')
              : tr('warehouseBinsBinContentsOverview.nothingMatches')
          }
          description={
            all.length === 0
              ? tr('warehouseBinsBinContentsOverview.createAWarehouseBelowIt')
              : tr('warehouseBinsBinContentsOverview.clearAFilterToSee')
          }
        />
      ) : (
        <>
          {shown.map(({ warehouse, bins }) => (
            <section key={warehouse.id} className="bin-group" aria-label={warehouse.name}>
              <h3 className="bin-group__title">
                {warehouse.code} — {warehouse.name}
                {!warehouse.binTrackingEnabled && (
                  <InfoButton
                    title={`${warehouse.code} — ${warehouse.name}`}
                    text={tr('warehouseBinsBinContentsOverview.locationTrackingOffStockWith')}
                  />
                )}
              </h3>
              <div className="bin-tiles">
                {bins.map((b) => (
                  <BinTile
                    key={b.id}
                    bin={b}
                    active={b.id === current?.id}
                    onPick={() => setPickedBinId(b.id)}
                  />
                ))}
              </div>
            </section>
          ))}
          {current !== null && (
            <BinCard key={current.id} bin={current} lineFilterOn={lineFilterOn} />
          )}
        </>
      )}
    </Stack>
  );
}

/** One bin as a tile: its name, what it is for, and how much is in it. */
function BinTile({
  bin,
  active,
  onPick,
}: {
  readonly bin: BinWithLines;
  readonly active: boolean;
  readonly onPick: () => void;
}): ReactElement {
  const tr = useT();
  const empty = bin.lineCount === 0;
  return (
    <button
      type="button"
      className="bin-tile"
      aria-pressed={active}
      data-empty={empty ? '1' : undefined}
      onClick={onPick}
    >
      <span className="bin-tile__code sk-ident">{bin.code}</span>
      <span className="bin-tile__type">{binTypeLabelIn(tr, bin.type)}</span>
      <span className="bin-tile__total sk-figure" data-testid={`bin-total-${bin.code}`}>
        {empty ? (
          tr('warehouseBinsBinContentsOverview.empty')
        ) : (
          <>
            <Num value={bin.unitsOnHand} suffix=" units" /> ·{' '}
            <Num value={bin.skuCount} suffix={bin.skuCount === 1 ? ' SKU' : ' SKUs'} />
            {bin.unitsReserved > 0 && (
              <>
                {' '}
                · <Num value={bin.unitsReserved} />{' '}
                {tr('warehouseBinsBinContentsOverview.reservedForPicks')}
              </>
            )}
          </>
        )}
      </span>
    </button>
  );
}

/** Lines shown before "show all": a long bin should not be a long page. */
const FIRST_LINES = 10;

function BinCard({
  bin,
  lineFilterOn,
}: {
  readonly bin: BinWithLines;
  readonly lineFilterOn: boolean;
}): ReactElement {
  const tr = useT();
  const [showAll, setShowAll] = useState(false);
  const empty = bin.lineCount === 0;
  const lines = showAll ? bin.lines : bin.lines.slice(0, FIRST_LINES);
  return (
    <Panel>
      <div className="bin-card__head">
        <div className="bin-card__id">
          <Link href={`/warehouse/bins/${bin.id}`} className="stk-link sk-ident bin-card__code">
            {bin.code}
          </Link>
          <ToneText tone="muted">{binTypeLabelIn(tr, bin.type)}</ToneText>
          <ToneText tone="faint">
            {tr('warehouseBinsBinContentsOverview.zone', { value: bin.zoneCode ?? '—' })}
          </ToneText>
          {bin.pickable ? (
            <ToneText tone="faint">pickable</ToneText>
          ) : (
            <ToneText tone="bad">{tr('warehouseBinsBinContentsOverview.notPickable')}</ToneText>
          )}
        </div>
        <TextLink href={`/warehouse/bins/${bin.id}`}>{tr('binsTabs.openBin')}</TextLink>
      </div>

      {/* Said even when empty: "what is R-01-01 for" is half the question. */}
      <BinNote type={bin.type} />

      {empty && <p className="stk-note">{tr('binsTabs.nothingHere')}</p>}
      {!empty && bin.lines.length > 0 && <LinesTable lines={lines} />}
      {lines.length < bin.lines.length && (
        <Button
          variant="ghost"
          size="md"
          icon={<ChevronDown size={16} />}
          onClick={() => setShowAll(true)}
        >
          {tr('binsTabs.showAll', { count: bin.lines.length })}
        </Button>
      )}

      {bin.linesNotShown > 0 && (
        <p className="stk-note">
          {lineFilterOn ? tr('warehouseBinsBinContentsOverview.filtersApplyToTheLines') : ''}
          <TextLink href={`/warehouse/bins/${bin.id}`}>
            {tr('warehouseBinsBinContentsOverview.moreLineOpen', {
              linesNotShown: bin.linesNotShown,
              value: bin.linesNotShown === 1 ? '' : tr('common.pluralS'),
              code: bin.code,
            })}
          </TextLink>
        </p>
      )}
    </Panel>
  );
}

/** The open bin's products. The SKU sits under the name: one column less. */
function LinesTable({ lines }: { readonly lines: readonly BinStockLine[] }): ReactElement {
  const tr = useT();
  return (
    <Table>
      <THead>
        <Tr>
          <Th>{tr('warehouseBinsBinContentsOverview.product')}</Th>
          <Th>{tr('warehouseBinsBinContentsOverview.client')}</Th>
          <Th>{tr('warehouseBinsBinContentsOverview.batch')}</Th>
          <Th align="right">{tr('warehouseBinsBinContentsOverview.onHand')}</Th>
          <Th align="right">{tr('warehouseBinsBinContentsOverview.reserved')}</Th>
        </Tr>
      </THead>
      <TBody>
        {lines.map((l) => (
          <Tr key={l.stockLevelId}>
            <Td>
              <ProductCell line={l} withSku />
            </Td>
            <Td>{l.sellerName ?? <Ident value={l.sellerId} />}</Td>
            <Td>
              <BatchCell line={l} />
            </Td>
            <Td align="right" className="sk-figure">
              <Num value={l.qtyOnHand} />
            </Td>
            <Td align="right" className="sk-figure">
              {l.qtyReserved > 0 ? <Num value={l.qtyReserved} /> : '—'}
            </Td>
          </Tr>
        ))}
      </TBody>
    </Table>
  );
}

export function ProductCell({
  line,
  withSku = false,
}: {
  readonly line: BinStockLine;
  /** Print the SKU under the name (a table with no SKU column of its own). */
  readonly withSku?: boolean;
}): ReactElement {
  const tr = useT();
  return (
    <span className="bin-product">
      <ProductThumb src={line.thumbnailUrl} size={36} alt={line.productName ?? ''} />
      {line.productName === null ? (
        // The variant was deleted from the catalogue; the stock is still real.
        <span className="stk-muted">
          {tr('warehouseBinsBinContentsOverview.deletedProduct')} <Ident value={line.variantId} />
        </span>
      ) : (
        <span>
          {line.productName}
          {line.variantLabel !== null && <span className="stk-sub">{line.variantLabel}</span>}
          {withSku && line.skuCode !== null && (
            <span className="stk-sub">
              <Code>{line.skuCode}</Code>
            </span>
          )}
        </span>
      )}
    </span>
  );
}

export function BatchCell({ line }: { readonly line: BinStockLine }): ReactElement {
  const tr = useT();
  const locale = useLocale();
  return (
    <span>
      <Code>{line.batchCode}</Code>
      {line.batchExpiresAt !== null && (
        <span className="stk-sub">
          {tr('warehouseBinsBinContentsOverview.expires', {
            value: formatDate(line.batchExpiresAt, locale),
          })}
        </span>
      )}
    </span>
  );
}
