import type { HandleDefinition, DataType } from './handles.js';

export enum NodeStatus {
  IDLE = 'IDLE',
  QUEUED = 'QUEUED',
  RUNNING = 'RUNNING',
  COMPLETED = 'COMPLETED',
  ERROR = 'ERROR',
  CACHED = 'CACHED',
  SKIPPED = 'SKIPPED',
}

export interface FalFlowNodeData {
  [key: string]: unknown; // Required by React Flow's Record<string, unknown> constraint
  label: string;
  nodeTypeId: string;
  inputs: Record<string, unknown>;
  outputs: Record<string, unknown>;
  inputDefs: HandleDefinition[];
  outputDefs: HandleDefinition[];
  status: NodeStatus;
  error?: string;
  progress?: number;
  executionTimeMs?: number;
}

export interface FalFlowNode {
  id: string;
  type: string;
  position: { x: number; y: number };
  data: FalFlowNodeData;
}

export interface FalFlowEdge {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string;
  targetHandle?: string;
  sourceHandleType?: DataType;
}

export interface Workflow {
  id: string;
  name: string;
  description?: string;
  version: number;
  createdAt: string;
  updatedAt: string;
  nodes: FalFlowNode[];
  edges: FalFlowEdge[];
  viewport: { x: number; y: number; zoom: number };
}
