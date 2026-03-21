import { useMemo, type DragEvent } from 'react';
import { useCatalogStore } from '../../store/catalog-store.js';
import { ModelCategory } from '@falflow/shared';

const CATEGORIES = Object.values(ModelCategory);

export function ModelBrowser() {
  const { searchQuery, setSearchQuery, selectedCategory, setCategory, categoryCounts, getFilteredModels } = useCatalogStore();
  const filtered = useMemo(() => getFilteredModels(), [getFilteredModels, searchQuery, selectedCategory]);

  const onDragStart = (event: DragEvent, endpointId: string) => {
    event.dataTransfer.setData('application/falflow-model', endpointId);
    event.dataTransfer.effectAllowed = 'move';
  };

  return (
    <div className="px-2 py-2">
      {/* Search */}
      <input
        type="text"
        placeholder="Search models..."
        className="w-full bg-zinc-800 border border-zinc-700 rounded px-2 py-1.5 text-xs text-zinc-200 mb-2"
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
      />

      {/* Category filters */}
      <div className="flex flex-wrap gap-1 mb-2">
        <button
          className={`text-[10px] px-1.5 py-0.5 rounded ${!selectedCategory ? 'bg-blue-600 text-white' : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700'}`}
          onClick={() => setCategory(null)}
        >
          All
        </button>
        {CATEGORIES.map(cat => {
          const count = categoryCounts[cat] ?? 0;
          if (count === 0) return null;
          return (
            <button
              key={cat}
              className={`text-[10px] px-1.5 py-0.5 rounded ${selectedCategory === cat ? 'bg-blue-600 text-white' : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700'}`}
              onClick={() => setCategory(selectedCategory === cat ? null : cat)}
            >
              {cat.replace(' Generation', '').replace(' Editing', ' Edit')} ({count})
            </button>
          );
        })}
      </div>

      {/* Model list */}
      <div className="space-y-1 max-h-[calc(100vh-350px)] overflow-y-auto">
        {filtered.slice(0, 100).map(model => (
          <div
            key={model.endpointId}
            className="bg-zinc-800 rounded px-2 py-1.5 cursor-grab hover:bg-zinc-700 transition-colors"
            draggable
            onDragStart={(e) => onDragStart(e, model.endpointId)}
            title={`${model.endpointId}\n${model.description}`}
          >
            <div className="text-xs text-zinc-200 font-medium truncate">{model.name}</div>
            <div className="text-[10px] text-zinc-500 truncate">{model.endpointId}</div>
          </div>
        ))}
        {filtered.length === 0 && (
          <p className="text-xs text-zinc-500 text-center py-4">No models found</p>
        )}
        {filtered.length > 100 && (
          <p className="text-[10px] text-zinc-500 text-center py-1">
            Showing 100 of {filtered.length} — refine search
          </p>
        )}
      </div>
    </div>
  );
}
