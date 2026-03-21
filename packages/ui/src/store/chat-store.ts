import { create } from 'zustand';
import type { WorkflowAction } from './workflow-store.js';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  actions?: WorkflowAction[];
  status?: string; // live status like "Thinking...", "Writing response..."
  timestamp: number;
}

interface ChatState {
  messages: ChatMessage[];
  isLoading: boolean;
  isOpen: boolean;
  claudeAvailable: boolean | null;
  claudeMode: 'cli' | 'api' | null;
  sendScreenshot: boolean;

  sendMessage: (message: string, workflowContext: string, screenshot?: string) => Promise<void>;
  checkStatus: () => Promise<void>;
  togglePanel: () => void;
  toggleScreenshot: () => void;
  clearMessages: () => void;
}

let msgId = 0;

export const useChatStore = create<ChatState>((set, get) => ({
  messages: [],
  isLoading: false,
  isOpen: false,
  claudeAvailable: null,
  claudeMode: null,
  sendScreenshot: false,

  sendMessage: async (message, workflowContext, screenshot) => {
    const userMsg: ChatMessage = {
      id: `msg_${++msgId}`,
      role: 'user',
      text: message,
      timestamp: Date.now(),
    };

    const assistantId = `msg_${++msgId}`;
    const assistantMsg: ChatMessage = {
      id: assistantId,
      role: 'assistant',
      text: '',
      status: 'Connecting...',
      timestamp: Date.now(),
    };

    set((s) => ({
      messages: [...s.messages, userMsg, assistantMsg],
      isLoading: true,
    }));

    try {
      const body: Record<string, string | undefined> = { message, workflowContext };
      if (screenshot) body.screenshot = screenshot;

      const res = await fetch('/api/claude', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
        throw new Error(err.error || `HTTP ${res.status}`);
      }

      // Read SSE stream
      const reader = res.body!.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let streamedText = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });

        // Parse SSE events (format: "data: {...}\n\n")
        const parts = buffer.split('\n\n');
        buffer = parts.pop() || '';

        for (const part of parts) {
          const line = part.trim();
          if (!line.startsWith('data: ')) continue;

          try {
            const event = JSON.parse(line.slice(6));

            if (event.type === 'status') {
              // Update status on the assistant message
              updateMessage(assistantId, { status: event.data });
            } else if (event.type === 'text') {
              // Append text chunk
              streamedText += event.data;
              updateMessage(assistantId, { text: streamedText, status: 'Writing...' });
            } else if (event.type === 'done') {
              // Final result
              const result = JSON.parse(event.data);
              updateMessage(assistantId, {
                text: result.text,
                actions: result.workflowActions?.length ? result.workflowActions : undefined,
                status: undefined,
              });
              set({ isLoading: false });
              return;
            } else if (event.type === 'error') {
              updateMessage(assistantId, {
                text: `Error: ${event.data}`,
                status: undefined,
              });
              set({ isLoading: false });
              return;
            }
          } catch {
            // Skip malformed events
          }
        }
      }

      // Stream ended without a 'done' event — use whatever text we got
      if (streamedText) {
        updateMessage(assistantId, { text: streamedText, status: undefined });
      } else {
        updateMessage(assistantId, { text: 'No response received.', status: undefined });
      }
      set({ isLoading: false });
    } catch (err: any) {
      updateMessage(assistantId, {
        text: `Error: ${err.message}`,
        status: undefined,
      });
      set({ isLoading: false });
    }
  },

  checkStatus: async () => {
    try {
      const res = await fetch('/api/claude/status');
      const data = await res.json();
      set({ claudeAvailable: data.available, claudeMode: data.mode ?? null });
    } catch {
      set({ claudeAvailable: false, claudeMode: null });
    }
  },

  togglePanel: () => set((s) => ({ isOpen: !s.isOpen })),
  toggleScreenshot: () => set((s) => ({ sendScreenshot: !s.sendScreenshot })),
  clearMessages: () => set({ messages: [] }),
}));

// Helper to update a specific message by id
function updateMessage(id: string, updates: Partial<ChatMessage>) {
  useChatStore.setState((s) => ({
    messages: s.messages.map((m) =>
      m.id === id ? { ...m, ...updates } : m
    ),
  }));
}
