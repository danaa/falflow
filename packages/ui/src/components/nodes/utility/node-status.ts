import { NodeStatus } from '@falflow/shared';

/** Maps node execution status → Tailwind border class */
export const STATUS_BORDER: Record<string, string> = {
  [NodeStatus.IDLE]: '',
  [NodeStatus.QUEUED]: 'border-amber-500',
  [NodeStatus.RUNNING]: 'border-blue-500 animate-pulse',
  [NodeStatus.COMPLETED]: 'border-emerald-500',
  [NodeStatus.ERROR]: 'border-red-500',
  [NodeStatus.CACHED]: 'border-purple-500',
};

/** Maps node execution status → badge label (null = no badge) */
export const STATUS_BADGE: Record<string, { label: string; cls: string } | null> = {
  [NodeStatus.IDLE]: null,
  [NodeStatus.QUEUED]: { label: 'QUEUED', cls: 'text-amber-400 bg-amber-900/30' },
  [NodeStatus.RUNNING]: { label: 'RUNNING', cls: 'text-blue-400 bg-blue-900/30 animate-pulse' },
  [NodeStatus.COMPLETED]: { label: 'DONE', cls: 'text-emerald-400 bg-emerald-900/30' },
  [NodeStatus.ERROR]: { label: 'ERROR', cls: 'text-red-400 bg-red-900/30' },
  [NodeStatus.CACHED]: { label: 'CACHED', cls: 'text-purple-400 bg-purple-900/30' },
};

/**
 * Returns the border class for a node, using status when non-idle,
 * or falling back to the node's default accent color.
 */
export function getStatusBorder(status: string, defaultBorder: string): string {
  const override = STATUS_BORDER[status];
  return override || defaultBorder;
}
