import type { ReactElement } from 'react';
import { SystemIssuesIndex } from '../system-issues/_components/system-issues-index';

/**
 * Needs a person — the operations half of the issue board (2026-12-03):
 * returns to receive, handover holds, escalations, pickups and money that
 * does not reconcile. Behind `issues.operations.view`.
 */
export default function NeedsAPersonPage(): ReactElement {
  return <SystemIssuesIndex audience="OPERATIONS" />;
}
