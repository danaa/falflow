import { useEffect, useRef, useState } from 'react';
import { useWorkflowStore } from '../store/workflow-store.js';
import { saveToLocalStorage } from '../utils/autosave.js';

const DEBOUNCE_MS = 1500;

export function useAutosave(): { lastSaved: Date | null } {
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const unsub = useWorkflowStore.subscribe((state) => {
      if (timerRef.current) clearTimeout(timerRef.current);

      // Don't autosave empty canvas
      if (state.nodes.length === 0) return;

      timerRef.current = setTimeout(() => {
        saveToLocalStorage(state.nodes, state.edges, state.currentWorkflowName);
        setLastSaved(new Date());
      }, DEBOUNCE_MS);
    });

    return () => {
      unsub();
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  return { lastSaved };
}
