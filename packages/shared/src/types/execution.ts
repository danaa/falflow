import type { NodeStatus } from './workflow.js';

export interface ExecutionPlan {
  id: string;
  workflowId: string;
  orderedNodeIds: string[];
  startedAt?: string;
  completedAt?: string;
  status: 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
}

export interface NodeExecutionResult {
  nodeId: string;
  status: NodeStatus;
  outputs: Record<string, unknown>;
  error?: string;
  startedAt: string;
  completedAt: string;
  durationMs: number;
  fromCache: boolean;
}

export interface ExecutionProgress {
  planId: string;
  nodeId: string;
  status: NodeStatus;
  progress?: number;
  queuePosition?: number;
  message?: string;
  outputs?: Record<string, unknown>;
}
