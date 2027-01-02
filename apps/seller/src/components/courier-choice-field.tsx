'use client';

import type { ReactElement } from 'react';
import { Select } from '@skydrop/ui/app/select';
import { useT } from '@/i18n/client';
import { COURIER_CELL, useCourierChoice, type RequestedCourier } from '@/lib/courier-choice';

/**
 * "Send with": the courier for one order. Renders NOTHING for a client who
 * may not choose. A choice that is no longer offered (the courier stopped
 * taking parcels) stays listed while it is the order's own, so the form
 * never shows a courier the order does not have.
 */
export function CourierChoiceField({
  value,
  onChange,
}: {
  readonly value: RequestedCourier;
  readonly onChange: (next: RequestedCourier) => void;
}): ReactElement | null {
  const t = useT();
  const { enabled, options } = useCourierChoice();
  if (!enabled) return null;
  const listed = options.includes(value) ? options : [...options, value];
  return (
    <Select
      label={t('courierChoice.label')}
      hint={
        value === 'DEFAULT'
          ? t('courierChoice.hintDefault')
          : value === 'OTHER'
            ? t('courierChoice.hintOther')
            : t('courierChoice.hintNamed', { courier: COURIER_CELL[value] })
      }
      value={value}
      onChange={(e) => onChange(e.target.value as RequestedCourier)}
    >
      {listed.map((c) => (
        <option key={c} value={c}>
          {c === 'DEFAULT'
            ? t('courierChoice.optDefault')
            : c === 'OTHER'
              ? t('courierChoice.optOther')
              : COURIER_CELL[c]}
        </option>
      ))}
    </Select>
  );
}
