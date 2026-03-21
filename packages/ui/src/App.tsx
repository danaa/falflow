import { ReactFlowProvider } from '@xyflow/react';
import { Sidebar } from './components/Sidebar/Sidebar.js';
import { Canvas } from './components/Canvas.js';
import { Toolbar } from './components/Toolbar/Toolbar.js';
import { ChatPanel } from './components/ChatPanel/ChatPanel.js';
import { useChatStore } from './store/chat-store.js';

export default function App() {
  const chatOpen = useChatStore(s => s.isOpen);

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
