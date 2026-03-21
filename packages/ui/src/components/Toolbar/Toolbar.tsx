import { useExecutionStore } from '../../store/execution-store.js';
import { useCatalogStore } from '../../store/catalog-store.js';
import { useChatStore } from '../../store/chat-store.js';

export function Toolbar() {
  const { isRunning, execute, cancel } = useExecutionStore();
  const { refreshCatalog, isLoading: catalogLoading } = useCatalogStore();

  return (
    <div className="h-10 bg-zinc-900 border-b border-zinc-800 flex items-center px-3 gap-3">
      <span className="text-sm font-bold text-zinc-100">FalFlow</span>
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
  );
}
