import { memo, useCallback } from 'react';
import { Position } from '@xyflow/react';
import { DataType, DATA_TYPE_COLORS, NodeStatus, type FalFlowNodeData } from '@falflow/shared';
import { TypedHandle } from './TypedHandle.js';
import { useWorkflowStore } from '../../store/workflow-store.js';
import { useExecutionStore } from '../../store/execution-store.js';

const STATUS_COLORS: Record<string, string> = {
  [NodeStatus.IDLE]: 'border-zinc-700',
  [NodeStatus.QUEUED]: 'border-amber-500',
  [NodeStatus.RUNNING]: 'border-blue-500',
  [NodeStatus.COMPLETED]: 'border-emerald-500',
  [NodeStatus.ERROR]: 'border-red-500',
  [NodeStatus.CACHED]: 'border-purple-500',
};

function FalModelNodeComponent({ id, data, selected }: { id: string; data: FalFlowNodeData; selected?: boolean }) {
  const updateNodeInputs = useWorkflowStore(s => s.updateNodeInputs);
  const selectNode = useWorkflowStore(s => s.selectNode);
  const removeNode = useWorkflowStore(s => s.removeNode);
  const isRunning = useExecutionStore(s => s.isRunning);
  const rerunNode = useExecutionStore(s => s.rerunNode);
  const showRerun = data.status === NodeStatus.COMPLETED || data.status === NodeStatus.ERROR;

  const handleInputChange = useCallback((handleId: string, value: unknown) => {
    updateNodeInputs(id, { [handleId]: value });
  }, [id, updateNodeInputs]);

  const borderClass = STATUS_COLORS[data.status] ?? 'border-zinc-700';

  return (
    <div
      className={`bg-zinc-900 rounded-lg border-2 ${borderClass} ${selected ? 'ring-2 ring-blue-400' : ''} min-w-[220px] max-w-[320px] shadow-xl`}
      onClick={() => selectNode(id)}
    >
      {/* Header */}
      <div className="px-3 py-2 bg-zinc-800 rounded-t-md border-b border-zinc-700 flex items-center justify-between group">
        <span className="text-sm font-semibold text-zinc-100 truncate flex-1">{data.label}</span>
        <div className="flex items-center gap-1.5">
          {data.status === NodeStatus.QUEUED && (
            <span className="text-amber-400 text-[10px] font-medium bg-amber-900/30 px-1.5 py-0.5 rounded">QUEUED</span>
          )}
          {data.status === NodeStatus.RUNNING && (
            <span className="text-blue-400 text-[10px] font-medium bg-blue-900/30 px-1.5 py-0.5 rounded animate-pulse">RUNNING</span>
          )}
          {data.status === NodeStatus.COMPLETED && (
            <span className="text-emerald-400 text-[10px] font-medium bg-emerald-900/30 px-1.5 py-0.5 rounded">DONE</span>
          )}
          {data.status === NodeStatus.ERROR && (
            <span className="text-red-400 text-[10px] font-medium bg-red-900/30 px-1.5 py-0.5 rounded">ERROR</span>
          )}
          {data.status === NodeStatus.CACHED && (
            <span className="text-purple-400 text-[10px] font-medium bg-purple-900/30 px-1.5 py-0.5 rounded">CACHED</span>
          )}
          {showRerun && (
            <button
              className="opacity-0 group-hover:opacity-100 text-zinc-400 hover:text-blue-400 text-xs px-1 transition-opacity disabled:opacity-30"
              onClick={(e) => { e.stopPropagation(); rerunNode(id); }}
              disabled={isRunning}
              title="Rerun this node"
            >
              &#8635;
            </button>
          )}
          <button
            className="opacity-0 group-hover:opacity-100 text-zinc-500 hover:text-red-400 text-xs px-1 transition-opacity"
            onClick={(e) => { e.stopPropagation(); removeNode(id); }}
            title="Delete node"
          >
            x
          </button>
        </div>
      </div>

      {/* Input handles + inline widgets */}
      <div className="px-3 py-2 space-y-1.5">
        {data.inputDefs.map((input) => (
          <div key={input.id} className="relative flex items-center gap-2 min-h-[28px]">
            <TypedHandle
              id={input.id}
              dataType={input.dataType}
              label={input.label}
              handleType="target"
              position={Position.Left}
            />
            <span className="text-xs text-zinc-400 w-20 truncate" title={input.description}>
              {input.label}
              {input.required && <span className="text-red-400">*</span>}
            </span>

            {input.dataType === DataType.TEXT && (
              <input
                type="text"
                className="flex-1 bg-zinc-800 border border-zinc-600 rounded px-1.5 py-0.5 text-xs text-zinc-200 min-w-0"
                value={String(data.inputs[input.id] ?? '')}
                onChange={(e) => handleInputChange(input.id, e.target.value)}
                placeholder={input.description ?? input.label}
              />
            )}
            {input.dataType === DataType.NUMBER && (
              <input
                type="number"
                className="flex-1 bg-zinc-800 border border-zinc-600 rounded px-1.5 py-0.5 text-xs text-zinc-200 w-20"
                value={data.inputs[input.id] !== undefined ? Number(data.inputs[input.id]) : (input.defaultValue !== undefined ? Number(input.defaultValue) : '')}
                onChange={(e) => handleInputChange(input.id, e.target.value ? Number(e.target.value) : undefined)}
                min={input.min}
                max={input.max}
                step={input.step}
              />
            )}
            {input.dataType === DataType.BOOLEAN && (
              <input
                type="checkbox"
                className="accent-blue-500"
                checked={Boolean(data.inputs[input.id] ?? input.defaultValue ?? false)}
                onChange={(e) => handleInputChange(input.id, e.target.checked)}
              />
            )}
            {input.dataType === DataType.ENUM && input.enumValues && (
              <select
                className="flex-1 bg-zinc-800 border border-zinc-600 rounded px-1 py-0.5 text-xs text-zinc-200"
                value={String(data.inputs[input.id] ?? input.defaultValue ?? '')}
                onChange={(e) => handleInputChange(input.id, e.target.value)}
              >
                <option value="">--</option>
                {input.enumValues.map(v => (
                  <option key={v} value={v}>{v}</option>
                ))}
              </select>
            )}
            {(input.dataType === DataType.IMAGE || input.dataType === DataType.VIDEO ||
              input.dataType === DataType.AUDIO || input.dataType === DataType.FILE) && (
              <span
                className="text-xs px-1.5 py-0.5 rounded"
                style={{ color: DATA_TYPE_COLORS[input.dataType], opacity: 0.7 }}
              >
                connect
              </span>
            )}
          </div>
        ))}
      </div>

      {/* Separator */}
      {data.outputDefs.length > 0 && <div className="border-t border-zinc-700" />}

      {/* Output handles */}
      <div className="px-3 py-2 space-y-1.5">
        {data.outputDefs.map((output) => (
          <div key={output.id} className="relative flex items-center justify-end gap-2 min-h-[28px]">
            <span className="text-xs text-zinc-400 truncate" title={output.description}>
              {output.label}
            </span>
            <TypedHandle
              id={output.id}
              dataType={output.dataType}
              label={output.label}
              handleType="source"
              position={Position.Right}
            />
          </div>
        ))}
      </div>

      {/* Preview: show output images inline */}
      {data.status === NodeStatus.COMPLETED && data.outputs && (
        <div className="px-3 pb-2">
          {Object.entries(data.outputs).map(([key, value]) => {
            // Single image URL
            if (typeof value === 'string' && /\.(png|jpg|jpeg|webp|gif)/i.test(value)) {
              return (
                <img
                  key={key}
                  src={value}
                  alt={key}
                  className="w-full rounded mt-1"
                  style={{ maxHeight: 200, objectFit: 'contain' }}
                />
              );
            }
            // Array of image URLs (e.g. multi-image generation)
            if (Array.isArray(value) && value.length > 0 && typeof value[0] === 'string' && /\.(png|jpg|jpeg|webp|gif)/i.test(value[0])) {
              return (
                <img
                  key={key}
                  src={value[0]}
                  alt={`${key} (1 of ${value.length})`}
                  className="w-full rounded mt-1"
                  style={{ maxHeight: 200, objectFit: 'contain' }}
                />
              );
            }
            return null;
          })}
        </div>
      )}

      {/* Error message — full text so Claude agent can read it in screenshots */}
      {data.status === NodeStatus.ERROR && data.error && (
        <div className="px-3 pb-2">
          <div className="bg-red-950/50 border border-red-800/50 rounded p-2">
            <p className="text-[10px] font-semibold text-red-400 mb-0.5">Error:</p>
            <p className="text-[10px] text-red-300 break-words whitespace-pre-wrap">{data.error}</p>
          </div>
        </div>
      )}
    </div>
  );
}

export const FalModelNode = memo(FalModelNodeComponent);
