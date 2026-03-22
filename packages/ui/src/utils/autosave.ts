import type { Node, Edge } from '@xyflow/react';
import { NodeStatus, type FalFlowNodeData } from '@falflow/shared';

const AUTOSAVE_KEY = 'falflow:autosave';

interface AutosaveData {
  nodes: Node<FalFlowNodeData>[];
  edges: Edge[];
  workflowName: string;
  savedAt: string;
}

export function saveToLocalStorage(nodes: Node<FalFlowNodeData>[], edges: Edge[], workflowName: string): void {
  // Strip runtime state before saving
  const cleanNodes = nodes.map(n => ({
    ...n,
    data: {
      ...n.data,
      status: NodeStatus.IDLE,
      outputs: {},
      error: undefined,
      progress: undefined,
      executionTimeMs: undefined,
    },
  }));

  const data: AutosaveData = {
    nodes: cleanNodes,
    edges,
    workflowName,
    savedAt: new Date().toISOString(),
  };

  try {
    localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(data));
  } catch {
    // QuotaExceededError — silently skip
  }
}

export function loadFromLocalStorage(): AutosaveData | null {
  try {
    const raw = localStorage.getItem(AUTOSAVE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as AutosaveData;
  } catch {
    return null;
  }
}

export function clearAutosave(): void {
  localStorage.removeItem(AUTOSAVE_KEY);
}
