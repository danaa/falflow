import { create } from 'zustand';
import type { FalModelDefinition, ModelCatalog } from '@falflow/shared';
import { ModelCategory } from '@falflow/shared';

interface CatalogState {
  models: FalModelDefinition[];
  categoryCounts: Record<string, number>;
  isLoading: boolean;
  lastFetched: string | null;
  searchQuery: string;
  selectedCategory: ModelCategory | null;

  fetchCatalog: () => Promise<void>;
  refreshCatalog: () => Promise<void>;
  setSearchQuery: (q: string) => void;
  setCategory: (c: ModelCategory | null) => void;
  getFilteredModels: () => FalModelDefinition[];
}

export const useCatalogStore = create<CatalogState>((set, get) => ({
  models: [],
  categoryCounts: {},
  isLoading: false,
  lastFetched: null,
  searchQuery: '',
  selectedCategory: null,

  fetchCatalog: async () => {
    set({ isLoading: true });
    try {
      const res = await fetch('/api/catalog');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const catalog: ModelCatalog = await res.json();
      set({
        models: catalog.models,
        categoryCounts: catalog.categoryCounts,
        lastFetched: catalog.fetchedAt,
        isLoading: false,
      });
    } catch (err) {
      console.error('Failed to fetch catalog:', err);
      set({ isLoading: false });
    }
  },

  refreshCatalog: async () => {
    set({ isLoading: true });
    try {
      await fetch('/api/catalog/refresh', { method: 'POST' });
      await get().fetchCatalog();
    } catch (err) {
      console.error('Failed to refresh catalog:', err);
      set({ isLoading: false });
    }
  },

  setSearchQuery: (q) => set({ searchQuery: q }),
  setCategory: (c) => set({ selectedCategory: c }),

  getFilteredModels: () => {
    const { models, searchQuery, selectedCategory } = get();
    let filtered = models;

    if (selectedCategory) {
      filtered = filtered.filter(m => m.category === selectedCategory);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      filtered = filtered.filter(m =>
        m.name.toLowerCase().includes(q) ||
        m.endpointId.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q) ||
        m.tags.some(t => t.toLowerCase().includes(q))
      );
    }

    return filtered;
  },
}));
