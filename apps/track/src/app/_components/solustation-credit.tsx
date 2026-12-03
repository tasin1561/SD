import type { ReactElement } from 'react';

/**
 * "Built by solustation" credit under the lookup card — the same mark as the
 * marketing footer's (apps/marketing/src/components/chrome/solustation-credit.tsx),
 * restyled with this app's tokens in track.css (`.tr-credit`). Self-contained
 * markup: no script, no image request, no inline style, so the nonce CSP is
 * untouched. The SVG parts are coloured from CSS, never by hex attributes.
 */
export function SolustationCredit(): ReactElement {
  return (
    <p className="tr-credit">
      <a
        href="https://solustation.site/?utm_source=track.skydrop.global&utm_medium=footer_credit&utm_campaign=built_by"
        target="_blank"
        rel="noopener"
        aria-label="Built by Solustation — visit solustation.site"
        className="tr-credit__link"
      >
        <svg width="22" height="28" viewBox="12 6 40 52" aria-hidden="true">
          <path d="M42 22A10 10 0 1 0 32 32a10 10 0 1 1-10 10" />
          <circle cx="42" cy="22" r="4.6" />
          <circle cx="22" cy="42" r="4.6" />
          <circle cx="32" cy="32" r="6.2" />
        </svg>
        Built by <b>solustation</b>
      </a>
    </p>
  );
}
