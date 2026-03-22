import { memo, useCallback } from 'react';
import { Position } from '@xyflow/react';
import { DataType, NodeStatus, type FalFlowNodeData } from '@falflow/shared';
import { TypedHandle } from '../TypedHandle.js';
import { useWorkflowStore } from '../../../store/workflow-store.js';
import { getStatusBorder, STATUS_BADGE } from './node-status.js';

function TextInputNodeComponent({ id, data, selected }: { id: string; data: FalFlowNodeData; selected?: boolean }) {
  const updateNodeInputs = useWorkflowStore(s => s.updateNodeInputs);
  const removeNode = useWorkflowStore(s => s.removeNode);

  const handleChange = useCallback((value: string) => {
    updateNodeInputs(id, { text: value });
  }, [id, updateNodeInputs]);

  const borderClass = getStatusBorder(data.status, 'border-blue-700');
  const badge = STATUS_BADGE[data.status];

  return (
    <div className={`bg-zinc-900 rounded-lg border-2 ${borderClass} ${selected ? 'ring-2 ring-blue-400' : ''} min-w-[200px] shadow-xl`}>
      <div className="px-3 py-1.5 bg-blue-900/30 rounded-t-md border-b border-zinc-700 flex items-center justify-between group">
        <span className="text-sm font-semibold text-blue-300">Text Input</span>
        <div className="flex items-center gap-1.5">
          {badge && <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${badge.cls}`}>{badge.label}</span>}
          <button className="opacity-0 group-hover:opacity-100 text-zinc-500 hover:text-red-400 text-xs px-1 transition-opacity" onClick={(e) => { e.stopPropagation(); removeNode(id); }} title="Delete node">x</button>
        </div>
      </div>
      <div className="p-3">
        <textarea
          className="w-full bg-zinc-800 border border-zinc-600 rounded px-2 py-1.5 text-xs text-zinc-200 resize-y min-h-[60px]"
          value={String(data.inputs.text ?? '')}
          onChange={(e) => handleChange(e.target.value)}
          placeholder="Enter text..."
        />
      </div>
      <div className="relative flex items-center justify-end px-3 pb-2">
        <span className="text-xs text-zinc-400 mr-2">text</span>
        <TypedHandle
          id="text"
          dataType={DataType.TEXT}
          label="Text"
          handleType="source"
          position={Position.Right}
        />
      </div>
    </div>
  );
}

export const TextInputNode = memo(TextInputNodeComponent);
