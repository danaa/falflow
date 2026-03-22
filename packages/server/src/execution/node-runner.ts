import { fal } from '@fal-ai/client';
import sharp from 'sharp';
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

// ---- Image helpers ----

async function fetchImageBuffer(urlOrDataUrl: unknown): Promise<Buffer> {
  const url = String(urlOrDataUrl ?? '');
  if (!url) throw new Error('No image URL provided');

  if (url.startsWith('data:')) {
    const base64 = url.replace(/^data:image\/\w+;base64,/, '');
    return Buffer.from(base64, 'base64');
  }

  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch image: ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

async function bufferToDataUrl(buffer: Buffer, format: 'png' | 'jpeg' | 'webp' = 'png'): Promise<string> {
  const mimeTypes = { png: 'image/png', jpeg: 'image/jpeg', webp: 'image/webp' };
  return `data:${mimeTypes[format]};base64,${buffer.toString('base64')}`;
}

// ---- Utility node executors (sync) ----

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
  'util:image-preview': (inputs) => {
    // Handle both single URL string and array of URLs (show first)
    const img = inputs.image;
    return { _display: Array.isArray(img) ? img[0] : img };
  },
  'util:video-preview': (inputs) => ({ _display: inputs.video }),
  'util:audio-preview': (inputs) => ({ _display: inputs.audio }),
  'util:code': (inputs) => {
    // Moved to ASYNC_UTILITY_EXECUTORS — this is kept as fallback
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

// ---- Async utility node executors (sharp image processing) ----

// AsyncFunction constructor for async code nodes
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor as new (...args: string[]) => (...args: unknown[]) => Promise<unknown>;

const ASYNC_UTILITY_EXECUTORS: Record<string, (inputs: Record<string, unknown>) => Promise<Record<string, unknown>>> = {
  'util:code': async (inputs) => {
    const code = String(inputs.code ?? 'return { result: null }');
    const safeInputs = { a: inputs.a, b: inputs.b, c: inputs.c };
    try {
      // Support both sync and async code (await fetch, etc.)
      const fn = new AsyncFunction('inputs', 'fetch', code);
      const resultPromise = fn(safeInputs, globalThis.fetch) as Promise<unknown>;

      // 30-second timeout
      const timeout = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Code execution timed out (30s limit)')), 30000)
      );
      const result = await Promise.race([resultPromise, timeout]);

      if (result && typeof result === 'object') return result as Record<string, unknown>;
      return { result };
    } catch (err) {
      throw new Error(`Code error: ${err instanceof Error ? err.message : String(err)}`);
    }
  },

  'util:image-resize': async (inputs) => {
    const buf = await fetchImageBuffer(inputs.image);
    const width = inputs.width ? Number(inputs.width) : undefined;
    const height = inputs.height ? Number(inputs.height) : undefined;
    const fit = (String(inputs.fit || 'contain')) as 'cover' | 'contain' | 'fill' | 'inside' | 'outside';

    if (!width && !height) throw new Error('Specify at least width or height');

    const result = await sharp(buf).resize(width, height, { fit }).png().toBuffer();
    return { image: await bufferToDataUrl(result, 'png') };
  },

  'util:image-crop': async (inputs) => {
    const buf = await fetchImageBuffer(inputs.image);
    const left = Number(inputs.left ?? 0);
    const top = Number(inputs.top ?? 0);
    const width = Number(inputs.width ?? 256);
    const height = Number(inputs.height ?? 256);

    const result = await sharp(buf).extract({ left, top, width, height }).png().toBuffer();
    return { image: await bufferToDataUrl(result, 'png') };
  },

  'util:image-overlay': async (inputs) => {
    const baseBuf = await fetchImageBuffer(inputs.base);
    const overlayBuf = await fetchImageBuffer(inputs.overlay);
    const x = Number(inputs.x ?? 0);
    const y = Number(inputs.y ?? 0);
    const opacity = Math.max(0, Math.min(1, Number(inputs.opacity ?? 1)));

    // Apply opacity by scaling the alpha channel of the overlay
    let processedOverlay: Buffer;
    if (opacity < 1) {
      const { data: raw, info } = await sharp(overlayBuf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      // Scale alpha channel (every 4th byte) by opacity
      for (let i = 3; i < raw.length; i += 4) {
        raw[i] = Math.round(raw[i] * opacity);
      }
      processedOverlay = await sharp(raw, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer();
    } else {
      processedOverlay = overlayBuf;
    }

    const result = await sharp(baseBuf)
      .composite([{ input: processedOverlay, left: x, top: y }])
      .png()
      .toBuffer();
    return { image: await bufferToDataUrl(result, 'png') };
  },

  'util:image-effects': async (inputs) => {
    const buf = await fetchImageBuffer(inputs.image);
    let pipeline = sharp(buf);

    const effect = String(inputs.effect || 'none');

    switch (effect) {
      case 'blur':
        pipeline = pipeline.blur(Number(inputs.amount ?? 3));
        break;
      case 'sharpen':
        pipeline = pipeline.sharpen(Number(inputs.amount ?? 1));
        break;
      case 'grayscale':
        pipeline = pipeline.grayscale();
        break;
      case 'negate':
        pipeline = pipeline.negate();
        break;
      case 'rotate':
        pipeline = pipeline.rotate(Number(inputs.amount ?? 90));
        break;
      case 'flip':
        pipeline = pipeline.flip();
        break;
      case 'flop':
        pipeline = pipeline.flop();
        break;
    }

    const result = await pipeline.png().toBuffer();
    return { image: await bufferToDataUrl(result, 'png') };
  },

  'util:image-format': async (inputs) => {
    const buf = await fetchImageBuffer(inputs.image);
    const format = String(inputs.format || 'png') as 'png' | 'jpeg' | 'webp';
    const quality = Number(inputs.quality ?? 80);

    let pipeline = sharp(buf);
    if (format === 'jpeg') pipeline = pipeline.jpeg({ quality });
    else if (format === 'webp') pipeline = pipeline.webp({ quality });
    else pipeline = pipeline.png();

    const result = await pipeline.toBuffer();
    return { image: await bufferToDataUrl(result, format) };
  },

  'util:image-grid-split': async (inputs) => {
    const buf = await fetchImageBuffer(inputs.image);
    const rows = Math.max(1, Math.min(10, Number(inputs.rows ?? 3)));
    const cols = Math.max(1, Math.min(10, Number(inputs.cols ?? 3)));

    const metadata = await sharp(buf).metadata();
    const imgWidth = metadata.width!;
    const imgHeight = metadata.height!;
    const cellWidth = Math.floor(imgWidth / cols);
    const cellHeight = Math.floor(imgHeight / rows);

    const images: string[] = [];
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const cell = await sharp(buf)
          .extract({
            left: col * cellWidth,
            top: row * cellHeight,
            width: cellWidth,
            height: cellHeight,
          })
          .png()
          .toBuffer();
        images.push(await bufferToDataUrl(cell, 'png'));
      }
    }

    return { images };
  },
};

// ---- Main runner ----

export async function runNode({ nodeTypeId, inputs, onProgress }: RunNodeInput): Promise<RunNodeOutput> {
  const start = Date.now();

  // Utility nodes (sync)
  if (nodeTypeId.startsWith('util:')) {
    // Check async executors first (sharp nodes)
    const asyncExecutor = ASYNC_UTILITY_EXECUTORS[nodeTypeId];
    if (asyncExecutor) {
      const outputs = await asyncExecutor(inputs);
      return { outputs, durationMs: Date.now() - start };
    }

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

    // Auto-upload data URLs to fal storage so downstream fal.ai nodes get HTTP URLs
    for (const [key, value] of Object.entries(cleanInputs)) {
      if (typeof value === 'string' && value.startsWith('data:')) {
        try {
          console.log(`[NodeRunner] Uploading data URL for "${key}" to fal storage (${(value.length / 1024).toFixed(0)}KB)...`);
          onProgress?.({ status: 'RUNNING' as NodeStatus, message: `Uploading ${key} to storage...` });
          const mimeMatch = value.match(/^data:([^;]+);base64,/);
          const mime = mimeMatch ? mimeMatch[1] : 'application/octet-stream';
          const base64 = value.replace(/^data:[^;]+;base64,/, '');
          const buffer = Buffer.from(base64, 'base64');
          const blob = new Blob([buffer], { type: mime });
          const uploadedUrl = await fal.storage.upload(blob);
          cleanInputs[key] = uploadedUrl;
          console.log(`[NodeRunner] Uploaded "${key}" → ${uploadedUrl}`);
        } catch (uploadErr) {
          console.error(`[NodeRunner] Failed to upload data URL for "${key}":`, uploadErr);
          // Keep the original data URL as fallback
        }
      }
      // Also handle arrays of data URLs (e.g. image_urls)
      if (Array.isArray(value)) {
        const uploaded = await Promise.all(value.map(async (item: unknown) => {
          if (typeof item === 'string' && item.startsWith('data:')) {
            try {
              const mimeMatch = item.match(/^data:([^;]+);base64,/);
              const mime = mimeMatch ? mimeMatch[1] : 'application/octet-stream';
              const base64 = item.replace(/^data:[^;]+;base64,/, '');
              const buffer = Buffer.from(base64, 'base64');
              const blob = new Blob([buffer], { type: mime });
              return await fal.storage.upload(blob);
            } catch { return item; }
          }
          return item;
        }));
        cleanInputs[key] = uploaded;
      }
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
    // Array of objects with .url (e.g. images: [{url: "..."}, ...])
    if (Array.isArray(value) && value.length > 0 && typeof value[0] === 'object' && value[0] !== null) {
      const first = value[0] as Record<string, unknown>;
      if (typeof first.url === 'string') {
        // Extract all URLs as an array of strings
        const allUrls = value
          .filter((v: unknown) => v && typeof v === 'object' && typeof (v as Record<string, unknown>).url === 'string')
          .map((v: unknown) => (v as Record<string, unknown>).url as string);
        // Single item → string (backward compat), multiple → array
        outputs[key] = allUrls.length === 1 ? allUrls[0] : allUrls;
        continue;
      }
    }
    // Single object with .url (e.g. image: {url: "..."})
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
      const obj = value as Record<string, unknown>;
      if (typeof obj.url === 'string') {
        outputs[key] = obj.url;
        continue;
      }
    }
    outputs[key] = value;
  }

  // Raw response for Code/JsonExtract nodes to access any field
  outputs['_data'] = data;

  return outputs;
}
