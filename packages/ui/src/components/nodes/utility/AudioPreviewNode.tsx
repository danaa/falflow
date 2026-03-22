import { memo } from 'react';
import { Position } from '@xyflow/react';
import { DataType, NodeStatus, type FalFlowNodeData } from '@falflow/shared';
import { TypedHandle } from '../TypedHandle.js';
import { useWorkflowStore } from '../../../store/workflow-store.js';
import { getStatusBorder, STATUS_BADGE } from './node-status.js';
import { DownloadButton } from './DownloadButton.js';

function AudioPreviewNodeComponent({ id, data, selected }: { id: string; data: FalFlowNodeData; selected?: boolean }) {
  const audioUrl = data.outputs?._display ?? data.inputs?.audio;
  const removeNode = useWorkflowStore(s => s.removeNode);

  const borderClass = getStatusBorder(data.status, 'border-emerald-700');
  const badge = STATUS_BADGE[data.status];

  return (
    <div className={`bg-zinc-900 rounded-lg border-2 ${borderClass} ${selected ? 'ring-2 ring-blue-400' : ''} min-w-[200px] shadow-xl`}>
      <div className="px-3 py-1.5 bg-emerald-900/30 rounded-t-md border-b border-zinc-700 flex items-center justify-between group">
        <span className="text-sm font-semibold text-emerald-300">Audio Preview</span>
        <div className="flex items-center gap-1.5">
          {badge && <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${badge.cls}`}>{badge.label}</span>}
          {typeof audioUrl === 'string' && audioUrl && <DownloadButton url={audioUrl} mediaType="audio" />}
          <button className="opacity-0 group-hover:opacity-100 text-zinc-500 hover:text-red-400 text-xs px-1 transition-opacity" onClick={(e) => { e.stopPropagation(); removeNode(id); }} title="Delete node">x</button>
        </div>
      </div>
      <div className="relative px-3 py-2">
        <TypedHandle
          id="audio"
          dataType={DataType.AUDIO}
          label="Audio"
          handleType="target"
          position={Position.Left}
        />
        {typeof audioUrl === 'string' && audioUrl ? (
          <audio src={audioUrl} controls className="w-full" />
        ) : (
          <div className="w-full h-12 bg-zinc-800 rounded flex items-center justify-center">
            <span className="text-xs text-zinc-500">No audio</span>
          </div>
        )}
      </div>
    </div>
  );
}

export const AudioPreviewNode = memo(AudioPreviewNodeComponent);
