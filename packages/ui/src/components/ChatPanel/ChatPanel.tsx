import { useState, useRef, useEffect, useCallback, type FormEvent } from 'react';
import { toPng } from 'html-to-image';
import { useChatStore, type ChatMessage } from '../../store/chat-store.js';
import { useWorkflowStore } from '../../store/workflow-store.js';
import { useCatalogStore } from '../../store/catalog-store.js';

function buildWorkflowContext(): string {
  const { nodes, edges } = useWorkflowStore.getState();
  if (nodes.length === 0) return '(empty canvas)';

  const nodeDescs = nodes.map(n => {
    const d = n.data as any;
    let desc = `- ${n.id}: ${d.nodeTypeId} "${d.label}" [${d.status}]`;

    // Handle definitions — so agent knows exact handle names and types
    const inHandles = (d.inputDefs || []).map((h: any) => `${h.id}:${h.dataType}${h.required ? '' : '?'}`);
    const outHandles = (d.outputDefs || []).map((h: any) => `${h.id}:${h.dataType}`);
    if (inHandles.length || outHandles.length) {
      desc += `\n    handles: in[${inHandles.join(',')}] out[${outHandles.join(',')}]`;
    }

    // Current input values
    const inputVals = Object.entries(d.inputs || {})
      .filter(([, v]) => v !== undefined && v !== null && v !== '')
      .map(([k, v]) => {
        const s = String(v);
        return `${k}=${s.length > 50 ? s.slice(0, 50) + '...' : s}`;
      });
    if (inputVals.length) desc += `\n    inputs: {${inputVals.join(', ')}}`;

    // Execution outputs — so agent can reference results from completed nodes
    if (d.status === 'COMPLETED' && d.outputs) {
      const outVals = Object.entries(d.outputs)
        .filter(([, v]) => v !== undefined && v !== null)
        .map(([k, v]) => {
          const s = String(v);
          return `${k}=${s.length > 80 ? s.slice(0, 80) + '...' : s}`;
        });
      if (outVals.length) desc += `\n    outputs: {${outVals.join(', ')}}`;
    }

    if (d.status === 'ERROR' && d.error) {
      desc += `\n    ERROR: ${d.error}`;
    }

    return desc;
  });

  const edgeDescs = edges.map(e =>
    `- ${e.source}.${e.sourceHandle} → ${e.target}.${e.targetHandle}`
  );

  return `Nodes:\n${nodeDescs.join('\n')}\n\nConnections:\n${edgeDescs.length ? edgeDescs.join('\n') : '(none)'}`;
}

async function captureCanvas(): Promise<string | undefined> {
  const el = document.querySelector('.react-flow') as HTMLElement | null;
  if (!el) return undefined;
  try {
    const dataUrl = await toPng(el, {
      backgroundColor: '#09090b',
      quality: 0.6,
      pixelRatio: 0.5,
      width: Math.min(el.clientWidth, 1200),
      height: Math.min(el.clientHeight, 800),
    });
    return dataUrl;
  } catch (err) {
    console.warn('Failed to capture canvas:', err);
    return undefined;
  }
}

function MessageBubble({ msg }: { msg: ChatMessage }) {
  const isUser = msg.role === 'user';
  const applyActions = useWorkflowStore(s => s.applyClaudeActions);
  const models = useCatalogStore(s => s.models);
  const isStreaming = !isUser && msg.status !== undefined;

  return (
    <div className={`flex ${isUser ? 'justify-end' : 'justify-start'} mb-3`}>
      <div className={`max-w-[85%] rounded-lg px-3 py-2 text-sm ${
        isUser
          ? 'bg-blue-600 text-white'
          : 'bg-zinc-800 text-zinc-200 border border-zinc-700'
      }`}>
        {/* Live status indicator */}
        {isStreaming && (
          <div className="flex items-center gap-1.5 mb-1">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-pulse" />
            <span className="text-[11px] text-blue-400">{msg.status}</span>
          </div>
        )}
        {/* Message text (show even while streaming) */}
        {msg.text && (
          <p className="whitespace-pre-wrap">{msg.text}</p>
        )}
        {/* Workflow actions */}
        {msg.actions && msg.actions.length > 0 && (
          <div className="mt-2 pt-2 border-t border-zinc-600">
            <div className="text-xs text-zinc-400 mb-1">
              {msg.actions.length} workflow action{msg.actions.length > 1 ? 's' : ''}
            </div>
            <button
              onClick={() => applyActions(msg.actions!, models)}
              className="text-xs bg-green-600 hover:bg-green-500 text-white px-2 py-1 rounded transition-colors"
            >
              Apply to Canvas
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export function ChatPanel() {
  const [input, setInput] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const { messages, isLoading, sendMessage, claudeAvailable, claudeMode, checkStatus, sendScreenshot, toggleScreenshot } = useChatStore();

  useEffect(() => {
    checkStatus();
  }, [checkStatus]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSubmit = useCallback(async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isLoading) return;
    setInput('');

    let screenshot: string | undefined;
    if (sendScreenshot && useWorkflowStore.getState().nodes.length > 0) {
      screenshot = await captureCanvas();
    }

    sendMessage(trimmed, buildWorkflowContext(), screenshot);
  }, [input, isLoading, sendMessage, sendScreenshot]);

  return (
    <div className="w-80 flex flex-col bg-zinc-900 border-l border-zinc-700">
      {/* Header */}
      <div className="px-3 py-2 border-b border-zinc-700 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-zinc-200">Claude Agent</span>
          <span className={`w-2 h-2 rounded-full ${
            claudeAvailable === true ? 'bg-green-500' :
            claudeAvailable === false ? 'bg-red-500' : 'bg-zinc-500'
          }`} />
          {claudeMode && (
            <span className={`text-[9px] px-1 py-0.5 rounded font-mono ${
              claudeMode === 'api'
                ? 'bg-purple-600/30 text-purple-400 border border-purple-600/50'
                : 'bg-zinc-800 text-zinc-400 border border-zinc-700'
            }`}>
              {claudeMode.toUpperCase()}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={toggleScreenshot}
            className={`text-[10px] px-1.5 py-0.5 rounded transition-colors ${
              sendScreenshot
                ? 'bg-blue-600/30 text-blue-400 border border-blue-600/50'
                : 'bg-zinc-800 text-zinc-500 border border-zinc-700'
            }`}
            title={sendScreenshot ? 'Vision ON — Claude sees the canvas' : 'Vision OFF — text only'}
          >
            {sendScreenshot ? 'Vision ON' : 'Vision OFF'}
          </button>
          <button
            onClick={() => useChatStore.getState().clearMessages()}
            className="text-xs text-zinc-500 hover:text-zinc-300 transition-colors"
          >
            Clear
          </button>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-3">
        {messages.length === 0 && (
          <div className="text-center text-zinc-500 text-xs mt-8">
            <p className="mb-2">Ask Claude to build workflows</p>
            <p className="text-zinc-600">e.g. "Build me a text to image pipeline"</p>
            {sendScreenshot && (
              <p className="text-blue-500/60 mt-2">Vision enabled — Claude can see your canvas</p>
            )}
          </div>
        )}
        {messages.map(msg => (
          <MessageBubble key={msg.id} msg={msg} />
        ))}
        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <form onSubmit={handleSubmit} className="p-2 border-t border-zinc-700">
        <div className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={claudeAvailable === false ? 'Claude CLI not found' : 'Ask Claude...'}
            disabled={isLoading || claudeAvailable === false}
            className="flex-1 bg-zinc-800 border border-zinc-700 rounded px-2 py-1.5 text-sm text-zinc-200 placeholder-zinc-500 focus:outline-none focus:border-blue-500 disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={isLoading || !input.trim() || claudeAvailable === false}
            className="bg-blue-600 hover:bg-blue-500 disabled:bg-zinc-700 disabled:text-zinc-500 text-white text-sm px-3 py-1.5 rounded transition-colors"
          >
            Send
          </button>
        </div>
      </form>
    </div>
  );
}
