import { DataType, type HandleDefinition } from '../types/handles.js';
import { ModelCategory } from '../types/catalog.js';

// ---- OpenAPI types (minimal subset we need) ----

interface OpenAPIProperty {
  type?: string;
  format?: string;
  description?: string;
  default?: unknown;
  enum?: string[];
  minimum?: number;
  maximum?: number;
  items?: OpenAPIProperty;
  properties?: Record<string, OpenAPIProperty>;
  $ref?: string;
  allOf?: OpenAPIProperty[];
  anyOf?: OpenAPIProperty[];
  oneOf?: OpenAPIProperty[];
}

interface OpenAPISchema {
  type?: string;
  properties?: Record<string, OpenAPIProperty>;
  required?: string[];
  description?: string;
}

// ---- Media type detection by field name ----

const IMAGE_PATTERNS = /image|img|photo|picture|thumbnail|avatar|icon|sprite|texture|storyboard|painting|drawing/i;
const VIDEO_PATTERNS = /video|clip|movie|animation|footage|mp4/i;
const AUDIO_PATTERNS = /audio|sound|music|voice|speech|wav|mp3|podcast|song/i;

function inferMediaType(name: string, prop: OpenAPIProperty): DataType {
  const nameAndDesc = `${name} ${prop.description ?? ''}`;

  if (IMAGE_PATTERNS.test(nameAndDesc)) return DataType.IMAGE;
  if (VIDEO_PATTERNS.test(nameAndDesc)) return DataType.VIDEO;
  if (AUDIO_PATTERNS.test(nameAndDesc)) return DataType.AUDIO;

  return DataType.FILE;
}

// ---- Convert a single OpenAPI property to a DataType ----

function resolveType(name: string, prop: OpenAPIProperty): DataType {
  // Handle union types — pick the first concrete one
  const resolved = prop.allOf?.[0] ?? prop.anyOf?.[0] ?? prop.oneOf?.[0] ?? prop;

  if (resolved.enum && resolved.enum.length > 0) return DataType.ENUM;

  switch (resolved.type) {
    case 'string':
      if (resolved.format === 'uri' || resolved.format === 'url') {
        return inferMediaType(name, resolved);
      }
      return DataType.TEXT;

    case 'number':
    case 'integer':
      return DataType.NUMBER;

    case 'boolean':
      return DataType.BOOLEAN;

    case 'array':
      return DataType.ARRAY;

    case 'object':
      // Check if the object has url/image properties (common fal.ai pattern)
      if (resolved.properties) {
        const keys = Object.keys(resolved.properties);
        if (keys.includes('url') || keys.includes('image_url')) {
          return inferMediaType(name, resolved);
        }
      }
      return DataType.JSON;

    default:
      return DataType.ANY;
  }
}

// ---- Convert an OpenAPI property to a HandleDefinition ----

function propertyToHandle(
  name: string,
  prop: OpenAPIProperty,
  requiredFields: string[]
): HandleDefinition {
  const resolved = prop.allOf?.[0] ?? prop.anyOf?.[0] ?? prop.oneOf?.[0] ?? prop;
  const dataType = resolveType(name, resolved);

  const handle: HandleDefinition = {
    id: name,
    label: formatLabel(name),
    dataType,
    required: requiredFields.includes(name),
    description: resolved.description ?? prop.description,
  };

  if (resolved.default !== undefined) handle.defaultValue = resolved.default;
  if (resolved.enum) handle.enumValues = resolved.enum;
  if (resolved.minimum !== undefined) handle.min = resolved.minimum;
  if (resolved.maximum !== undefined) handle.max = resolved.maximum;

  // Infer step from type
  if (dataType === DataType.NUMBER) {
    if (resolved.type === 'integer') {
      handle.step = 1;
    } else if (handle.max !== undefined && handle.min !== undefined) {
      const range = handle.max - handle.min;
      handle.step = range <= 1 ? 0.01 : range <= 10 ? 0.1 : 1;
    }
  }

  return handle;
}

// ---- Parse input/output schemas ----

export function parseInputSchema(schema: OpenAPISchema | undefined): HandleDefinition[] {
  if (!schema?.properties) return [];

  const required = schema.required ?? [];
  const handles: HandleDefinition[] = [];

  for (const [name, prop] of Object.entries(schema.properties)) {
    handles.push(propertyToHandle(name, prop, required));
  }

  // Sort: required first, then alphabetical
  handles.sort((a, b) => {
    if (a.required !== b.required) return a.required ? -1 : 1;
    return a.id.localeCompare(b.id);
  });

  return handles;
}

export function parseOutputSchema(schema: OpenAPISchema | undefined): HandleDefinition[] {
  if (!schema?.properties) {
    // Default: single generic output
    return [{ id: 'output', label: 'Output', dataType: DataType.ANY, required: true }];
  }

  const handles: HandleDefinition[] = [];

  for (const [name, prop] of Object.entries(schema.properties)) {
    const resolved = prop.allOf?.[0] ?? prop.anyOf?.[0] ?? prop.oneOf?.[0] ?? prop;

    // Handle common fal.ai output pattern: { images: [{ url, ... }] }
    if (resolved.type === 'array' && resolved.items) {
      const items = resolved.items;
      if (items.properties?.url) {
        const mediaType = inferMediaType(name, { description: name });
        handles.push({
          id: name,
          label: formatLabel(name),
          dataType: mediaType,
          required: true,
          description: resolved.description,
        });
        continue;
      }
    }

    // Handle { video: { url: ... } } or { audio: { url: ... } }
    if (resolved.type === 'object' && resolved.properties?.url) {
      const mediaType = inferMediaType(name, resolved);
      handles.push({
        id: name,
        label: formatLabel(name),
        dataType: mediaType,
        required: true,
        description: resolved.description,
      });
      continue;
    }

    handles.push(propertyToHandle(name, prop, []));
  }

  return handles;
}

// ---- Category inference ----

export function inferCategory(endpointId: string, tags: string[] = []): ModelCategory {
  const id = endpointId.toLowerCase();
  const allTags = tags.map(t => t.toLowerCase()).join(' ');
  const searchStr = `${id} ${allTags}`;

  if (/flux|stable.?diffusion|dall.?e|sdxl|kandinsky|playground|ideogram|recraft|nano.?banana/
    .test(searchStr)) return ModelCategory.IMAGE_GENERATION;
  if (/img2img|inpaint|outpaint|edit|controlnet|ip.?adapter|style.?transfer/
    .test(searchStr)) return ModelCategory.IMAGE_EDITING;
  if (/video|kling|runway|minimax|mochi|animate|luma|cogvideo|wan/
    .test(searchStr)) return ModelCategory.VIDEO_GENERATION;
  if (/upscal|esrgan|super.?res|enhance/
    .test(searchStr)) return ModelCategory.UPSCALING;
  if (/tts|text.?to.?speech|voice|elevenlabs|bark|piper|kokoro/
    .test(searchStr)) return ModelCategory.SPEECH;
  if (/audio|music|sound|audiogen|musicgen/
    .test(searchStr)) return ModelCategory.AUDIO_GENERATION;
  if (/llm|llava|gpt|chat|text.?gen|mistral|llama|gemma|phi/
    .test(searchStr)) return ModelCategory.LLM;
  if (/face|swap|restore|gfpgan|codeformer/
    .test(searchStr)) return ModelCategory.FACE;
  if (/segment|sam|mask|detect|yolo|depth/
    .test(searchStr)) return ModelCategory.SEGMENTATION;

  return ModelCategory.OTHER;
}

// ---- Utility ----

function formatLabel(name: string): string {
  return name
    .replace(/_/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/\b\w/g, c => c.toUpperCase());
}
