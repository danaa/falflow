import { Handle, Position } from '@xyflow/react';
import { DATA_TYPE_COLORS, DATA_TYPE_LABELS, type DataType } from '@falflow/shared';

interface TypedHandleProps {
  id: string;
  dataType: DataType;
  label: string;
  handleType: 'source' | 'target';
  position?: Position;
}

export function TypedHandle({ id, dataType, label, handleType, position }: TypedHandleProps) {
  const color = DATA_TYPE_COLORS[dataType];
  const pos = position ?? (handleType === 'target' ? Position.Left : Position.Right);

  return (
    <Handle
      id={id}
      type={handleType}
      position={pos}
      style={{
        width: 10,
        height: 10,
        backgroundColor: color,
        border: `2px solid ${color}`,
        borderRadius: '50%',
      }}
      title={`${label} (${DATA_TYPE_LABELS[dataType]})`}
    />
  );
}
