#!/usr/bin/env node
/**
 * MCP server that exposes the fal.ai model catalog as searchable tools.
 * Claude queries this on demand instead of loading 500+ models into context.
 *
 * Communicates via stdio using the MCP (Model Context Protocol) JSON-RPC format.
 */

import { readFileSync } from 'fs';
import { homedir } from 'os';
import { join } from 'path';
import { createInterface } from 'readline';

const CACHE_FILE = join(homedir(), '.falflow', 'catalog-cache.json');

interface CachedModel {
  endpointId: string;
  name: string;
  description: string;
  category: string;
  tags: string[];
  parsedInputs: Array<{ id: string; label: string; dataType: string; required: boolean; description?: string; enumValues?: string[] }>;
  parsedOutputs: Array<{ id: string; label: string; dataType: string; required: boolean }>;
}

interface Catalog {
  models: CachedModel[];
  categoryCounts: Record<string, number>;
  fetchedAt: string;
}

let catalog: Catalog | null = null;

function loadCatalog(): Catalog {
  if (catalog) return catalog;
  try {
    const raw = readFileSync(CACHE_FILE, 'utf-8');
    catalog = JSON.parse(raw) as Catalog;
    return catalog;
  } catch {
    catalog = { models: [], categoryCounts: {}, fetchedAt: '' };
    return catalog;
  }
}

// Tool implementations
function searchModels(query: string, category?: string, limit: number = 10): string {
  const cat = loadCatalog();
  let results = cat.models;

  if (category) {
    results = results.filter(m => m.category.toLowerCase().includes(category.toLowerCase()));
  }

  if (query) {
    const q = query.toLowerCase();
    results = results.filter(m =>
      m.name.toLowerCase().includes(q) ||
      m.endpointId.toLowerCase().includes(q) ||
      m.description.toLowerCase().includes(q) ||
      m.tags.some(t => t.toLowerCase().includes(q))
    );
  }

  const limited = results.slice(0, limit);
  return JSON.stringify(limited.map(m => ({
    endpointId: m.endpointId,
    name: m.name,
    category: m.category,
    description: m.description.slice(0, 100),
    requiredInputs: m.parsedInputs.filter(i => i.required).map(i => `${i.id}:${i.dataType}`),
    outputs: m.parsedOutputs.map(o => `${o.id}:${o.dataType}`),
  })), null, 2);
}

function getModelDetails(endpointId: string): string {
  const cat = loadCatalog();
  const model = cat.models.find(m => m.endpointId === endpointId);
  if (!model) return JSON.stringify({ error: `Model not found: ${endpointId}` });
  return JSON.stringify({
    endpointId: model.endpointId,
    name: model.name,
    category: model.category,
    description: model.description,
    inputs: model.parsedInputs,
    outputs: model.parsedOutputs,
  }, null, 2);
}

function listCategories(): string {
  const cat = loadCatalog();
  return JSON.stringify(cat.categoryCounts, null, 2);
}

// MCP JSON-RPC over stdio
const TOOLS = [
  {
    name: 'search_fal_models',
    description: 'Search the fal.ai model catalog by query, category, or both. Returns matching models with their endpoint IDs, required inputs, and outputs.',
    inputSchema: {
      type: 'object' as const,
      properties: {
        query: { type: 'string', description: 'Search query (matches name, endpoint ID, description, tags)' },
        category: { type: 'string', description: 'Filter by category (e.g. "Image Generation", "Video", "Audio", "Speech", "LLM")' },
        limit: { type: 'number', description: 'Max results to return (default 10)' },
      },
    },
  },
  {
    name: 'get_model_details',
    description: 'Get full details for a specific fal.ai model including all inputs with types, constraints, and defaults.',
    inputSchema: {
      type: 'object' as const,
      properties: {
        endpoint_id: { type: 'string', description: 'The fal.ai endpoint ID (e.g. "fal-ai/flux/dev")' },
      },
      required: ['endpoint_id'],
    },
  },
  {
    name: 'list_model_categories',
    description: 'List all available model categories with the count of models in each.',
    inputSchema: {
      type: 'object' as const,
      properties: {},
    },
  },
];

function handleRequest(request: any): any {
  const { method, id, params } = request;

  switch (method) {
    case 'initialize':
      return {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: '2024-11-05',
          capabilities: { tools: {} },
          serverInfo: { name: 'falflow-catalog', version: '1.0.0' },
        },
      };

    case 'notifications/initialized':
      return null; // No response for notifications

    case 'tools/list':
      return {
        jsonrpc: '2.0',
        id,
        result: { tools: TOOLS },
      };

    case 'tools/call': {
      const toolName = params?.name;
      const args = params?.arguments ?? {};
      let resultText = '';

      switch (toolName) {
        case 'search_fal_models':
          resultText = searchModels(args.query ?? '', args.category, args.limit);
          break;
        case 'get_model_details':
          resultText = getModelDetails(args.endpoint_id);
          break;
        case 'list_model_categories':
          resultText = listCategories();
          break;
        default:
          resultText = JSON.stringify({ error: `Unknown tool: ${toolName}` });
      }

      return {
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: resultText }],
        },
      };
    }

    default:
      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32601, message: `Method not found: ${method}` },
      };
  }
}

// Read JSON-RPC messages from stdin
const rl = createInterface({ input: process.stdin });

rl.on('line', (line) => {
  try {
    const request = JSON.parse(line);
    const response = handleRequest(request);
    if (response) {
      process.stdout.write(JSON.stringify(response) + '\n');
    }
  } catch (err) {
    // Ignore parse errors
  }
});
