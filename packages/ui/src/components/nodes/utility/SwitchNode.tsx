import { memo } from 'react';
import { Position } from '@xyflow/react';
import { DataType, NodeStatus, type FalFlowNodeData } from '@falflow/shared';
import { TypedHandle } from '../TypedHandle.js';
import { useWorkflowStore } from '../../../store/workflow-store.js';
import { getStatusBorder, STATUS_BADGE } from './node-status.js';

function SwitchNodeComponent({ id, data, selected }: { id: string; data: FalFlowNodeData; selected?: boolean }) {
  const removeNode = useWorkflowStore(s => s.removeNode);
  const condition = Boolean(data.inputs.condition);

  const borderClass = getStatusBorder(data.status, 'border-red-700');
  const badge = STATUS_BADGE[data.status];

  return (
    <div className={`bg-zinc-900 rounded-lg border-2 ${borderClass} ${selected ? 'ring-2 ring-blue-400' : ''} min-w-[180px] shadow-xl`}>
      <div className="px-3 py-1.5 bg-red-900/30 rounded-t-md border-b border-zinc-700 flex items-center justify-between group">
        <span className="text-sm font-semibold text-red-300">Switch</span>
        <div className="flex items-center gap-1.5">
          {badge && <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${badge.cls}`}>{badge.label}</span>}
          <button className="opacity-0 group-hover:opacity-100 text-zinc-500 hover:text-red-400 text-xs px-1 transition-opacity" onClick={(e) => { e.stopPropagation(); removeNode(id); }} title="Delete node">x</button>
        </div>
      </div>
      <div className="relative px-3 py-2">
        <TypedHandle id="condition" dataType={DataType.BOOLEAN} label="Condition" handleType="target" position={Position.Left} />
        <div className="ml-3">
          <span className="text-[10px] text-zinc-500">condition</span>
          <span className={`ml-2 text-[10px] font-mono ${condition ? 'text-green-400' : 'text-red-400'}`}>
            {condition ? 'true' : 'false'}
          </span>
        </div>
      </div>
      <div className="relative px-3 py-1">
        <TypedHandle id="a" dataType={DataType.ANY} label="If True" handleType="target" position={Position.Left} />
        <div className="ml-3">
          <span className="text-[10px] text-green-400">if true</span>
        </div>
      </div>
      <div className="relative px-3 py-1">
        <TypedHandle id="b" dataType={DataType.ANY} label="If False" handleType="target" position={Position.Left} />
        <div className="ml-3">
          <span className="text-[10px] text-red-400">if false</span>
        </div>
      </div>
      <div className="relative flex items-center justify-end px-3 py-2">
        <span className="text-xs text-zinc-400 mr-2">result</span>
        <TypedHandle id="result" dataType={DataType.ANY} label="Result" handleType="source" position={Position.Right} />
      </div>
    </div>
  );
}

export const SwitchNode = memo(SwitchNodeComponent);
