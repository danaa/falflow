import { v4 as uuid } from 'uuid';
import { topologicalSort } from '../execution/topological-sort.js';
import { runNode } from '../execution/node-runner.js';
import { NodeStatus, type FalFlowNode, type FalFlowEdge, type ExecutionProgress } from '@falflow/shared';

export type ProgressCallback = (progress: ExecutionProgress) => void;

interface ExecutionRequest {
  nodes: FalFlowNode[];
  edges: FalFlowEdge[];
}

export class ExecutorService {
  private activePlan: string | null = null;
  private cancelled = false;

  async execute(request: ExecutionRequest, onProgress: ProgressCallback): Promise<void> {
    const planId = uuid();
    this.activePlan = planId;
    this.cancelled = false;

    const { nodes } = request;
    // Sanitize edges: remove any with missing source/target or pointing to non-existent nodes
    const nodeMap = new Map(nodes.map(n => [n.id, n]));
    const edges = request.edges.filter(e => {
      if (!e.source || !e.target || !e.sourceHandle || !e.targetHandle) {
        console.warn(`[Execute] Removing edge ${e.id}: missing source/target`);
        return false;
      }
      if (!nodeMap.has(e.source) || !nodeMap.has(e.target)) {
        console.warn(`[Execute] Removing edge ${e.id}: orphan ref (${e.source} → ${e.target})`);
        return false;
      }
      return true;
    });
    const resultsMap = new Map<string, Record<string, unknown>>();

    // Topological sort
    let sortedIds: string[];
    try {
      sortedIds = topologicalSort(nodes, edges);
    } catch (err) {
      onProgress({
        planId,
        nodeId: '',
        status: NodeStatus.ERROR,
        message: String(err),
      });
      return;
    }

    // Execute in order
    for (const nodeId of sortedIds) {
      if (this.cancelled) {
        onProgress({ planId, nodeId, status: NodeStatus.SKIPPED, message: 'Cancelled' });
        continue;
      }

      const node = nodeMap.get(nodeId)!;

      // Resolve inputs: inline values + upstream connections
      const resolvedInputs = { ...node.data.inputs };
      for (const edge of edges) {
        if (edge.target === nodeId && edge.targetHandle && edge.sourceHandle) {
          const sourceOutputs = resultsMap.get(edge.source);
          if (sourceOutputs && edge.sourceHandle in sourceOutputs) {
            resolvedInputs[edge.targetHandle] = sourceOutputs[edge.sourceHandle];
          }
        }
      }

      // Notify: RUNNING
      onProgress({ planId, nodeId, status: NodeStatus.RUNNING, message: 'Starting...' });

      try {
        const result = await runNode({
          nodeTypeId: node.data.nodeTypeId,
          inputs: resolvedInputs,
          onProgress: (p) => {
            onProgress({ planId, nodeId, ...p });
          },
        });

        resultsMap.set(nodeId, result.outputs);

        // Notify: COMPLETED
        onProgress({
          planId,
          nodeId,
          status: NodeStatus.COMPLETED,
          outputs: result.outputs,
          message: `Done in ${(result.durationMs / 1000).toFixed(1)}s`,
        });
      } catch (err) {
        console.error(`[Execute] Node ${nodeId} (${node.data.nodeTypeId}) error:`, err instanceof Error ? err.message : String(err));
        onProgress({
          planId,
          nodeId,
          status: NodeStatus.ERROR,
          message: err instanceof Error ? err.message : String(err),
        });
        // Stop execution on error
        break;
      }
    }
  }

  cancel(): void {
    this.cancelled = true;
    this.activePlan = null;
  }
}
