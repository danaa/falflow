import { create } from 'zustand';
import { NodeStatus, type ExecutionProgress } from '@falflow/shared';
import { useWorkflowStore } from './workflow-store.js';

interface ExecutionState {
  isRunning: boolean;
  executionId: string | null;
  eventSource: EventSource | null;
  rerunningNodeIds: Set<string>;

  execute: () => Promise<void>;
  cancel: () => void;
  rerunNode: (nodeId: string) => Promise<void>;
}

export const useExecutionStore = create<ExecutionState>((set, get) => ({
  isRunning: false,
  executionId: null,
  eventSource: null,
  rerunningNodeIds: new Set<string>(),

  execute: async () => {
    const { nodes, edges, resetAllNodeStatus } = useWorkflowStore.getState();

    if (nodes.length === 0) return;

    resetAllNodeStatus();
    set({ isRunning: true });

    try {
      // Strip previous outputs from nodes to reduce payload size
      // (outputs are regenerated during execution)
      const cleanNodes = nodes.map(n => ({
        ...n,
        data: { ...n.data, outputs: undefined },
      }));
      const res = await fetch('/api/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nodes: cleanNodes, edges }),
      });

      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const { executionId } = await res.json();
      set({ executionId });

      // Open SSE connection for progress
      const es = new EventSource(`/api/execute/${executionId}/progress`);
      set({ eventSource: es });

      es.onmessage = (event) => {
        const progress: ExecutionProgress = JSON.parse(event.data);
        const { updateNodeStatus } = useWorkflowStore.getState();

        updateNodeStatus(
          progress.nodeId,
          progress.status,
          progress.outputs,
          progress.message && progress.status === NodeStatus.ERROR ? progress.message : undefined
        );

        // Check if execution is done
        if (
          progress.status === NodeStatus.COMPLETED ||
          progress.status === NodeStatus.ERROR
        ) {
          const { nodes: currentNodes } = useWorkflowStore.getState();
          const allDone = currentNodes.every(
            n => n.data.status === NodeStatus.COMPLETED ||
                 n.data.status === NodeStatus.ERROR ||
                 n.data.status === NodeStatus.SKIPPED ||
                 n.data.status === NodeStatus.CACHED
          );
          if (allDone) {
            es.close();
            set({ isRunning: false, eventSource: null });
          }
        }
      };

      es.onerror = () => {
        es.close();
        set({ isRunning: false, eventSource: null });
      };
    } catch (err) {
      console.error('Execution failed:', err);
      set({ isRunning: false });
    }
  },

  cancel: async () => {
    const { eventSource } = get();
    if (eventSource) {
      eventSource.close();
    }
    try {
      await fetch('/api/execute/cancel', { method: 'POST' });
    } catch { /* ignore */ }
    set({ isRunning: false, eventSource: null });
  },

  rerunNode: async (nodeId: string) => {
    const { nodes, edges, updateNodeStatus } = useWorkflowStore.getState();
    const node = nodes.find(n => n.id === nodeId);
    if (!node) return;

    const nodeData = node.data as { nodeTypeId: string; inputs: Record<string, unknown>; outputs?: Record<string, unknown> };

    // Resolve inputs from upstream node outputs
    const resolvedInputs: Record<string, unknown> = { ...nodeData.inputs };
    for (const edge of edges) {
      if (edge.target === nodeId && edge.sourceHandle && edge.targetHandle) {
        const sourceNode = nodes.find(n => n.id === edge.source);
        if (sourceNode) {
          const sourceData = sourceNode.data as { outputs?: Record<string, unknown> };
          if (sourceData.outputs && edge.sourceHandle in sourceData.outputs) {
            resolvedInputs[edge.targetHandle] = sourceData.outputs[edge.sourceHandle];
          }
        }
      }
    }

    // Mark node as running
    updateNodeStatus(nodeId, NodeStatus.RUNNING);
    const rerunning = new Set(get().rerunningNodeIds);
    rerunning.add(nodeId);
    set({ rerunningNodeIds: rerunning });

    try {
      const res = await fetch('/api/execute/node', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nodeTypeId: nodeData.nodeTypeId, inputs: resolvedInputs }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || `HTTP ${res.status}`);
      }

      const { outputs } = await res.json();
      updateNodeStatus(nodeId, NodeStatus.COMPLETED, outputs);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      updateNodeStatus(nodeId, NodeStatus.ERROR, undefined, message);
    } finally {
      const updated = new Set(get().rerunningNodeIds);
      updated.delete(nodeId);
      set({ rerunningNodeIds: updated });
    }
  },
}));
