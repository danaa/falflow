import { readFile, writeFile, mkdir } from 'fs/promises';
import { existsSync } from 'fs';
import { homedir } from 'os';
import { join } from 'path';
import {
  parseInputSchema,
  parseOutputSchema,
  inferCategory,
  DataType,
  type FalModelDefinition,
  type ModelCatalog,
} from '@falflow/shared';

const CACHE_DIR = join(homedir(), '.falflow');
const CACHE_FILE = join(CACHE_DIR, 'catalog-cache.json');
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const FAL_V1_MODELS_URL = 'https://api.fal.ai/v1/models';

interface FalV1Model {
  endpoint_id: string;
  metadata: {
    display_name?: string;
    category?: string;
    description?: string;
    status?: string;
    tags?: string[];
    thumbnail_url?: string;
    model_url?: string;
    kind?: string;
    group?: { key?: string; label?: string };
  };
  openapi?: {
    components?: {
      schemas?: Record<string, OpenAPISchema>;
    };
    paths?: Record<string, Record<string, {
      requestBody?: {
        content?: { 'application/json'?: { schema?: OpenAPIRef | OpenAPISchema } };
      };
      responses?: Record<string, {
        content?: { 'application/json'?: { schema?: OpenAPIRef | OpenAPISchema } };
      }>;
    }>>;
  };
}

interface OpenAPIRef {
  $ref: string;
}

interface OpenAPISchema {
  type?: string;
  title?: string;
  properties?: Record<string, unknown>;
  required?: string[];
  [key: string]: unknown;
}

export class CatalogService {
  private static instance: CatalogService;
  private catalog: ModelCatalog | null = null;

  static getInstance(): CatalogService {
    if (!CatalogService.instance) {
      CatalogService.instance = new CatalogService();
    }
    return CatalogService.instance;
  }

  getCatalog(): ModelCatalog | null {
    return this.catalog;
  }

  async initialize(): Promise<void> {
    const cached = await this.loadCache();
    if (cached) {
      this.catalog = cached;
      console.log(`[Catalog] Loaded ${cached.models.length} models from cache`);
      const age = Date.now() - new Date(cached.fetchedAt).getTime();
      if (age > CACHE_TTL_MS) {
        console.log('[Catalog] Cache stale, refreshing in background...');
        this.refresh().catch(err => console.error('[Catalog] Background refresh failed:', err));
      }
      return;
    }
    await this.refresh();
  }

  async refresh(): Promise<ModelCatalog> {
    console.log('[Catalog] Fetching models from fal.ai...');
    const models = await this.fetchAllModels();

    // Fetch pricing and merge
    await this.fetchAndMergePricing(models);

    const categoryCounts: Record<string, number> = {};

    for (const m of models) {
      categoryCounts[m.category] = (categoryCounts[m.category] ?? 0) + 1;
    }

    this.catalog = {
      fetchedAt: new Date().toISOString(),
      models,
      categoryCounts,
    };

    await this.saveCache(this.catalog);
    console.log(`[Catalog] Fetched and cached ${models.length} models`);
    return this.catalog;
  }

  private async fetchAllModels(): Promise<FalModelDefinition[]> {
    const falKey = process.env.FAL_KEY;
    if (!falKey) {
      console.warn('[Catalog] FAL_KEY not set — using empty catalog');
      return [];
    }

    const headers: Record<string, string> = {
      'Authorization': `Key ${falKey}`,
      'Accept': 'application/json',
    };

    const allModels: FalModelDefinition[] = [];
    let cursor: string | undefined;
    let page = 0;

    do {
      const url = new URL(FAL_V1_MODELS_URL);
      url.searchParams.set('expand', 'openapi-3.0');
      url.searchParams.set('limit', '10');
      if (cursor) url.searchParams.set('cursor', cursor);

      console.log(`[Catalog] Fetching page ${page + 1}...`);
      const res = await fetch(url.toString(), { headers });

      if (!res.ok) {
        console.error(`[Catalog] API returned ${res.status}: ${res.statusText}`);
        break;
      }

      const data = await res.json() as {
        models?: FalV1Model[];
        next_cursor?: string;
        has_more?: boolean;
      };

      const items = data.models ?? [];
      if (items.length === 0) break;

      for (const raw of items) {
        const parsed = this.parseModel(raw);
        if (parsed) allModels.push(parsed);
      }

      cursor = data.has_more ? data.next_cursor : undefined;
      page++;
    } while (cursor && page < 50);

    return allModels;
  }

  private parseModel(raw: FalV1Model): FalModelDefinition | null {
    const endpointId = raw.endpoint_id;
    if (!endpointId) return null;

    // Skip non-inference endpoints
    if (raw.metadata.kind && raw.metadata.kind !== 'inference') return null;
    if (raw.metadata.status === 'deprecated') return null;

    const name = raw.metadata.display_name ?? endpointId;
    const tags = raw.metadata.tags ?? [];
    const category = inferCategory(endpointId, [...tags, raw.metadata.category ?? '']);

    // Extract input/output schemas from OpenAPI
    let inputSchema: OpenAPISchema | undefined;
    let outputSchema: OpenAPISchema | undefined;

    if (raw.openapi?.paths) {
      const schemas = raw.openapi.components?.schemas ?? {};

      for (const [path, methods] of Object.entries(raw.openapi.paths)) {
        // Input schema: from the POST endpoint (not /requests/)
        if (!path.includes('/requests/') && methods.post) {
          const inputRef = methods.post.requestBody?.content?.['application/json']?.schema;
          if (inputRef) {
            inputSchema = this.resolveRef(inputRef, schemas);
          }
        }

        // Output schema: from GET /requests/{request_id} (the result endpoint)
        if (path.includes('/requests/{request_id}') && !path.includes('/status') && !path.includes('/cancel')) {
          const get = methods.get;
          if (get) {
            const outputRef = get.responses?.['200']?.content?.['application/json']?.schema;
            if (outputRef) {
              outputSchema = this.resolveRef(outputRef as OpenAPIRef | OpenAPISchema, schemas);
            }
          }
        }
      }

      // Fallback: find schema with "Output" in name
      if (!outputSchema && schemas) {
        const outputSchemaName = Object.keys(schemas).find(n => n.includes('Output'));
        if (outputSchemaName) {
          outputSchema = schemas[outputSchemaName];
        }
      }
    }

    // Also resolve any $ref within properties
    if (inputSchema?.properties) {
      inputSchema = this.resolveNestedRefs(inputSchema, raw.openapi?.components?.schemas ?? {});
    }
    if (outputSchema?.properties) {
      outputSchema = this.resolveNestedRefs(outputSchema, raw.openapi?.components?.schemas ?? {});
    }

    const parsedInputs = parseInputSchema(inputSchema as Parameters<typeof parseInputSchema>[0]);
    const parsedOutputs = parseOutputSchema(outputSchema as Parameters<typeof parseOutputSchema>[0]);

    // Add _data output handle to every model for raw JSON access
    parsedOutputs.push({
      id: '_data',
      label: 'Raw Data',
      dataType: DataType.JSON,
      required: false,
    });

    return {
      endpointId,
      name,
      description: raw.metadata.description ?? '',
      category,
      tags,
      thumbnailUrl: raw.metadata.thumbnail_url,
      parsedInputs,
      parsedOutputs,
    };
  }

  private resolveRef(
    schemaOrRef: OpenAPIRef | OpenAPISchema,
    allSchemas: Record<string, OpenAPISchema>
  ): OpenAPISchema | undefined {
    if ('$ref' in schemaOrRef && (schemaOrRef as OpenAPIRef).$ref) {
      // $ref format: "#/components/schemas/SomeName"
      const refName = (schemaOrRef as OpenAPIRef).$ref.split('/').pop();
      if (refName && allSchemas[refName]) {
        return allSchemas[refName];
      }
      return undefined;
    }
    return schemaOrRef as OpenAPISchema;
  }

  private resolveNestedRefs(
    schema: OpenAPISchema,
    allSchemas: Record<string, OpenAPISchema>
  ): OpenAPISchema {
    if (!schema.properties) return schema;

    const resolved = { ...schema, properties: { ...schema.properties } };

    for (const [key, prop] of Object.entries(resolved.properties)) {
      const p = prop as Record<string, unknown>;

      // Resolve direct $ref in property
      if (p.$ref) {
        const refName = (p.$ref as string).split('/').pop();
        if (refName && allSchemas[refName]) {
          resolved.properties[key] = { ...allSchemas[refName], description: (p.description as string) ?? (allSchemas[refName].title as string) };
        }
      }

      // Resolve $ref in array items
      if (p.type === 'array' && p.items && typeof p.items === 'object') {
        const items = p.items as Record<string, unknown>;
        if (items.$ref) {
          const refName = (items.$ref as string).split('/').pop();
          if (refName && allSchemas[refName]) {
            resolved.properties[key] = {
              ...p,
              items: allSchemas[refName],
            };
          }
        }
      }
    }

    return resolved;
  }

  private async fetchAndMergePricing(models: FalModelDefinition[]): Promise<void> {
    const falKey = process.env.FAL_KEY;
    if (!falKey || models.length === 0) return;

    try {
      // Batch endpoint IDs in groups of 50 to avoid URL length limits
      const batchSize = 50;
      for (let i = 0; i < models.length; i += batchSize) {
        const batch = models.slice(i, i + batchSize);
        const url = new URL('https://api.fal.ai/v1/models/pricing');
        for (const m of batch) {
          url.searchParams.append('endpoint_ids', m.endpointId);
        }

        const res = await fetch(url.toString(), {
          headers: { 'Authorization': `Key ${falKey}`, 'Accept': 'application/json' },
        });

        if (!res.ok) {
          console.warn(`[Catalog] Pricing API returned ${res.status}`);
          continue;
        }

        const data = await res.json() as Array<{
          endpoint_id: string;
          unit_price: number;
          unit: string;
          currency: string;
        }>;

        if (Array.isArray(data)) {
          const priceMap = new Map(data.map(p => [p.endpoint_id, p]));
          for (const model of batch) {
            const p = priceMap.get(model.endpointId);
            if (p) {
              model.pricing = {
                unitPrice: p.unit_price,
                unit: p.unit,
                currency: p.currency,
              };
            }
          }
        }
      }

      const withPricing = models.filter(m => m.pricing).length;
      console.log(`[Catalog] Pricing loaded for ${withPricing}/${models.length} models`);
    } catch (err) {
      console.error('[Catalog] Failed to fetch pricing:', err);
    }
  }

  private async loadCache(): Promise<ModelCatalog | null> {
    try {
      if (!existsSync(CACHE_FILE)) return null;
      const data = await readFile(CACHE_FILE, 'utf-8');
      return JSON.parse(data) as ModelCatalog;
    } catch {
      return null;
    }
  }

  private async saveCache(catalog: ModelCatalog): Promise<void> {
    try {
      if (!existsSync(CACHE_DIR)) {
        await mkdir(CACHE_DIR, { recursive: true });
      }
      await writeFile(CACHE_FILE, JSON.stringify(catalog));
    } catch (err) {
      console.error('[Catalog] Failed to save cache:', err);
    }
  }
}
