import { Router } from 'express';
import { readFile, writeFile, readdir, unlink, mkdir } from 'fs/promises';
import { join } from 'path';
import { homedir } from 'os';

const WORKFLOWS_DIR = join(homedir(), '.falflow', 'workflows');

// Ensure directory exists
async function ensureDir() {
  await mkdir(WORKFLOWS_DIR, { recursive: true });
}

export const workflowsRouter = Router();

// GET /api/workflows — list all saved workflows
workflowsRouter.get('/', async (_req, res) => {
  try {
    await ensureDir();
    const files = await readdir(WORKFLOWS_DIR);
    const workflows = [];

    for (const file of files) {
      if (!file.endsWith('.json')) continue;
      try {
        const raw = await readFile(join(WORKFLOWS_DIR, file), 'utf-8');
        const wf = JSON.parse(raw);
        // Return summary only (no full nodes/edges)
        workflows.push({
          id: wf.id,
          name: wf.name,
          description: wf.description ?? '',
          nodeCount: wf.nodes?.length ?? 0,
          edgeCount: wf.edges?.length ?? 0,
          updatedAt: wf.updatedAt,
          createdAt: wf.createdAt,
        });
      } catch {
        // Skip corrupted files
      }
    }

    // Sort by most recently updated
    workflows.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
    res.json(workflows);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/workflows/:id — load a specific workflow
workflowsRouter.get('/:id', async (req, res) => {
  try {
    await ensureDir();
    const filePath = join(WORKFLOWS_DIR, `${req.params.id}.json`);
    const raw = await readFile(filePath, 'utf-8');
    res.json(JSON.parse(raw));
  } catch (err: any) {
    if (err.code === 'ENOENT') {
      res.status(404).json({ error: 'Workflow not found' });
    } else {
      res.status(500).json({ error: err.message });
    }
  }
});

// POST /api/workflows — save a workflow
workflowsRouter.post('/', async (req, res) => {
  try {
    await ensureDir();
    const workflow = req.body;

    if (!workflow.id || !workflow.name) {
      res.status(400).json({ error: 'Workflow must have id and name' });
      return;
    }

    workflow.updatedAt = new Date().toISOString();
    if (!workflow.createdAt) {
      workflow.createdAt = workflow.updatedAt;
    }

    const filePath = join(WORKFLOWS_DIR, `${workflow.id}.json`);
    await writeFile(filePath, JSON.stringify(workflow, null, 2));
    res.json({ ok: true, id: workflow.id });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /api/workflows/:id — delete a workflow
workflowsRouter.delete('/:id', async (req, res) => {
  try {
    const filePath = join(WORKFLOWS_DIR, `${req.params.id}.json`);
    await unlink(filePath);
    res.json({ ok: true });
  } catch (err: any) {
    if (err.code === 'ENOENT') {
      res.status(404).json({ error: 'Workflow not found' });
    } else {
      res.status(500).json({ error: err.message });
    }
  }
});
