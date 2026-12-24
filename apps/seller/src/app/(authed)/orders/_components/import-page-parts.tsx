'use client';

import { useId, type ReactElement, type ReactNode } from 'react';
import { AlertTriangle, Check, ChevronDown, ChevronRight } from 'lucide-react';
import { TooltipCard } from '@skydrop/ui/app/tooltip-card';
import type { CsvColumnGuideColumn, CsvColumnLevel } from '@skydrop/ui/app/csv-column-guide';
import './import-page.css';

/**
 * The compact view of the bulk-import page. Pure presentation: every
 * decision (which step, which columns, what is open) is passed in from
 * the panel's existing state and the importer's own column data.
 */

/** One slim row of four steps; collapses to "Step n of 4 · label" on a phone. */
export function ImportSteps({
  label,
  steps,
  current,
  doneThrough,
  mobileText,
}: {
  readonly label: string;
  readonly steps: readonly string[];
  /** 1-based index of the highlighted step. */
  readonly current: number;
  /** 1-based; every step up to and including this one shows a tick. */
  readonly doneThrough: number;
  readonly mobileText: string;
}): ReactElement {
  return (
    <div className="imp-steps">
      <ol className="imp-steps__list" aria-label={label}>
        {steps.map((s, i) => {
          const n = i + 1;
          const done = n <= doneThrough;
          return (
            <li
              key={s}
              className="imp-step"
              data-state={n === current ? 'current' : done ? 'done' : 'todo'}
              aria-current={n === current ? 'step' : undefined}
            >
              <span className="imp-step__dot" aria-hidden>
                {done ? <Check size={12} strokeWidth={3} /> : n}
              </span>
              <span className="imp-step__label">{s}</span>
              {n < steps.length ? (
                <ChevronRight size={14} className="imp-step__sep" aria-hidden />
              ) : null}
            </li>
          );
        })}
      </ol>
      <p className="imp-steps__mobile">{mobileText}</p>
    </div>
  );
}

export interface GuideChipLabels {
  readonly groupEvery: string;
  readonly groupOnce: string;
  readonly groupOptional: string;
  readonly example: (sample: string) => string;
  readonly important: string;
  readonly ignored: (count: number) => string;
  readonly fullGuide: string;
  readonly title: string;
}

const GROUPS: ReadonlyArray<{
  level: CsvColumnLevel;
  key: 'groupEvery' | 'groupOnce' | 'groupOptional';
  tone: 'accent' | 'neutral';
}> = [
  { level: 'EVERY_ROW', key: 'groupEvery', tone: 'accent' },
  { level: 'ONCE_PER_ORDER', key: 'groupOnce', tone: 'accent' },
  { level: 'OPTIONAL', key: 'groupOptional', tone: 'neutral' },
];

/**
 * The right-hand card. Groups are derived from the SAME `level` field the
 * full `CsvColumnGuide` table draws, so a column that becomes required
 * moves group by itself; nothing here lists a column. NOT_USED columns are
 * only counted. `warnFields` get a warning dot (Address Line2 is the most
 * common reason a whole file fails), with the reason in the tooltip.
 */
export function CompactColumnGuide({
  columns,
  notes,
  labels,
  warnFields,
  open,
  onToggle,
  panelId,
}: {
  readonly columns: readonly CsvColumnGuideColumn[];
  readonly notes: Readonly<Record<string, string>>;
  readonly labels: GuideChipLabels;
  readonly warnFields: readonly string[];
  readonly open: boolean;
  readonly onToggle: () => void;
  readonly panelId: string;
}): ReactElement {
  const ignored = columns.filter((c) => c.level === 'NOT_USED').length;
  return (
    <section className="imp-card imp-guide" aria-label={labels.title}>
      <h2 className="imp-guide__title">{labels.title}</h2>
      <div className="imp-guide__groups">
        {GROUPS.map((g) => {
          const cols = columns.filter((c) => c.level === g.level);
          if (cols.length === 0) return null;
          return (
            <div key={g.level} className="imp-group">
              <h3 className="imp-group__label">{labels[g.key]}</h3>
              <ul className="imp-group__chips">
                {cols.map((c) => {
                  const warn = warnFields.includes(c.field);
                  const note = notes[c.field] ?? '';
                  const sample = c.sample !== undefined && c.sample !== '' ? c.sample : null;
                  return (
                    <li key={c.field} className="imp-chipwrap">
                      <TooltipCard
                        layer="fixed"
                        title={c.header}
                        description={
                          <>
                            {note}
                            {sample !== null ? (
                              <span className="imp-chip__eg">{labels.example(sample)}</span>
                            ) : null}
                          </>
                        }
                      >
                        <button
                          type="button"
                          className="imp-chip"
                          data-tone={g.tone}
                          data-warn={warn || undefined}
                        >
                          {/* Icon LEADS the chip. Trailing, it read as a
                              full stop; leading, the eye finds it before
                              it has read the label. */}
                          {warn ? (
                            <>
                              <AlertTriangle
                                className="imp-chip__dot"
                                size={14}
                                strokeWidth={2.5}
                                aria-hidden
                              />
                              <span className="imp-sr">{labels.important}</span>
                            </>
                          ) : null}
                          <span className="imp-chip__text">{c.header}</span>
                        </button>
                      </TooltipCard>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
      <div className="imp-guide__foot">
        <span className="imp-guide__ignored">{labels.ignored(ignored)}</span>
        <button
          type="button"
          className="imp-guide__toggle"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={onToggle}
        >
          {labels.fullGuide}
          <ChevronDown
            size={14}
            aria-hidden
            className="imp-guide__chev"
            data-open={open || undefined}
          />
        </button>
      </div>
    </section>
  );
}

/** Animated disclosure (grid rows 0fr to 1fr) holding the existing full guide. */
export function GuideDisclosure({
  open,
  id,
  children,
}: {
  readonly open: boolean;
  readonly id: string;
  readonly children: ReactNode;
}): ReactElement {
  return (
    <div id={id} className="imp-disclosure" data-open={open || undefined} inert={!open}>
      <div className="imp-disclosure__inner">{children}</div>
    </div>
  );
}

export function useGuidePanelId(): string {
  return `imp-guide-${useId()}`;
}

/** One worked example: what is typed, and what goes in the parcel. */
export interface MultiProductExample {
  readonly rows: ReadonlyArray<{ readonly sku: string; readonly qty: string }>;
  readonly packs: string;
}

/**
 * "Several products in one order" — always visible on the orders import
 * page (owner, 2026-12-24). Clients put the TOTAL number of items in
 * Quantity on a combined cell ("Blue Tea, Coffee x2", Quantity 3), but the
 * importer reads Quantity as "this many of each product in the cell"
 * (sku-cell.ts), so that row packs 3 + 6. The rule is shown with the three
 * right ways and the one wrong way side by side, never buried in the
 * column table.
 */
export function MultiProductGuide({
  labels,
  ways,
  wrong,
}: {
  readonly labels: {
    readonly title: string;
    readonly lead: string;
    readonly colSku: string;
    readonly colQty: string;
    readonly colPacks: string;
    readonly wrongTitle: string;
    readonly wrongWhy: string;
    readonly footnote: string;
  };
  readonly ways: ReadonlyArray<{ readonly title: string; readonly example: MultiProductExample }>;
  readonly wrong: MultiProductExample;
}): ReactElement {
  const headingId = useId();
  const table = (ex: MultiProductExample, tone: 'ok' | 'bad'): ReactElement => (
    <div className={`imp-multi__ex imp-multi__ex--${tone}`}>
      <div className="imp-multi__rows" role="table" aria-label={labels.colSku}>
        <div className="imp-multi__row imp-multi__row--head" role="row">
          <span role="columnheader">{labels.colSku}</span>
          <span role="columnheader">{labels.colQty}</span>
        </div>
        {ex.rows.map((r, i) => (
          <div className="imp-multi__row" role="row" key={i}>
            <code role="cell" className="imp-multi__sku">
              {r.sku}
            </code>
            <span role="cell" className="imp-multi__qty sk-figure">
              {r.qty}
            </span>
          </div>
        ))}
      </div>
      <p className="imp-multi__packs">
        <span className="imp-multi__packs-label">{labels.colPacks}</span>
        <strong>{ex.packs}</strong>
      </p>
    </div>
  );
  return (
    <section className="imp-card imp-multi" aria-labelledby={headingId}>
      <h2 id={headingId} className="imp-multi__title">
        {labels.title}
      </h2>
      <p className="imp-multi__lead">{labels.lead}</p>
      <ol className="imp-multi__ways">
        {ways.map((w, i) => (
          <li key={i} className="imp-multi__way">
            <span className="imp-multi__num sk-figure" aria-hidden="true">
              <Check size={14} />
            </span>
            <span className="imp-multi__way-title">{w.title}</span>
            {table(w.example, 'ok')}
          </li>
        ))}
      </ol>
      <div className="imp-multi__wrong" role="note">
        <p className="imp-multi__wrong-title">
          <AlertTriangle size={16} aria-hidden="true" />
          <span>{labels.wrongTitle}</span>
        </p>
        {table(wrong, 'bad')}
        <p className="imp-multi__wrong-why">{labels.wrongWhy}</p>
      </div>
      <p className="imp-multi__foot">{labels.footnote}</p>
    </section>
  );
}
