import { Router } from 'express';
import { streamClaude, cancelClaude, isClaudeAvailable, getClaudeMode } from '../services/claude-service.js';

export const claudeRouter = Router();

// POST /api/claude — SSE stream of Claude's response
claudeRouter.post('/', (req, res) => {
  const { message, workflowContext, screenshot } = req.body;

  if (!message || typeof message !== 'string') {
    res.status(400).json({ error: 'message is required' });
    return;
  }

  // Set up SSE headers
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  let isDone = false;

  const emitter = streamClaude(message, workflowContext ?? '', screenshot);

  emitter.on('event', (event: { type: string; data: string }) => {
    if (isDone) return;
    try {
      res.write(`data: ${JSON.stringify(event)}\n\n`);
    } catch {
      // Response already closed
    }
    if (event.type === 'done' || event.type === 'error') {
      isDone = true;
      res.end();
    }
  });

  // Only cancel on genuine client disconnection (socket destroyed)
  res.on('close', () => {
    if (!isDone) {
      emitter.removeAllListeners();
      cancelClaude();
    }
  });
});

// GET /api/claude/status — check availability and mode
claudeRouter.get('/status', (_req, res) => {
  res.json({
    available: isClaudeAvailable(),
    mode: getClaudeMode(),
  });
});
