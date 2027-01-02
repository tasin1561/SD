'use client';

import { useState, type ReactElement } from 'react';
import { RotateCcw, SlidersHorizontal } from 'lucide-react';
import { Button } from '@skydrop/ui/app/button';
import { AsyncButton } from '@skydrop/ui/app/async-button';
import { Dialog, DialogFooter } from '@skydrop/ui/app/dialog';
import { TextField } from '@skydrop/ui/app/text-field';
import { SkeletonRows } from '@skydrop/ui/app/skeleton';
import { EmptyState, ErrorState } from '@skydrop/ui/app/empty-state';
import { StatusChip } from '@skydrop/ui/app/status-chip';
import { TBody, Table, Td, THead, Th, Tr } from '@skydrop/ui/app/data-table';
import { AcAlert, AcSection } from '../../settings/_components/ac-parts';
import { FilterPills } from '@/components/easy/filter-pills';
import {
  useClearOverride,
  useSellerSettings,
  useSetOverride,
  type ResolvedSetting,
} from './seller-settings-hooks';
import { ConfirmationCallsPanel, isConfirmationKey } from './seller-confirmation-panel';
import { COURIER_CHOICE_KEY, CourierChoicePanel } from './seller-courier-choice-panel';
import { serverVerdict } from '@/lib/server-verdict';
import {
  fallbackSettingName,
  parseList,
  settingGuide,
  settingValueLabel,
} from '@/lib/system-setting-guide';
import {
  SettingExplanation,
  SettingName,
  SettingValueEditor,
  compareByGuide,
  hasMultiChoice,
} from '@/components/setting-guide-ui';
import { useT } from '@/i18n/client';
import { richMessage } from '@/i18n/client';

/**
 * Per-seller setting overrides (SET-1).
 *
 * R0 built a generic mechanism so seller-specific behaviour would stop
 * accreting as nullable columns on `sellers` — and then nothing surfaced
 * it, so no override could be set through any interface. Every seller
 * ran on system defaults regardless of what was agreed with them.
 *
 * The screen shows every overridable key with its EFFECTIVE value and
 * where that value came from, because "what is this seller actually on"
 * is the question, and an override list alone answers only half of it.
 *
 * Clamping is enforced server-side at write time, not here (FE-2): if a
 * value is outside the key's allowed range the server refuses and its
 * verdict is shown verbatim. Mirroring the bounds client-side would be
 * a second copy of the policy to drift.
 *
 * Each row leads with a plain-English name from `system-setting-guide`
 * (the same words the global /settings page shows) and keeps the key
 * underneath for whoever needs to search for it; the (i) beside the name
 * says what the setting decides, with an example. A setting with known
 * choices is overridden from a list that says what each choice does.
 */

export function SellerSettingsSection({ sellerId }: { readonly sellerId: string }): ReactElement {
  const t = useT();
  const list = useSellerSettings(sellerId);
  const clear = useClearOverride(sellerId);
  const [editing, setEditing] = useState<ResolvedSetting | null>(null);

  // The phone-confirmation pair has its own panel (a switch and a bounded
  // field read better than two generic rows); it writes through the SAME
  // override endpoints, so it is a view onto the mechanism, not a second one.
  const all = list.data ?? [];
  const items = sortByGroup(
    all.filter((s) => !isConfirmationKey(s.key) && s.key !== COURIER_CHOICE_KEY),
  );
  const overridden = all.filter((s) => s.source === 'SELLER_OVERRIDE');
  // What is different for THIS client is the question asked on this page,
  // so that is the list shown first whenever anything is different. Every
  // setting is one tap away under "All settings", and a search finds one
  // by its plain name or its key.
  const changedCount = items.filter((s) => s.source === 'SELLER_OVERRIDE').length;
  const [view, setView] = useState<'changed' | 'all' | null>(null);
  const [find, setFind] = useState('');
  const mode = view ?? (changedCount > 0 ? 'changed' : 'all');
  const needle = find.trim().toLowerCase();
  const shown = items
    .filter((s) => needle !== '' || mode === 'all' || s.source === 'SELLER_OVERRIDE')
    .filter(
      (s) =>
        needle === '' ||
        s.key.toLowerCase().includes(needle) ||
        (settingGuide(s.key)?.name ?? fallbackSettingName(s.key)).toLowerCase().includes(needle),
    );

  return (
    <AcSection
      id="cd-settings"
      title={t('sellersSellerSettingsSection.settingsForThisClient')}
      note={
        overridden.length === 0
          ? t('sellersSellerSettingsSection.everythingIsOnTheSystem')
          : t('sellersSellerSettingsSection.ofKeysAreOverriddenFor', {
              length: overridden.length,
              length2: all.length,
            })
      }
      flush
    >
      <ConfirmationCallsPanel sellerId={sellerId} settings={all} />
      <CourierChoicePanel sellerId={sellerId} settings={all} />

      {list.isLoading ? (
        <SkeletonRows rows={4} />
      ) : list.isError ? (
        <ErrorState message={serverVerdict(list.error)} retry={() => void list.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState
          bare
          title={t('sellersSellerSettingsSection.nothingOverridable')}
          description={t('sellersSellerSettingsSection.aKeyBecomesSettablePer')}
        />
      ) : (
        <>
          <div className="cd-settings-bar">
            <FilterPills
              label={t('sellersSellerSettingsSection.settingsForThisClient')}
              value={mode}
              onChange={setView}
              options={[
                { key: 'changed', label: t('ezClient.changed'), count: changedCount },
                { key: 'all', label: t('ezClient.all'), count: items.length },
              ]}
            />
            <TextField
              aria-label={t('ezClient.find')}
              placeholder={t('ezClient.find')}
              value={find}
              onChange={(e) => setFind(e.target.value)}
            />
          </div>
          {shown.length === 0 && (
            <p className="cd-settings-empty">
              {needle === '' ? t('ezClient.nothingChanged') : t('ezClient.noMatch')}
            </p>
          )}
          <div className="ez-wrap ez-cards cd-settings" hidden={shown.length === 0}>
            <Table caption={t('sellersSellerSettingsSection.settingsForThisClient')}>
              <THead>
                <Tr>
                  <Th>{t('sellersSellerSettingsSection.setting')}</Th>
                  <Th>{t('sellersSellerSettingsSection.inEffect')}</Th>
                  <Th>{t('sellersSellerSettingsSection.systemDefault')}</Th>
                  <Th>{t('sellersSellerSettingsSection.source')}</Th>
                  <Th align="right">{t('sellersSellerSettingsSection.actions')}</Th>
                </Tr>
              </THead>
              <TBody>
                {shown.map((s) => (
                  <Tr key={s.key}>
                    <Td>
                      <SettingName settingKey={s.key} showGroup />
                    </Td>
                    <Td>
                      <span className="ac-strong">{settingValueLabel(s.key, s.value)}</span>
                    </Td>
                    <Td className={s.source === 'SELLER_OVERRIDE' ? undefined : 'cd-same'}>
                      <span className="ac-faint">{settingValueLabel(s.key, s.systemDefault)}</span>
                    </Td>
                    <Td className={s.source === 'SELLER_OVERRIDE' ? undefined : 'cd-same'}>
                      <StatusChip
                        kind={s.source === 'SELLER_OVERRIDE' ? 'confirmed' : 'draft'}
                        label={s.source === 'SELLER_OVERRIDE' ? 'override' : 'default'}
                        size="sm"
                      />
                    </Td>
                    <Td align="right">
                      <div className="ac-buttons">
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={<SlidersHorizontal size={14} />}
                          onClick={() => setEditing(s)}
                        >
                          {s.source === 'SELLER_OVERRIDE'
                            ? t('sellersSellerSettingsSection.change')
                            : t('sellersSellerSettingsSection.override')}
                        </Button>
                        {s.source === 'SELLER_OVERRIDE' && (
                          <Button
                            variant="ghost"
                            size="sm"
                            icon={<RotateCcw size={14} />}
                            disabled={clear.isPending}
                            onClick={() => clear.mutate({ key: s.key })}
                          >
                            {t('sellersSellerSettingsSection.reset')}
                          </Button>
                        )}
                      </div>
                    </Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
          </div>
        </>
      )}

      {clear.error !== null && (
        <div className="ac-pad">
          <AcAlert message={serverVerdict(clear.error)} />
        </div>
      )}

      <OverrideDialog sellerId={sellerId} setting={editing} onClose={() => setEditing(null)} />
    </AcSection>
  );
}

/** Rows in the guide's group order, and within a group in the guide's own order. */
function sortByGroup(items: readonly ResolvedSetting[]): readonly ResolvedSetting[] {
  return [...items].sort((a, b) => compareByGuide(a.key, b.key));
}

function OverrideDialog({
  sellerId,
  setting,
  onClose,
}: {
  sellerId: string;
  setting: ResolvedSetting | null;
  onClose: () => void;
}): ReactElement {
  const t = useT();

  const save = useSetOverride(sellerId);
  const [raw, setRaw] = useState('');
  const [note, setNote] = useState('');
  const [parseError, setParseError] = useState<string | null>(null);

  function close(): void {
    setRaw('');
    setNote('');
    setParseError(null);
    save.reset();
    onClose();
  }

  /** Turn the typed text into the shape the key's type expects. */
  function parsed(): unknown {
    if (setting === null) return null;
    switch (setting.valueType) {
      case 'INT':
        return Number.parseInt(raw, 10);
      case 'DECIMAL':
        return Number.parseFloat(raw);
      case 'BOOLEAN':
        return raw === 'true';
      case 'JSON':
        return JSON.parse(raw);
      default:
        return raw;
    }
  }

  const current = setting === null ? '' : settingValueLabel(setting.key, setting.value);
  const guide = setting === null ? null : settingGuide(setting.key);
  const currentCode =
    setting === null || setting.value === null || setting.value === undefined
      ? ''
      : String(setting.value);

  return (
    <Dialog
      open={setting !== null}
      onOpenChange={(next) => {
        if (!next) close();
      }}
      title={
        setting === null
          ? t('sellersSellerSettingsSection.overrideForThisClient')
          : t('sellersSellerSettingsSection.thisClient', {
              value: guide?.name ?? fallbackSettingName(setting.key),
            })
      }
      icon={<SlidersHorizontal size={18} />}
      locked={save.isPending}
      description={
        setting === null ? undefined : (
          <span>
            {richMessage(t('sellersSellerSettingsSection.currently'), {
              strong: <strong>{current}</strong>,
              value:
                setting.source === 'SELLER_OVERRIDE'
                  ? t('sellersSellerSettingsSection.setForThisClient')
                  : t('sellersSellerSettingsSection.theSystemDefault'),
              code: <code className="sk-ident">{setting.key}</code>,
            })}
          </span>
        )
      }
      footer={
        <DialogFooter>
          <Button variant="ghost" size="md" onClick={close}>
            {t('sellersSellerSettingsSection.cancel')}
          </Button>
          <AsyncButton
            size="md"
            state={save.isPending ? 'busy' : save.error !== null ? 'error' : 'idle'}
            labels={{
              idle: t('sellersSellerSettingsSection.setOverride'),
              busy: t('sellersSellerSettingsSection.saving'),
              error: t('sellersSellerSettingsSection.notSaved'),
            }}
            disabled={raw === '' || save.isPending}
            onClick={() => {
              if (setting === null) return;
              setParseError(null);
              let value: unknown;
              try {
                value = parsed();
              } catch {
                setParseError(t('sellersSellerSettingsSection.thatIsNotValidJson'));
                return;
              }
              if (typeof value === 'number' && Number.isNaN(value)) {
                setParseError(t('sellersSellerSettingsSection.thatIsNotANumber'));
                return;
              }
              save.mutate(
                {
                  key: setting.key,
                  valueType: setting.valueType,
                  value,
                  ...(note.trim() === '' ? {} : { note: note.trim() }),
                },
                { onSuccess: close },
              );
            }}
          />
        </DialogFooter>
      }
    >
      {setting !== null && (
        <div className="ac-form">
          {guide !== null && <SettingExplanation guide={guide} />}
          <SettingValueEditor
            settingKey={setting.key}
            valueType={setting.valueType}
            value={
              raw === '' && hasMultiChoice(setting.key, setting.valueType)
                ? JSON.stringify(multiValue(setting.value))
                : raw
            }
            onChange={setRaw}
            placeholder={t('sellersSellerSettingsSection.choose')}
            keepValues={[currentCode]}
            numberHint={t('sellersSellerSettingsSection.allowedRangeIsEnforcedWhen')}
          />

          <TextField
            label={t('sellersSellerSettingsSection.note')}
            id="ov-note"
            hint={t('sellersSellerSettingsSection.optionalWhyThisClientIs')}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />

          {parseError !== null && <AcAlert message={parseError} />}
          {save.error !== null && <AcAlert message={serverVerdict(save.error)} />}
        </div>
      )}
    </Dialog>
  );
}

/** The list a JSON pick-list setting holds now, or none. */
function multiValue(value: unknown): unknown[] {
  if (Array.isArray(value)) return value as unknown[];
  if (typeof value === 'string') return parseList(value) ?? [];
  return [];
}
