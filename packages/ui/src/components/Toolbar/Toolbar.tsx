import { useState, useEffect, useRef } from 'react';
import { useExecutionStore } from '../../store/execution-store.js';
import { useCatalogStore } from '../../store/catalog-store.js';
import { useChatStore } from '../../store/chat-store.js';
import { useWorkflowStore, type WorkflowSummary } from '../../store/workflow-store.js';
import type { FalFlowNodeData } from '@falflow/shared';
import { useAutosave } from '../../hooks/useAutosave.js';

function SaveDialog({ onClose }: { onClose: () => void }) {
  const { currentWorkflowName, saveWorkflow, setWorkflowName } = useWorkflowStore();
  const [name, setName] = useState(currentWorkflowName);
  const [saving, setSaving] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { inputRef.current?.focus(); }, []);

  const handleSave = async () => {
    if (!name.trim()) return;
    setSaving(true);
    try {
      setWorkflowName(name.trim());
      await saveWorkflow(name.trim());
      onClose();
    } catch {
      alert('Failed to save');
    }
    setSaving(false);
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={onClose}>
      <div className="bg-zinc-900 border border-zinc-700 rounded-lg p-4 w-80 shadow-xl" onClick={e => e.stopPropagation()}>
        <h3 className="text-sm font-semibold text-zinc-100 mb-3">Save Workflow</h3>
        <input
          ref={inputRef}
          value={name}
          onChange={e => setName(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && handleSave()}
          placeholder="Workflow name"
          className="w-full bg-zinc-800 border border-zinc-700 rounded px-3 py-1.5 text-sm text-zinc-100 outline-none focus:border-blue-500 mb-3"
        />
        <div className="flex justify-end gap-2">
          <button onClick={onClose} className="text-xs text-zinc-400 hover:text-zinc-200 px-3 py-1">Cancel</button>
          <button
            onClick={handleSave}
            disabled={saving || !name.trim()}
            className="text-xs bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white px-3 py-1 rounded"
          >
            {saving ? 'Saving...' : 'Save'}
          </button>
        </div>
      </div>
    </div>
  );
}

function LoadDialog({ onClose }: { onClose: () => void }) {
  const { loadWorkflow, deleteWorkflow, listWorkflows } = useWorkflowStore();
  const [workflows, setWorkflows] = useState<WorkflowSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    listWorkflows().then(wfs => { setWorkflows(wfs); setLoading(false); });
  }, [listWorkflows]);

  const handleLoad = async (id: string) => {
    try {
      await loadWorkflow(id);
      onClose();
    } catch {
      alert('Failed to load workflow');
    }
  };

  const handleDelete = async (id: string, name: string) => {
    if (!confirm(`Delete "${name}"?`)) return;
    await deleteWorkflow(id);
    setWorkflows(wfs => wfs.filter(w => w.id !== id));
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50" onClick={onClose}>
      <div className="bg-zinc-900 border border-zinc-700 rounded-lg p-4 w-96 max-h-[70vh] shadow-xl flex flex-col" onClick={e => e.stopPropagation()}>
        <h3 className="text-sm font-semibold text-zinc-100 mb-3">Load Workflow</h3>
        {loading ? (
          <p className="text-xs text-zinc-500 py-4 text-center">Loading...</p>
        ) : workflows.length === 0 ? (
          <p className="text-xs text-zinc-500 py-4 text-center">No saved workflows</p>
        ) : (
          <div className="flex-1 overflow-y-auto space-y-1 min-h-0">
            {workflows.map(wf => (
              <div key={wf.id} className="flex items-center gap-2 p-2 rounded hover:bg-zinc-800 group">
                <button onClick={() => handleLoad(wf.id)} className="flex-1 text-left">
                  <div className="text-sm text-zinc-200">{wf.name}</div>
                  <div className="text-xs text-zinc-500">
                    {wf.nodeCount} nodes · {wf.edgeCount} edges · {new Date(wf.updatedAt).toLocaleDateString()}
                  </div>
                </button>
                <button
                  onClick={() => handleDelete(wf.id, wf.name)}
                  className="text-xs text-zinc-600 hover:text-red-400 opacity-0 group-hover:opacity-100 px-1"
                  title="Delete"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        )}
        <div className="flex justify-end mt-3 pt-2 border-t border-zinc-800">
          <button onClick={onClose} className="text-xs text-zinc-400 hover:text-zinc-200 px-3 py-1">Close</button>
        </div>
      </div>
    </div>
  );
}

export function Toolbar() {
  const { isRunning, execute, cancel } = useExecutionStore();
  const { refreshCatalog, isLoading: catalogLoading, models } = useCatalogStore();
  const { currentWorkflowName, clearCanvas, nodes } = useWorkflowStore();
  const { lastSaved } = useAutosave();

  // Calculate estimated cost from fal nodes on canvas
  const estimatedCost = (() => {
    let total = 0;
    let hasAny = false;
    const modelMap = new Map(models.map(m => [m.endpointId, m]));
    for (const node of nodes) {
      const data = node.data as FalFlowNodeData;
      if (data.nodeTypeId?.startsWith('fal:')) {
        const endpointId = data.nodeTypeId.slice(4);
        const model = modelMap.get(endpointId);
        if (model?.pricing) {
          total += model.pricing.unitPrice;
          hasAny = true;
        }
      }
    }
    return hasAny ? total : null;
  })();
  const [showSave, setShowSave] = useState(false);
  const [showLoad, setShowLoad] = useState(false);

  const handleNew = () => {
    if (nodes.length > 0 && !confirm('Clear the canvas? Unsaved changes will be lost.')) return;
    clearCanvas();
  };

  return (
    <>
      <div className="h-10 bg-zinc-900 border-b border-zinc-800 flex items-center px-3 gap-3">
        <span className="text-sm font-bold text-zinc-100">FalFlow</span>
        <span className="text-zinc-700">|</span>

        <span className="text-xs text-zinc-400 max-w-40 truncate" title={currentWorkflowName}>
          {currentWorkflowName}
        </span>
        {lastSaved && <span className="text-[10px] text-zinc-600">saved</span>}
        <span className="text-zinc-700">|</span>

        <button
          onClick={handleNew}
          className="text-xs text-zinc-400 hover:text-zinc-200 transition-colors"
          title="New workflow"
        >
          New
        </button>
        <button
          onClick={() => setShowSave(true)}
          className="text-xs text-zinc-400 hover:text-zinc-200 transition-colors"
          title="Save workflow"
        >
          Save
        </button>
        <button
          onClick={() => setShowLoad(true)}
          className="text-xs text-zinc-400 hover:text-zinc-200 transition-colors"
          title="Load workflow"
        >
          Load
        </button>

        <span className="text-zinc-700">|</span>

        {!isRunning ? (
          <button
            onClick={execute}
            className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium px-3 py-1 rounded transition-colors"
          >
            <span>▶</span> Run
          </button>
        ) : (
          <button
            onClick={cancel}
            className="flex items-center gap-1.5 bg-red-600 hover:bg-red-500 text-white text-xs font-medium px-3 py-1 rounded transition-colors"
          >
            <span>■</span> Stop
          </button>
        )}

        <button
          onClick={refreshCatalog}
          disabled={catalogLoading}
          className="text-xs text-zinc-400 hover:text-zinc-200 transition-colors disabled:opacity-50"
          title="Refresh model catalog from fal.ai"
        >
          {catalogLoading ? 'Refreshing...' : 'Refresh Models'}
        </button>

        {estimatedCost !== null && (
          <span className="text-xs text-amber-400 font-mono" title="Estimated cost per run (1 call per node)">
            ~${estimatedCost.toFixed(4)}
          </span>
        )}

        <div className="flex-1" />

        {isRunning && (
          <span className="text-xs text-blue-400 animate-pulse">Running workflow...</span>
        )}

        <button
          onClick={() => useChatStore.getState().togglePanel()}
          className="text-xs bg-zinc-800 hover:bg-zinc-700 text-zinc-300 px-3 py-1 rounded border border-zinc-700 transition-colors"
        >
          Claude Agent
        </button>
      </div>

      {showSave && <SaveDialog onClose={() => setShowSave(false)} />}
      {showLoad && <LoadDialog onClose={() => setShowLoad(false)} />}
    </>
  );
}
