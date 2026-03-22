import type { HandleDefinition } from './handles.js';

export enum ModelCategory {
  IMAGE_GENERATION = 'Image Generation',
  IMAGE_EDITING = 'Image Editing',
  VIDEO_GENERATION = 'Video Generation',
  AUDIO_GENERATION = 'Audio Generation',
  SPEECH = 'Speech',
  LLM = 'LLM',
  UPSCALING = 'Upscaling',
  FACE = 'Face',
  SEGMENTATION = 'Segmentation',
  OTHER = 'Other',
}

export interface ModelPricing {
  unitPrice: number;
  unit: string;
  currency: string;
}

export interface FalModelDefinition {
  endpointId: string;
  name: string;
  description: string;
  category: ModelCategory;
  tags: string[];
  thumbnailUrl?: string;
  parsedInputs: HandleDefinition[];
  parsedOutputs: HandleDefinition[];
  pricing?: ModelPricing;
}

export interface ModelCatalog {
  fetchedAt: string;
  models: FalModelDefinition[];
  categoryCounts: Record<string, number>;
}
