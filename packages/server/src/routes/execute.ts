import { Router } from 'express';
import { ExecutorService } from '../services/executor-service.js';
import type { FalFlowNode, FalFlowEdge, ExecutionProgress } from '@falflow/shared';

export const executeRouter = Router();

// Active SSE connections per execution
const sseConnections = new Map<string, Set<(data: ExecutionProgress) => void>>();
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

  // Start execution in background
  executorService.execute({ nodes, edges }, (progress) => {
    // Send to all SSE listeners
    const listeners = sseConnections.get(executionId);
    if (listeners) {
      for (const send of listeners) {
        send(progress);
      }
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

  req.on('close', () => {
    sseConnections.get(id)?.delete(send);
    if (sseConnections.get(id)?.size === 0) {
      sseConnections.delete(id);
    }
  });
});

executeRouter.post('/cancel', (_req, res) => {
  if (executorService) {
    executorService.cancel();
    res.json({ success: true });
  } else {
    res.json({ success: false, message: 'No active execution' });
  }
});
