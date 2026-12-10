import type { ReactElement, ReactNode } from 'react';
import { Reveal } from '@/lib/reveal';

export type Hue = 'blue' | 'green' | 'saffron' | 'teal' | 'violet' | 'magenta' | 'red';

/**
 * The heading block every Phase 4+ section opens with: a balanced h2 and
 * one paragraph, in the section's hue. Sentence case; no section numbers —
 * these are not a sequence.
 *
 * NO EYEBROW (2026-12-10, Impeccable pass). The chip above each heading
 * ("What we do", "Pricing", "FAQ"…) repeated what the heading already
 * says and is the most recognisable generated-landing-page tell; the
 * design standard the site now follows deletes the label outright. The
 * `eyebrow` and `icon` props stay accepted so callers need not change; they
 * are no longer rendered.
 */
export function SectionHeading(props: {
  id: string;
  eyebrow?: string;
  icon?: ReactNode;
  title: string;
  sub?: string;
  hue?: Hue;
  center?: boolean;
}): ReactElement {
  const { id, title, sub, hue = 'blue', center } = props;
  return (
    <Reveal className={`sec-head ${center ? 'sec-head--center' : ''}`} data-hue={hue}>
      <h2 id={id} className="sec-head__h2">
        {title}
      </h2>
      {sub ? <p className="sec-head__sub">{sub}</p> : null}
    </Reveal>
  );
}
