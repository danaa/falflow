import { useEffect } from 'react';
import { useCatalogStore } from '../../store/catalog-store.js';
import { ModelBrowser } from './ModelBrowser.js';
import { NodePalette } from './NodePalette.js';

export function Sidebar() {
  const { isLoading, fetchCatalog, lastFetched } = useCatalogStore();

  useEffect(() => {
    fetchCatalog();
  }, [fetchCatalog]);

  return (
    <div className="w-60 bg-zinc-900 border-r border-zinc-800 flex flex-col h-full overflow-hidden">
      <div className="px-3 py-2 border-b border-zinc-800">
        <h1 className="text-sm font-bold text-zinc-100">FalFlow</h1>
        <p className="text-[10px] text-zinc-500">
          {isLoading ? 'Loading models...' : lastFetched ? `${useCatalogStore.getState().models.length} models` : 'No models loaded'}
        </p>
      </div>

      <div className="flex-1 overflow-y-auto">
        <ModelBrowser />
        <NodePalette />
      </div>
    </div>
  );
}
