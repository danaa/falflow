import { memo } from 'react';
import { Position } from '@xyflow/react';
import { DataType, NodeStatus, type FalFlowNodeData } from '@falflow/shared';
import { TypedHandle } from '../TypedHandle.js';
import { useWorkflowStore } from '../../../store/workflow-store.js';
import { getStatusBorder, STATUS_BADGE } from './node-status.js';
import { DownloadButton } from './DownloadButton.js';

function VideoPreviewNodeComponent({ id, data, selected }: { id: string; data: FalFlowNodeData; selected?: boolean }) {
  const videoUrl = data.outputs?._display ?? data.inputs?.video;
  const removeNode = useWorkflowStore(s => s.removeNode);

  const borderClass = getStatusBorder(data.status, 'border-pink-700');
  const badge = STATUS_BADGE[data.status];

  return (
    <div className={`bg-zinc-900 rounded-lg border-2 ${borderClass} ${selected ? 'ring-2 ring-blue-400' : ''} min-w-[200px] max-w-[300px] shadow-xl`}>
      <div className="px-3 py-1.5 bg-pink-900/30 rounded-t-md border-b border-zinc-700 flex items-center justify-between group">
        <span className="text-sm font-semibold text-pink-300">Video Preview</span>
        <div className="flex items-center gap-1.5">
          {badge && <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${badge.cls}`}>{badge.label}</span>}
          {typeof videoUrl === 'string' && videoUrl && <DownloadButton url={videoUrl} mediaType="video" />}
          <button className="opacity-0 group-hover:opacity-100 text-zinc-500 hover:text-red-400 text-xs px-1 transition-opacity" onClick={(e) => { e.stopPropagation(); removeNode(id); }} title="Delete node">x</button>
        </div>
      </div>
      <div className="relative px-3 py-2">
        <TypedHandle
          id="video"
          dataType={DataType.VIDEO}
          label="Video"
          handleType="target"
          position={Position.Left}
        />
        {typeof videoUrl === 'string' && videoUrl ? (
          <video src={videoUrl} controls className="w-full rounded" style={{ maxHeight: 250 }} />
        ) : (
          <div className="w-full h-32 bg-zinc-800 rounded flex items-center justify-center">
            <span className="text-xs text-zinc-500">No video</span>
          </div>
        )}
      </div>
    </div>
  );
}

export const VideoPreviewNode = memo(VideoPreviewNodeComponent);
