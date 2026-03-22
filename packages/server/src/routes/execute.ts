import { Router } from 'express';
import { ExecutorService } from '../services/executor-service.js';
import type { FalFlowNode, FalFlowEdge, ExecutionProgress } from '@falflow/shared';

export const executeRouter = Router();

// Active SSE connections per execution
const sseConnections = new Map<string, Set<(data: ExecutionProgress) => void>>();
// Buffer events until SSE listener connects (fixes race condition for fast utility nodes)
const eventBuffers = new Map<string, ExecutionProgress[]>();
let executorService: ExecutorService | null = null;

executeRouter.post('/', async (req, res) => {
  const { nodes, edges } = req.body as { nodes: FalFlowNode[]; edges: FalFlowEdge[] };

  if (!nodes || !edges) {
    res.status(400).json({ error: 'Missing nodes or edges' });
    return;
  }

  // Create executor
  executorService = new ExecutorService();
  const executionId = Date.now().toString();

  // Initialize event buffer before starting execution
  eventBuffers.set(executionId, []);

  // Start execution in background
  executorService.execute({ nodes, edges }, (progress) => {
    // Send to all SSE listeners
    const listeners = sseConnections.get(executionId);
    if (listeners && listeners.size > 0) {
      for (const send of listeners) {
        send(progress);
      }
    } else {
      // No listeners yet — buffer the event
      const buffer = eventBuffers.get(executionId);
      if (buffer) buffer.push(progress);
    }
  }).catch(err => {
    console.error('[Execute] Error:', err);
  });

  res.json({ executionId });
});

executeRouter.get('/:id/progress', (req, res) => {
  const { id } = req.params;

  // Set up SSE
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const send = (data: ExecutionProgress) => {
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  };

  if (!sseConnections.has(id)) {
    sseConnections.set(id, new Set());
  }
  sseConnections.get(id)!.add(send);

  // Replay any buffered events (from before SSE connected)
  const buffer = eventBuffers.get(id);
  if (buffer && buffer.length > 0) {
    for (const event of buffer) {
      send(event);
    }
    eventBuffers.delete(id);
  }

  req.on('close', () => {
    sseConnections.get(id)?.delete(send);
    if (sseConnections.get(id)?.size === 0) {
      sseConnections.delete(id);
    }
    eventBuffers.delete(id);
  });
});

executeRouter.post('/node', async (req, res) => {
  const { nodeTypeId, inputs } = req.body as { nodeTypeId: string; inputs: Record<string, unknown> };

  if (!nodeTypeId) {
    res.status(400).json({ error: 'Missing nodeTypeId' });
    return;
  }

  try {
    const { runNode } = await import('../execution/node-runner.js');
    const result = await runNode({ nodeTypeId, inputs: inputs ?? {} });
    res.json({ outputs: result.outputs, durationMs: result.durationMs });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('[Execute/node] Error:', message);
    res.status(500).json({ error: message });
  }
});

executeRouter.post('/cancel', (_req, res) => {
  if (executorService) {
    executorService.cancel();
    res.json({ success: true });
  } else {
    res.json({ success: false, message: 'No active execution' });
  }
});
