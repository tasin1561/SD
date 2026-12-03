import type { ReactElement } from 'react';
import { SystemIssuesIndex } from './_components/system-issues-index';

/**
 * System issues — the half of the board only a code or configuration
 * change clears (2026-12-03). Operations and money moved to
 * /needs-a-person. Behind `issues.system.view`.
 */
export default function SystemIssuesPage(): ReactElement {
  return <SystemIssuesIndex audience="SYSTEM" />;
}
