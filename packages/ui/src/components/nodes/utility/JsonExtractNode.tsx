import { memo, useCallback } from 'react';
import { Position } from '@xyflow/react';
import { DataType, NodeStatus, type FalFlowNodeData } from '@falflow/shared';
import { TypedHandle } from '../TypedHandle.js';
import { useWorkflowStore } from '../../../store/workflow-store.js';
import { getStatusBorder, STATUS_BADGE } from './node-status.js';

function JsonExtractNodeComponent({ id, data, selected }: { id: string; data: FalFlowNodeData; selected?: boolean }) {
  const updateNodeInputs = useWorkflowStore(s => s.updateNodeInputs);
  const removeNode = useWorkflowStore(s => s.removeNode);

  const handlePathChange = useCallback((value: string) => {
    updateNodeInputs(id, { path: value });
  }, [id, updateNodeInputs]);

  const borderClass = getStatusBorder(data.status, 'border-violet-700');
  const badge = STATUS_BADGE[data.status];

  return (
    <div className={`bg-zinc-900 rounded-lg border-2 ${borderClass} ${selected ? 'ring-2 ring-blue-400' : ''} min-w-[200px] shadow-xl`}>
      <div className="px-3 py-1.5 bg-violet-900/30 rounded-t-md border-b border-zinc-700 flex items-center justify-between group">
        <span className="text-sm font-semibold text-violet-300">JSON Extract</span>
        <div className="flex items-center gap-1.5">
          {badge && <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${badge.cls}`}>{badge.label}</span>}
          <button className="opacity-0 group-hover:opacity-100 text-zinc-500 hover:text-red-400 text-xs px-1 transition-opacity" onClick={(e) => { e.stopPropagation(); removeNode(id); }} title="Delete node">x</button>
        </div>
      </div>
      <div className="relative px-3 py-2">
        <TypedHandle id="input" dataType={DataType.JSON} label="Input" handleType="target" position={Position.Left} />
        <div className="ml-3">
          <span className="text-[10px] text-zinc-500">input</span>
        </div>
      </div>
      <div className="px-3 py-2">
        <label className="text-[10px] text-zinc-500 block mb-1">Path (dot notation)</label>
        <input
          type="text"
          className="w-full bg-zinc-800 border border-zinc-600 rounded px-2 py-1 text-xs text-zinc-200 font-mono"
          value={String(data.inputs.path ?? '')}
          onChange={(e) => handlePathChange(e.target.value)}
          placeholder="images.0.url"
        />
      </div>
      <div className="relative flex items-center justify-end px-3 pb-2">
        <span className="text-xs text-zinc-400 mr-2">value</span>
        <TypedHandle id="value" dataType={DataType.ANY} label="Value" handleType="source" position={Position.Right} />
      </div>
    </div>
  );
}

export const JsonExtractNode = memo(JsonExtractNodeComponent);
