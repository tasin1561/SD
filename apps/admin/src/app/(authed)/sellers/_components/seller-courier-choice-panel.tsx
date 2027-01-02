'use client';

import type { ReactElement } from 'react';
import { Route } from 'lucide-react';
import { Switch } from '@skydrop/ui/app/switch';
import { AcAlert } from '../../settings/_components/ac-parts';
import { useT } from '@/i18n/client';
import { serverVerdict } from '@/lib/server-verdict';
import { useSetOverride, type ResolvedSetting } from './seller-settings-hooks';
import './seller-confirmation-panel.css';

export const COURIER_CHOICE_KEY = 'orders.client_courier_choice_enabled';

/**
 * May this client choose the courier for their orders? (owner, 2027-01-02)
 *
 * One switch, saved as it is pressed, through the same per-client override
 * endpoint as every other setting here. It shows the SERVER's value: while
 * a save is on its way the switch is busy, and a refusal leaves it where it
 * was with the server's words under it.
 */
export function CourierChoicePanel({
  sellerId,
  settings,
}: {
  readonly sellerId: string;
  readonly settings: readonly ResolvedSetting[];
}): ReactElement | null {
  const t = useT();
  const save = useSetOverride(sellerId);
  const row = settings.find((s) => s.key === COURIER_CHOICE_KEY);
  if (row === undefined) return null;
  const on = row.value === true;

  return (
    <div className="cc-panel" data-on={on ? '1' : '0'}>
      <div className="cc-panel__head">
        <span className="cc-panel__chip" aria-hidden>
          <Route size={18} />
        </span>
        <div className="cc-panel__titles">
          <h3 className="cc-panel__title">{t('courierChoice.title')}</h3>
          <p className="cc-panel__note">{t('courierChoice.rule')}</p>
        </div>
      </div>
      <Switch
        label={t('courierChoice.switch')}
        description={on ? t('courierChoice.onDesc') : t('courierChoice.offDesc')}
        onText={t('courierChoice.on')}
        offText={t('courierChoice.off')}
        checked={on}
        disabled={save.isPending}
        onCheckedChange={(next) =>
          save.mutate({ key: COURIER_CHOICE_KEY, valueType: 'BOOLEAN', value: next })
        }
      />
      {save.error !== null && <AcAlert message={serverVerdict(save.error)} />}
    </div>
  );
}
