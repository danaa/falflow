import { memo } from 'react';
import { Position } from '@xyflow/react';
import { DataType, NodeStatus, type FalFlowNodeData } from '@falflow/shared';
import { TypedHandle } from '../TypedHandle.js';
import { useWorkflowStore } from '../../../store/workflow-store.js';
import { useExecutionStore } from '../../../store/execution-store.js';
import { getStatusBorder, STATUS_BADGE } from './node-status.js';

function ImageCropNodeComponent({ id, data, selected }: { id: string; data: FalFlowNodeData; selected?: boolean }) {
  const updateNodeInputs = useWorkflowStore(s => s.updateNodeInputs);
  const removeNode = useWorkflowStore(s => s.removeNode);
  const isRunning = useExecutionStore(s => s.isRunning);
  const rerunNode = useExecutionStore(s => s.rerunNode);
  const showRerun = data.status === NodeStatus.COMPLETED || data.status === NodeStatus.ERROR;
  const inputs = data.inputs ?? {};

  const borderClass = getStatusBorder(data.status, 'border-orange-700');
  const badge = STATUS_BADGE[data.status];

  return (
    <div className={`bg-zinc-900 rounded-lg border-2 ${borderClass} ${selected ? 'ring-2 ring-blue-400' : ''} min-w-[180px] shadow-xl`}>
      <div className="px-3 py-1.5 bg-orange-900/30 rounded-t-md border-b border-zinc-700 flex items-center justify-between group">
        <span className="text-sm font-semibold text-orange-300">Image Crop</span>
        <div className="flex items-center gap-1.5">
          {badge && <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${badge.cls}`}>{badge.label}</span>}
          {showRerun && (
            <button className="opacity-0 group-hover:opacity-100 text-zinc-400 hover:text-blue-400 text-xs px-1 transition-opacity disabled:opacity-30" onClick={(e) => { e.stopPropagation(); rerunNode(id); }} disabled={isRunning} title="Rerun this node">&#8635;</button>
          )}
          <button className="opacity-0 group-hover:opacity-100 text-zinc-500 hover:text-red-400 text-xs px-1 transition-opacity" onClick={(e) => { e.stopPropagation(); removeNode(id); }} title="Delete node">x</button>
        </div>
      </div>
      <div className="relative px-3 py-2 space-y-2">
        <TypedHandle id="image" dataType={DataType.IMAGE} label="Image" handleType="target" position={Position.Left} />

        <div className="flex gap-2">
          <label className="flex-1">
            <span className="text-[10px] text-zinc-500">Left</span>
            <input type="number" value={String(inputs.left ?? 0)} onChange={e => updateNodeInputs(id, { left: e.target.value })} className="w-full bg-zinc-800 border border-zinc-700 rounded px-2 py-1 text-xs text-zinc-200 outline-none focus:border-orange-500" />
          </label>
          <label className="flex-1">
            <span className="text-[10px] text-zinc-500">Top</span>
            <input type="number" value={String(inputs.top ?? 0)} onChange={e => updateNodeInputs(id, { top: e.target.value })} className="w-full bg-zinc-800 border border-zinc-700 rounded px-2 py-1 text-xs text-zinc-200 outline-none focus:border-orange-500" />
          </label>
        </div>
        <div className="flex gap-2">
          <label className="flex-1">
            <span className="text-[10px] text-zinc-500">Width</span>
            <input type="number" value={String(inputs.width ?? 256)} onChange={e => updateNodeInputs(id, { width: e.target.value })} className="w-full bg-zinc-800 border border-zinc-700 rounded px-2 py-1 text-xs text-zinc-200 outline-none focus:border-orange-500" />
          </label>
          <label className="flex-1">
            <span className="text-[10px] text-zinc-500">Height</span>
            <input type="number" value={String(inputs.height ?? 256)} onChange={e => updateNodeInputs(id, { height: e.target.value })} className="w-full bg-zinc-800 border border-zinc-700 rounded px-2 py-1 text-xs text-zinc-200 outline-none focus:border-orange-500" />
          </label>
        </div>

        <TypedHandle id="image" dataType={DataType.IMAGE} label="Image" handleType="source" position={Position.Right} />
      </div>
    </div>
  );
}

export const ImageCropNode = memo(ImageCropNodeComponent);
