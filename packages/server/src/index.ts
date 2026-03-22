import express from 'express';
import cors from 'cors';
import { config } from 'dotenv';
import { resolve, dirname, join } from 'path';
import { fileURLToPath } from 'url';

import { catalogRouter } from './routes/catalog.js';
import { executeRouter } from './routes/execute.js';
import { claudeRouter } from './routes/claude.js';
import { workflowsRouter } from './routes/workflows.js';
import { CatalogService } from './services/catalog-service.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
config({ path: resolve(__dirname, '../../../.env') });

const app = express();
const PORT = process.env.PORT ?? 3001;

app.use(cors());
app.use(express.json({ limit: '200mb' }));

// Routes
app.use('/api/catalog', catalogRouter);
app.use('/api/execute', executeRouter);
app.use('/api/claude', claudeRouter);
app.use('/api/workflows', workflowsRouter);

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Initialize catalog on startup
const catalogService = CatalogService.getInstance();
catalogService.initialize().then(() => {
  const count = catalogService.getCatalog()?.models.length ?? 0;
  console.log(`[FalFlow] Catalog loaded: ${count} models`);
});

app.listen(PORT, () => {
  console.log(`[FalFlow] Server running on http://localhost:${PORT}`);
});
