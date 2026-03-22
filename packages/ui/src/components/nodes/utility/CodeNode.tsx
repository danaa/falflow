import { memo, useCallback } from 'react';
import { Position } from '@xyflow/react';
import { DataType, NodeStatus, type FalFlowNodeData } from '@falflow/shared';
import { TypedHandle } from '../TypedHandle.js';
import { useWorkflowStore } from '../../../store/workflow-store.js';
import { useExecutionStore } from '../../../store/execution-store.js';
import { getStatusBorder, STATUS_BADGE } from './node-status.js';

const DEFAULT_CODE = `// Available: inputs.a, inputs.b, inputs.c
// Return an object with your outputs
return { result: inputs.a }`;

function CodeNodeComponent({ id, data, selected }: { id: string; data: FalFlowNodeData; selected?: boolean }) {
  const updateNodeInputs = useWorkflowStore(s => s.updateNodeInputs);
  const removeNode = useWorkflowStore(s => s.removeNode);
  const isRunning = useExecutionStore(s => s.isRunning);
  const rerunNode = useExecutionStore(s => s.rerunNode);
  const showRerun = data.status === NodeStatus.COMPLETED || data.status === NodeStatus.ERROR;

  const handleCodeChange = useCallback((value: string) => {
    updateNodeInputs(id, { code: value });
  }, [id, updateNodeInputs]);

  const borderClass = getStatusBorder(data.status, 'border-emerald-600');
  const badge = STATUS_BADGE[data.status];

  return (
    <div className={`bg-zinc-900 rounded-lg border-2 ${borderClass} ${selected ? 'ring-2 ring-blue-400' : ''} min-w-[280px] shadow-xl`}>
      <div className="px-3 py-1.5 bg-emerald-900/30 rounded-t-md border-b border-zinc-700 flex items-center justify-between group">
        <span className="text-sm font-semibold text-emerald-300">Code</span>
        <div className="flex items-center gap-1.5">
          {badge && <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${badge.cls}`}>{badge.label}</span>}
          {showRerun && (
            <button className="opacity-0 group-hover:opacity-100 text-zinc-400 hover:text-blue-400 text-xs px-1 transition-opacity disabled:opacity-30" onClick={(e) => { e.stopPropagation(); rerunNode(id); }} disabled={isRunning} title="Rerun this node">&#8635;</button>
          )}
          <button className="opacity-0 group-hover:opacity-100 text-zinc-500 hover:text-red-400 text-xs px-1 transition-opacity" onClick={(e) => { e.stopPropagation(); removeNode(id); }} title="Delete node">x</button>
        </div>
      </div>
      {/* Input handles */}
      <div className="relative px-3 pt-2 pb-1">
        <TypedHandle id="a" dataType={DataType.ANY} label="A" handleType="target" position={Position.Left} />
        <span className="text-[10px] text-zinc-500 ml-3">a</span>
      </div>
      <div className="relative px-3 py-1">
        <TypedHandle id="b" dataType={DataType.ANY} label="B" handleType="target" position={Position.Left} />
        <span className="text-[10px] text-zinc-500 ml-3">b</span>
      </div>
      <div className="relative px-3 py-1">
        <TypedHandle id="c" dataType={DataType.ANY} label="C" handleType="target" position={Position.Left} />
        <span className="text-[10px] text-zinc-500 ml-3">c</span>
      </div>
      {/* Code editor */}
      <div className="px-3 py-2">
        <textarea
          className="w-full bg-zinc-950 border border-zinc-700 rounded px-2 py-1.5 text-xs text-green-300 font-mono resize-y min-h-[80px] leading-relaxed"
          value={String(data.inputs.code ?? DEFAULT_CODE)}
          onChange={(e) => handleCodeChange(e.target.value)}
          placeholder="// write your JS here..."
          spellCheck={false}
        />
      </div>
      {/* Error display */}
      {data.error && (
        <div className="px-3 pb-2">
          <div className="text-[10px] text-red-400 bg-red-900/20 rounded px-2 py-1 truncate">
            {data.error}
          </div>
        </div>
      )}
      {/* Output handle */}
      <div className="relative flex items-center justify-end px-3 pb-2">
        <span className="text-xs text-zinc-400 mr-2">result</span>
        <TypedHandle id="result" dataType={DataType.ANY} label="Result" handleType="source" position={Position.Right} />
      </div>
    </div>
  );
}

export const CodeNode = memo(CodeNodeComponent);
