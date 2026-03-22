import { useEffect } from 'react';
import { ReactFlowProvider } from '@xyflow/react';
import { Sidebar } from './components/Sidebar/Sidebar.js';
import { Canvas } from './components/Canvas.js';
import { Toolbar } from './components/Toolbar/Toolbar.js';
import { ChatPanel } from './components/ChatPanel/ChatPanel.js';
import { useChatStore } from './store/chat-store.js';
import { useWorkflowStore } from './store/workflow-store.js';
import { loadFromLocalStorage } from './utils/autosave.js';

export default function App() {
  const chatOpen = useChatStore(s => s.isOpen);

  // Restore autosaved workflow on mount
  useEffect(() => {
    const { nodes, restoreFromAutosave } = useWorkflowStore.getState();
    if (nodes.length === 0) {
      const saved = loadFromLocalStorage();
      if (saved && saved.nodes.length > 0) {
        restoreFromAutosave(saved.nodes, saved.edges, saved.workflowName);
      }
    }
  }, []);

  return (
    <ReactFlowProvider>
      <div className="h-screen flex flex-col bg-zinc-950 text-zinc-100">
        <Toolbar />
        <div className="flex-1 flex overflow-hidden">
          <Sidebar />
          <Canvas />
          {chatOpen && <ChatPanel />}
        </div>
      </div>
    </ReactFlowProvider>
  );
}
