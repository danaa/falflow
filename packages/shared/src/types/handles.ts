/** Every connection in FalFlow is typed. These are the wire types. */
export enum DataType {
  IMAGE = 'IMAGE',
  VIDEO = 'VIDEO',
  AUDIO = 'AUDIO',
  TEXT = 'TEXT',
  NUMBER = 'NUMBER',
  BOOLEAN = 'BOOLEAN',
  JSON = 'JSON',
  FILE = 'FILE',
  ENUM = 'ENUM',
  ARRAY = 'ARRAY',
  ANY = 'ANY',
}

/** Color map for handle rendering */
export const DATA_TYPE_COLORS: Record<DataType, string> = {
  [DataType.IMAGE]: '#C084FC',   // purple
  [DataType.VIDEO]: '#F472B6',   // pink
  [DataType.AUDIO]: '#34D399',   // green
  [DataType.TEXT]: '#60A5FA',    // blue
  [DataType.NUMBER]: '#FBBF24',  // amber
  [DataType.BOOLEAN]: '#F87171', // red
  [DataType.JSON]: '#A78BFA',    // violet
  [DataType.FILE]: '#9CA3AF',    // gray
  [DataType.ENUM]: '#FB923C',    // orange
  [DataType.ARRAY]: '#2DD4BF',   // teal
  [DataType.ANY]: '#E5E7EB',     // light gray
};

export const DATA_TYPE_LABELS: Record<DataType, string> = {
  [DataType.IMAGE]: 'Image',
  [DataType.VIDEO]: 'Video',
  [DataType.AUDIO]: 'Audio',
  [DataType.TEXT]: 'Text',
  [DataType.NUMBER]: 'Number',
  [DataType.BOOLEAN]: 'Boolean',
  [DataType.JSON]: 'JSON',
  [DataType.FILE]: 'File',
  [DataType.ENUM]: 'Enum',
  [DataType.ARRAY]: 'Array',
  [DataType.ANY]: 'Any',
};

export interface HandleDefinition {
  id: string;
  label: string;
  dataType: DataType;
  required: boolean;
  defaultValue?: unknown;
  description?: string;
  enumValues?: string[];
  min?: number;
  max?: number;
  step?: number;
}
