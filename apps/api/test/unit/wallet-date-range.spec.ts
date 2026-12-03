import {
  applyLast90DaysPreset,
  DATE_RANGE_SHOWN,
} from '../../src/modules/courier-portal/pages/wallet-date-range';

/**
 * The night of 13 Sep 2026: the balance read (which settled the page
 * first) took "Last 90 Days", the ledger download (which did not) looked
 * for the picker while their loading overlay was still up, found nothing
 * in 5s, and exported the page default — seven days. The comparison
 * between the two then could not run. The helper now settles the page
 * itself, so no reader can skip it.
 */
function recordingPage(opts: { pickerAppearsAfterSettle: boolean; page?: 'old' | 'v2' }) {
  const calls: string[] = [];
  let settled = false;
  const kind = opts.page ?? 'old';
  // A locator that becomes visible once the page settles — if `present`.
  const loc = (name: string, present: boolean) => {
    const self = {
      present,
      name,
      or: (other: { present: boolean; name: string }) =>
        loc(self.present ? name : other.name, self.present || other.present),
      first: () => ({
        waitFor: async () => {
          calls.push(`wait:${name}`);
          if (!(settled && opts.pickerAppearsAfterSettle && self.present)) {
            throw new Error('not visible');
          }
        },
        click: async () => {
          calls.push(`click:${name}`);
        },
      }),
    };
    return self;
  };
  const page = {
    waitForLoadState: async () => {
      calls.push('networkidle');
    },
    locator: (sel: string) => ({
      waitFor: async () => {
        calls.push(`detached:${sel}`);
        settled = true;
      },
      // The /v2 opener: a <div role="combobox"> whose TEXT is the range.
      filter: (f: { hasText: RegExp }) =>
        loc(
          'picker',
          kind === 'v2' &&
            sel === '[role="combobox"]' &&
            f.hasText.test('26 Nov 2026 - 3 Dec 2026'),
        ),
    }),
    waitForTimeout: async () => undefined,
    getByText: (re: RegExp) =>
      re.test('Date Range')
        ? loc('picker', kind === 'old')
        : loc(re.test('Last 90 Days') ? 'preset' : '?', true),
    getByRole: (role: string, o: { name: RegExp }) => {
      if (role === 'combobox') {
        // As in Chromium: theirs has no aria-label, and ARIA does not name a
        // combobox from its contents, so a lookup BY NAME finds nothing.
        // (The first release of the fix did that, and stayed at 7 days.)
        return loc('picker', kind === 'v2' && o.name.test(''));
      }
      // The commit button: "Done" on the old page, "Apply" on /v2.
      return loc(o.name.test(kind === 'v2' ? 'Apply' : 'Done') ? 'commit' : 'wrong-button', true);
    },
  };
  return { page, calls };
}

describe('applyLast90DaysPreset settles the Finances page before looking for the picker', () => {
  it('waits for the network and the loading overlay first, then applies', async () => {
    const { page, calls } = recordingPage({ pickerAppearsAfterSettle: true });
    await expect(applyLast90DaysPreset(page as never)).resolves.toBe('APPLIED');
    expect(calls.slice(0, 3)).toEqual([
      'networkidle',
      'detached:.ap-loading__overlay',
      'wait:picker',
    ]);
    expect(calls).toContain('click:preset');
    expect(calls).toContain('click:commit');
  });

  it('says NO_PICKER only after the page has settled', async () => {
    const { page, calls } = recordingPage({ pickerAppearsAfterSettle: false });
    await expect(applyLast90DaysPreset(page as never)).resolves.toBe('NO_PICKER');
    expect(calls.indexOf('detached:.ap-loading__overlay')).toBeLessThan(
      calls.indexOf('wait:picker'),
    );
  });
});

/*
  3 Dec 2026: the Finances page moved to /v2 in late October. The picker
  now opens from a combobox named by the range it shows, and commits with
  "Apply". Looking only for "Date range" found nothing, so every export
  came back at the default seven days (3,568 rows where "Last 90 Days",
  applied by hand on their page, shows 34,385).
*/
describe('the /v2 Finances page', () => {
  it('opens the picker from the date combobox and commits with Apply', async () => {
    const { page, calls } = recordingPage({ pickerAppearsAfterSettle: true, page: 'v2' });
    await expect(applyLast90DaysPreset(page as never)).resolves.toBe('APPLIED');
    expect(calls).toContain('click:picker');
    expect(calls).toContain('click:preset');
    expect(calls).toContain('click:commit');
  });
});

describe('DATE_RANGE_SHOWN', () => {
  it.each(['26 Nov 2026 - 3 Dec 2026', '4 Sept 2026 - 3 Dec 2026', '5 Sep 2026 – 3 Dec 2026'])(
    'matches their range label %s',
    (label) => {
      expect(DATE_RANGE_SHOWN.test(label)).toBe(true);
    },
  );
  it('does not match other comboboxes on the page', () => {
    expect(DATE_RANGE_SHOWN.test('Transaction type')).toBe(false);
    expect(DATE_RANGE_SHOWN.test('Domestic 3cf165-MSEXPORTS-do')).toBe(false);
  });
});
