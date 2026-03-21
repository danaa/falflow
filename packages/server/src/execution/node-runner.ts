import { fal } from '@fal-ai/client';
import type { NodeStatus } from '@falflow/shared';

export interface RunNodeInput {
  nodeTypeId: string;
  inputs: Record<string, unknown>;
  onProgress?: (progress: { status: NodeStatus; progress?: number; queuePosition?: number; message?: string }) => void;
}

export interface RunNodeOutput {
  outputs: Record<string, unknown>;
  durationMs: number;
}

// ---- Utility node executors ----

const UTILITY_EXECUTORS: Record<string, (inputs: Record<string, unknown>) => Record<string, unknown>> = {
  'util:text-input': (inputs) => ({ text: inputs.text ?? '' }),
  'util:number': (inputs) => ({ value: Number(inputs.value ?? 0) }),
  'util:boolean': (inputs) => ({ value: Boolean(inputs.value ?? false) }),
  'util:combine-text': (inputs) => {
    const template = String(inputs.template ?? '{a} {b}');
    return {
      result: template
        .replace('{a}', String(inputs.a ?? ''))
        .replace('{b}', String(inputs.b ?? '')),
    };
  },
  'util:switch': (inputs) => ({ result: inputs.condition ? inputs.a : inputs.b }),
  'util:json-extract': (inputs) => {
    const path = String(inputs.path ?? '').split('.');
    let value: unknown = inputs.input;
    for (const key of path) {
      if (value && typeof value === 'object') {
        value = (value as Record<string, unknown>)[key];
      } else {
        value = undefined;
        break;
      }
    }
    return { value };
  },
  'util:image-preview': (inputs) => ({ _display: inputs.image }),
  'util:video-preview': (inputs) => ({ _display: inputs.video }),
  'util:audio-preview': (inputs) => ({ _display: inputs.audio }),
  'util:code': (inputs) => {
    const code = String(inputs.code ?? 'return { result: null }');
    const safeInputs = { a: inputs.a, b: inputs.b, c: inputs.c };
    try {
      const fn = new Function('inputs', code);
      const result = fn(safeInputs);
      if (result && typeof result === 'object') return result;
      return { result };
    } catch (err) {
      throw new Error(`Code error: ${err instanceof Error ? err.message : String(err)}`);
    }
  },
  'util:file-upload': (inputs) => ({ url: inputs.url }),
  'util:note': () => ({}),
};

// ---- Main runner ----

export async function runNode({ nodeTypeId, inputs, onProgress }: RunNodeInput): Promise<RunNodeOutput> {
  const start = Date.now();

  // Utility nodes
  if (nodeTypeId.startsWith('util:')) {
    const executor = UTILITY_EXECUTORS[nodeTypeId];
    if (!executor) {
      throw new Error(`Unknown utility node: ${nodeTypeId}`);
    }
    const outputs = executor(inputs);
    return { outputs, durationMs: Date.now() - start };
  }

  // Fal.ai model nodes
  if (nodeTypeId.startsWith('fal:')) {
    const endpointId = nodeTypeId.slice(4); // remove "fal:" prefix

    // Configure fal client
    fal.config({ credentials: process.env.FAL_KEY });

    // Clean inputs: only send meaningful values
    const cleanInputs: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(inputs)) {
      // Skip empty/undefined values
      if (value === undefined || value === null || value === '') continue;
      // Skip internal fields
      if (key.startsWith('_')) continue;
      // Convert string numbers to actual numbers where needed
      if (typeof value === 'string' && !isNaN(Number(value)) && value.trim() !== '') {
        const num = Number(value);
        // Only convert if it looks intentionally numeric (not a prompt or text)
        if (key !== 'prompt' && key !== 'text' && key !== 'description') {
          cleanInputs[key] = num;
          continue;
        }
      }
      cleanInputs[key] = value;
    }

    console.log(`[NodeRunner] Calling fal.ai ${endpointId} with:`, JSON.stringify(cleanInputs).slice(0, 500));
    onProgress?.({ status: 'QUEUED' as NodeStatus, message: 'Submitting to fal.ai...' });

    try {
      const result = await fal.subscribe(endpointId, {
        input: cleanInputs,
        logs: true,
        onQueueUpdate: (update) => {
          if (update.status === 'IN_QUEUE') {
            onProgress?.({
              status: 'QUEUED' as NodeStatus,
              queuePosition: (update as { queue_position?: number }).queue_position,
              message: `In queue...`,
            });
          } else if (update.status === 'IN_PROGRESS') {
            onProgress?.({
              status: 'RUNNING' as NodeStatus,
              message: 'Processing...',
            });
          }
        },
      });

      // Extract outputs — handle common fal.ai response patterns
      const outputs = extractFalOutputs(result.data as Record<string, unknown>);
      console.log(`[NodeRunner] ${endpointId} completed. Output keys:`, Object.keys(outputs));

      return { outputs, durationMs: Date.now() - start };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`[NodeRunner] fal.ai error for ${endpointId}:`, msg);
      // Try to extract the body/detail from fal errors
      if (err && typeof err === 'object' && 'body' in err) {
        console.error(`[NodeRunner] Error body:`, JSON.stringify((err as { body: unknown }).body));
      }
      throw err;
    }
  }

  throw new Error(`Unknown node type: ${nodeTypeId}`);
}

function extractFalOutputs(data: Record<string, unknown>): Record<string, unknown> {
  const outputs: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(data)) {
    if (Array.isArray(value) && value.length > 0 && typeof value[0] === 'object' && value[0] !== null) {
      // Array of objects with url (e.g. images: [{ url, width, height }])
      const first = value[0] as Record<string, unknown>;
      if (first.url) {
        outputs[key] = first.url;
        continue;
      }
    }

    if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
      const obj = value as Record<string, unknown>;
      if (obj.url) {
        outputs[key] = obj.url;
        continue;
      }
    }

    outputs[key] = value;
  }

  return outputs;
}
