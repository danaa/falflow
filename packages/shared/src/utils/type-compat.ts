import { DataType } from '../types/handles.js';

/** Which target types a given source type can connect to */
const TYPE_COMPATIBILITY: Record<DataType, DataType[]> = {
  [DataType.IMAGE]: [DataType.IMAGE, DataType.FILE, DataType.ANY],
  [DataType.VIDEO]: [DataType.VIDEO, DataType.FILE, DataType.ANY],
  [DataType.AUDIO]: [DataType.AUDIO, DataType.FILE, DataType.ANY],
  [DataType.TEXT]: [DataType.TEXT, DataType.ANY],
  [DataType.NUMBER]: [DataType.NUMBER, DataType.ANY],
  [DataType.BOOLEAN]: [DataType.BOOLEAN, DataType.ANY],
  [DataType.JSON]: [DataType.JSON, DataType.ANY],
  [DataType.FILE]: [DataType.FILE, DataType.IMAGE, DataType.VIDEO, DataType.AUDIO, DataType.ANY],
  [DataType.ENUM]: [DataType.ENUM, DataType.TEXT, DataType.ANY],
  [DataType.ARRAY]: [DataType.ARRAY, DataType.ANY],
  [DataType.ANY]: Object.values(DataType),
};

export function areTypesCompatible(source: DataType, target: DataType): boolean {
  return TYPE_COMPATIBILITY[source]?.includes(target) ?? false;
}
