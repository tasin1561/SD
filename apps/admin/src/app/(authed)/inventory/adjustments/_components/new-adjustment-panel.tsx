'use client';

import { useState, type ReactElement } from 'react';
import { useToast } from '@skydrop/ui/app/toast';
import { Plus } from 'lucide-react';
import { AsyncButton } from '@skydrop/ui/app/async-button';
import { Button } from '@skydrop/ui/app/button';
import { Dialog, DialogFooter } from '@skydrop/ui/app/dialog';
import { Select } from '@skydrop/ui/app/select';
import { TextArea, TextField } from '@skydrop/ui/app/text-field';
import { ADJUSTMENT_REASON_CODES, type AdjustmentPrefill } from '@/lib/adjustment-prefill';
import { serverVerdict } from '@/lib/server-verdict';
import { usePermission } from '@/lib/use-permission';
import { useCreateAdjustment } from '@/lib/inventory-hooks';
import {
  FieldGrid,
  InlineError,
  Note,
  Panel,
  Stack,
  mutationPhase,
} from '../../_components/stock-kit';
import { useT } from '@/i18n/client';
import { useWarehouseOptions } from '@/lib/ops-hooks';
import {
  BatchPick,
  BinPick,
  ClientPick,
  ProductPick,
  type PickedProduct,
} from '@/components/easy/id-picks';

/**
 * Raising a stock correction.
 *
 * ── WHY THIS WAS MISSING AND WHY IT MATTERED ─────────────────────────
 * INV-8 routes anything above the value threshold to PENDING and waits
 * for a second person. That approval queue shipped with a reader and no
 * writer: it could never receive a row, above-threshold stock could not
 * be corrected through any interface, and
 * `inventory.adjustments.create` was a permission nobody could use.
 *
 * ── THE GRAIN IS (VARIANT, BIN, BATCH) ───────────────────────────────
 * Stock is held per variant per bin per batch, so an adjustment naming
 * only a SKU cannot be applied to anything. The ids are typed rather
 * than picked from dropdowns because the operator raising one is reading
 * them off a count sheet or the movements report — and a picker over
 * every bin × batch in a warehouse is a worse way to find the one line
 * you already know.
 *
 * ── SIGN AND TYPE ARE BOTH ASKED FOR ─────────────────────────────────
 * `type` says INCREASE or DECREASE and `qtyChange` is signed. The server
 * checks the two agree rather than inferring one from the other, so this
 * form derives the sign from the type: an operator who types "-5" on a
 * DECREASE means the same thing as "5", and guessing wrong moves stock
 * the wrong way.
 */
const REASON_CODES = ADJUSTMENT_REASON_CODES;

/**
 * `prefill` — opened from a bin's contents ("Adjust"): the line is already
 * known, so the form opens filled and the operator states only how many
 * and why. Every field stays editable, and the server decides (FE-2).
 */
export function NewAdjustmentPanel({
  prefill = null,
}: {
  readonly prefill?: AdjustmentPrefill | null;
} = {}): ReactElement | null {
  const t = useT();
  const toast = useToast();
  const mayCreate = usePermission('inventory.adjustments.create');
  const create = useCreateAdjustment();

  const [open, setOpen] = useState(prefill !== null);
  const [sellerId, setSellerId] = useState(prefill?.sellerId ?? '');
  const [type, setType] = useState<'INCREASE' | 'DECREASE'>('DECREASE');
  const [reasonCode, setReasonCode] = useState<string>(prefill?.reasonCode ?? 'COUNTING_ERROR');
  const [description, setDescription] = useState('');
  const [variantId, setVariantId] = useState(prefill?.variantId ?? '');
  const [binId, setBinId] = useState(prefill?.binId ?? '');
  const warehouses = useWarehouseOptions();
  const [pickWarehouseId, setPickWarehouseId] = useState('');
  const [lineProduct, setLineProduct] = useState<PickedProduct | null>(null);
  const [batchId, setBatchId] = useState(prefill?.batchId ?? '');
  const [qty, setQty] = useState('');
  const [unitCost, setUnitCost] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (!mayCreate) return null;

  function reset(): void {
    setSellerId('');
    setType('DECREASE');
    setReasonCode('COUNTING_ERROR');
    setDescription('');
    setVariantId('');
    setBinId('');
    setBatchId('');
    setQty('');
    setUnitCost('');
    setError(null);
  }

  const qtyNum = Math.abs(Number(qty));
  const qtyValid = qty.trim() !== '' && Number.isInteger(qtyNum) && qtyNum > 0;
  /*
    THE COST IS OPTIONAL HERE AND SOMETIMES MANDATORY ON THE SERVER, and
    that asymmetry is deliberate: this form knows a batch id, not what
    the batch cost, so only the server can say whether it is needed
    (FE-2). What the form must do is make it POSSIBLE to answer — see
    the field below.
  */
  const costNum = unitCost.trim() === '' ? null : Number(unitCost);
  const costValid = costNum === null || (Number.isFinite(costNum) && costNum >= 0);
  const complete =
    sellerId.trim() !== '' &&
    variantId.trim() !== '' &&
    binId.trim() !== '' &&
    batchId.trim() !== '' &&
    qtyValid &&
    costValid;

  async function onSubmit(): Promise<void> {
    setError(null);
    try {
      // Sign derived from the type, never from what was typed — the
      // server rejects a mismatch, and an operator typing "-5" on a
      // DECREASE means the same as "5".
      const signed = type === 'DECREASE' ? -qtyNum : qtyNum;
      const result = await create.mutateAsync({
        sellerId: sellerId.trim(),
        // The warehouse the shelf was picked from. Left out, the server
        // assumes the default warehouse (Kolkata Main), so any Dhaka
        // Intake stock was refused as "batch not found" (2026-12-30).
        ...(pickWarehouseId !== '' ? { warehouseId: pickWarehouseId } : {}),
        type,
        reasonCode,
        ...(description.trim() ? { description: description.trim() } : {}),
        lines: [
          {
            variantId: variantId.trim(),
            binId: binId.trim(),
            batchId: batchId.trim(),
            qtyChange: signed,
            ...(costNum === null ? {} : { unitCostInr: costNum }),
          },
        ],
      });
      setOpen(false);
      reset();
      // The server decides whether this applied or queued (INV-8's
      // threshold). Reporting which is the whole point — "saved" would
      // leave the operator not knowing if stock moved.
      toast.success(
        result.status === 'PENDING'
          ? t('inventoryAdjustmentsNewAdjustmentPanel.raisedWaitingForApprovalBefore')
          : t('inventoryAdjustmentsNewAdjustmentPanel.appliedStockAdjusted', {
              status: result.status,
            }),
      );
    } catch (err) {
      setError(serverVerdict(err));
    }
  }

  return (
    <>
      <Button variant="primary" size="md" icon={<Plus size={16} />} onClick={() => setOpen(true)}>
        {t('inventoryAdjustmentsNewAdjustmentPanel.newAdjustment')}
      </Button>

      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!next) {
            setOpen(false);
            reset();
          }
        }}
        title={t('inventoryAdjustmentsNewAdjustmentPanel.raiseAStockAdjustment')}
        footer={
          <DialogFooter>
            <Button
              variant="secondary"
              size="md"
              onClick={() => {
                setOpen(false);
                reset();
              }}
            >
              {t('inventoryAdjustmentsNewAdjustmentPanel.cancel')}
            </Button>
            <AsyncButton
              variant="primary"
              size="md"
              state={mutationPhase(create)}
              labels={{
                idle: t('inventoryAdjustmentsNewAdjustmentPanel.raiseAdjustment'),
                busy: t('inventoryAdjustmentsNewAdjustmentPanel.raising'),
              }}
              disabled={!complete || create.isPending}
              onClick={() => void onSubmit()}
            />
          </DialogFooter>
        }
      >
        <Stack>
          <Note>{t('inventoryAdjustmentsNewAdjustmentPanel.correctsCountedStockForOne')}</Note>

          {error !== null && <InlineError message={error} />}

          <ClientPick value={sellerId} onChange={setSellerId} requiredMark>
            <TextField
              label={t('inventoryAdjustmentsNewAdjustmentPanel.clientId')}
              requiredMark
              inputClassName="sk-ident"
              value={sellerId}
              onChange={(e) => setSellerId(e.target.value)}
            />
          </ClientPick>

          <FieldGrid columns={2}>
            <Select
              label={t('inventoryAdjustmentsNewAdjustmentPanel.direction')}
              requiredMark
              value={type}
              onChange={(e) => setType(e.target.value as 'INCREASE' | 'DECREASE')}
            >
              <option value="DECREASE">
                {t('inventoryAdjustmentsNewAdjustmentPanel.removeStock')}
              </option>
              <option value="INCREASE">
                {t('inventoryAdjustmentsNewAdjustmentPanel.addStock')}
              </option>
            </Select>
            <TextField
              label={t('inventoryAdjustmentsNewAdjustmentPanel.quantity')}
              requiredMark
              hint={t('inventoryAdjustmentsNewAdjustmentPanel.howManyUnitsUnsigned')}
              inputMode="numeric"
              inputClassName="sk-figure"
              value={qty}
              onChange={(e) => setQty(e.target.value)}
            />
          </FieldGrid>

          <Select
            label={t('inventoryAdjustmentsNewAdjustmentPanel.reason')}
            requiredMark
            value={reasonCode}
            onChange={(e) => setReasonCode(e.target.value)}
          >
            {REASON_CODES.map((c) => (
              <option key={c} value={c}>
                {t(`ezAdjust.reason.${c}`)}
              </option>
            ))}
          </Select>

          <Panel>
            <Note tone="faint">
              {t('inventoryAdjustmentsNewAdjustmentPanel.stockIsHeldPerBatch')}
            </Note>
            <ProductPick value={variantId} onChange={setVariantId} known={lineProduct}>
              <TextField
                label={t('inventoryAdjustmentsNewAdjustmentPanel.variantId')}
                requiredMark
                inputClassName="sk-ident"
                value={variantId}
                onChange={(e) => setVariantId(e.target.value)}
              />
            </ProductPick>
            {/* The warehouse is not sent: it only decides which shelves the
                list below offers. */}
            {(warehouses.data ?? []).length > 0 && (
              <Select
                label={t('ezPick.warehouse')}
                hint={t('ezPick.warehouseHint')}
                value={pickWarehouseId}
                onChange={(e) => setPickWarehouseId(e.target.value)}
              >
                <option value="">{t('ezPick.choose')}</option>
                {(warehouses.data ?? []).map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </Select>
            )}
            <BinPick warehouseId={pickWarehouseId} value={binId} onChange={setBinId} requiredMark>
              <TextField
                label={t('inventoryAdjustmentsNewAdjustmentPanel.binId')}
                requiredMark
                inputClassName="sk-ident"
                value={binId}
                onChange={(e) => setBinId(e.target.value)}
              />
            </BinPick>
            <BatchPick
              binId={binId}
              variantId={variantId}
              value={batchId}
              onChange={setBatchId}
              onLine={(line) => {
                // The shelf line names the client and the product too.
                setSellerId(line.sellerId);
                setVariantId(line.variantId);
                setLineProduct({
                  variantId: line.variantId,
                  productName: line.productName,
                  variantLabel: line.variantLabel,
                  skuCode: line.skuCode,
                  sellerCompanyName: line.sellerName,
                });
              }}
              requiredMark
            >
              <TextField
                label={t('inventoryAdjustmentsNewAdjustmentPanel.batchId')}
                requiredMark
                inputClassName="sk-ident"
                value={batchId}
                onChange={(e) => setBatchId(e.target.value)}
              />
            </BatchPick>
            {/*
              WITHOUT THIS FIELD, MOST BATCHES COULD NOT BE ADJUSTED AT
              ALL. The value impact decides whether an adjustment needs a
              second person (INV-8), and it is `unitCostInr` × quantity —
              taken from the line if it carries one, otherwise from the
              batch. A batch with neither is refused outright
              (`ADJUSTMENT_LINE_COST_MISSING`), and a batch with no
              recorded cost is an ORDINARY state the product already
              acknowledges elsewhere: the seller's own stock page leaves
              those units out of "value at cost" and says why. The API
              has always accepted a per-line override; this form never
              offered one, so every "Adjust" link on a bin's contents led
              to a form that could not be submitted and a verdict naming
              a field nobody could see. Found on 2026-10-01 writing L1,
              with 62 of 64 batches on the demo box carrying no cost.
            */}
            <TextField
              label={t('inventoryAdjustmentsNewAdjustmentPanel.unitCost')}
              hint={t('inventoryAdjustmentsNewAdjustmentPanel.onlyNeededWhenTheBatch')}
              inputMode="decimal"
              inputClassName="sk-figure"
              value={unitCost}
              onChange={(e) => setUnitCost(e.target.value)}
              {...(costValid
                ? {}
                : { error: t('inventoryAdjustmentsNewAdjustmentPanel.mustBeANumberZero') })}
            />
          </Panel>

          <TextArea
            label={t('inventoryAdjustmentsNewAdjustmentPanel.whatHappened')}
            hint={t('inventoryAdjustmentsNewAdjustmentPanel.keptOnTheAdjustmentThe')}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={2}
            maxLength={2000}
            showCount
          />
        </Stack>
      </Dialog>
    </>
  );
}
