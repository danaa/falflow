import { Router } from 'express';
import { CatalogService } from '../services/catalog-service.js';

export const catalogRouter = Router();

catalogRouter.get('/', (_req, res) => {
  const catalog = CatalogService.getInstance().getCatalog();
  if (!catalog) {
    res.status(503).json({ error: 'Catalog not yet loaded' });
    return;
  }
  res.json(catalog);
});

catalogRouter.post('/refresh', async (_req, res) => {
  try {
    const catalog = await CatalogService.getInstance().refresh();
    res.json({ success: true, modelCount: catalog.models.length });
  } catch (err) {
    res.status(500).json({ error: 'Failed to refresh catalog', details: String(err) });
  }
});
