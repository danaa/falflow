import { create } from 'zustand';
import { NodeStatus, type ExecutionProgress } from '@falflow/shared';
import { useWorkflowStore } from './workflow-store.js';

interface ExecutionState {
  isRunning: boolean;
  executionId: string | null;
  eventSource: EventSource | null;

  execute: () => Promise<void>;
  cancel: () => void;
}

export const useExecutionStore = create<ExecutionState>((set, get) => ({
  isRunning: false,
  executionId: null,
  eventSource: null,

  execute: async () => {
    const { nodes, edges, resetAllNodeStatus } = useWorkflowStore.getState();

    if (nodes.length === 0) return;

    resetAllNodeStatus();
    set({ isRunning: true });

    try {
      const res = await fetch('/api/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nodes, edges }),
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
}));
