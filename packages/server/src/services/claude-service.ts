import { spawn, execSync, type ChildProcess } from 'child_process';
import { existsSync, writeFileSync, readFileSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { tmpdir } from 'os';
import { fileURLToPath } from 'url';
import { EventEmitter } from 'events';
import Anthropic from '@anthropic-ai/sdk';
import { CatalogService } from './catalog-service.js';

const __dirname = dirname(fileURLToPath(import.meta.url));

// ── Paths ──────────────────────────────────────────────────────────────────
const SAFE_DIR = join(tmpdir(), 'falflow');
mkdirSync(SAFE_DIR, { recursive: true });

const MCP_DIR = join(__dirname, '..', 'mcp');
const SYSTEM_PROMPT_FILE = join(MCP_DIR, 'system-prompt.txt');
const BASE_SYSTEM_PROMPT = readFileSync(SYSTEM_PROMPT_FILE, 'utf-8');

// ── Active process tracking ───────────────────────────────────────────────
let activeProc: ChildProcess | null = null;
let activeAbort: AbortController | null = null;

function killActive() {
  if (activeProc) {
    try {
      // Kill the entire process tree (claude + MCP child processes)
      if (activeProc.pid) {
        try {
          process.kill(-activeProc.pid, 'SIGTERM');
        } catch {
          activeProc.kill('SIGTERM');
        }
      } else {
        activeProc.kill('SIGTERM');
      }
    } catch { /* already dead */ }
    activeProc = null;
  }
  if (activeAbort) {
    activeAbort.abort();
    activeAbort = null;
  }
}

// ── Mode detection ─────────────────────────────────────────────────────────
export type ClaudeMode = 'api' | 'cli';

function detectMode(): ClaudeMode {
  if (process.env.ANTHROPIC_API_KEY) return 'api';
  return 'cli';
}

function findClaudePath(): string {
  const home = process.env.USERPROFILE || process.env.HOME || '';
  const candidates = [
    join(home, '.local', 'bin', 'claude.cmd'),
    join(home, '.local', 'bin', 'claude'),
    join(home, 'AppData', 'Local', 'Programs', 'claude-code', 'claude.exe'),
  ];
  for (const c of candidates) {
    if (existsSync(c)) return c;
  }
  try {
    const result = execSync('where claude 2>NUL || which claude 2>/dev/null', { encoding: 'utf-8' }).trim();
    if (result) return result.split('\n')[0].trim();
  } catch {}
  return 'claude';
}

const CLAUDE_PATH = findClaudePath();
const MODE = detectMode();
console.log(`[Claude Service] Mode: ${MODE}${MODE === 'cli' ? ` | CLI at: ${CLAUDE_PATH}` : ' | Using Anthropic API'}`);

// ── System prompt builder (API mode — replace MCP references) ─────────────
function buildApiSystemPrompt(): string {
  let prompt = BASE_SYSTEM_PROMPT;

  // Replace MCP section with API-mode instructions
  prompt = prompt.replace(
    /<!-- MCP_SECTION_START -->[\s\S]*?<!-- MCP_SECTION_END -->/,
    `Refer to the MODEL INDEX below for available fal.ai models and their exact input/output handles.
- nodeTypeId format: "fal:<endpoint_id>" (e.g. "fal:fal-ai/flux/dev").
- Use ONLY models and handle names from the MODEL INDEX — NEVER guess.`
  );

  // Replace MCP rule 1
  prompt = prompt.replace(
    /<!-- MCP_RULE_START -->[\s\S]*?<!-- MCP_RULE_END -->/,
    'Use ONLY models and handle names from the MODEL INDEX below. NEVER guess endpoint IDs or handles.'
  );

  return prompt + buildModelIndex();
}

// ── Model index builder (API mode only) ──────────────────────────────────
function buildModelIndex(): string {
  const catalog = CatalogService.getInstance().getCatalog();
  if (!catalog || catalog.models.length === 0) return '\n(No models loaded yet)';

  const byCategory = new Map<string, typeof catalog.models>();
  for (const m of catalog.models) {
    if (!byCategory.has(m.category)) byCategory.set(m.category, []);
    byCategory.get(m.category)!.push(m);
  }

  let idx = `\n\nMODEL INDEX (${catalog.models.length} total, top 25 per category):`;
  for (const [cat, models] of byCategory) {
    const top = models.slice(0, 25);
    idx += `\n\n${cat} (${models.length} models):`;
    for (const m of top) {
      const inputs = m.parsedInputs.map(i => {
        let s = `${i.id}:${i.dataType}${i.required ? '' : '?'}`;
        if (i.defaultValue !== undefined) s += `=${JSON.stringify(i.defaultValue)}`;
        if (i.enumValues?.length) s += `[${i.enumValues.join('|')}]`;
        if (i.min !== undefined || i.max !== undefined) {
          s += `(${i.min ?? ''}..${i.max ?? ''})`;
        }
        return s;
      });
      const outputs = m.parsedOutputs.map(o => `${o.id}:${o.dataType}`);
      idx += `\n  - fal:${m.endpointId} "${m.name}"`;
      idx += `\n    in: [${inputs.join(', ')}]`;
      idx += `\n    out: [${outputs.join(', ')}]`;
    }
  }
  return idx;
}

// ── Types ──────────────────────────────────────────────────────────────────
export interface WorkflowAction {
  type: 'add_node' | 'remove_node' | 'connect_nodes' | 'disconnect_nodes' | 'update_params' | 'build_workflow';
  payload: Record<string, unknown>;
}

// SSE event types
export interface StreamEvent {
  type: 'status' | 'text' | 'done' | 'error';
  data: string;
}

// ── Build user prompt ──────────────────────────────────────────────────────
function buildUserPrompt(message: string, workflowContext: string, screenshotPath?: string): string {
  let prompt = `CURRENT WORKFLOW STATE:\n${workflowContext || '(empty canvas)'}`;
  if (screenshotPath) {
    prompt += `\n\nCANVAS SCREENSHOT saved at: ${screenshotPath}\nUse the Read tool to view it.`;
  }
  prompt += `\n\nUSER MESSAGE: ${message}`;
  return prompt;
}

// ── Streaming API mode ─────────────────────────────────────────────────────
function streamClaudeApi(
  message: string,
  workflowContext: string,
  screenshot?: string
): EventEmitter {
  const emitter = new EventEmitter();
  const abort = new AbortController();
  activeAbort = abort;

  (async () => {
    try {
      const anthropic = new Anthropic();
      // API mode: replace MCP references with model index
      const fullSystemPrompt = buildApiSystemPrompt();
      const userPrompt = buildUserPrompt(message, workflowContext);

      const content: Anthropic.MessageCreateParams['messages'][0]['content'] = [];
      if (screenshot) {
        const base64Data = screenshot.replace(/^data:image\/\w+;base64,/, '');
        content.push({
          type: 'image',
          source: { type: 'base64', media_type: 'image/png', data: base64Data },
        });
      }
      content.push({ type: 'text', text: userPrompt });

      emitter.emit('event', { type: 'status', data: 'Connecting to Claude API...' });

      const stream = anthropic.messages.stream({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 16384,
        system: fullSystemPrompt,
        messages: [{ role: 'user', content }],
      });

      // Abort on cancel
      abort.signal.addEventListener('abort', () => {
        stream.abort();
      });

      let fullText = '';
      let sentStatus = false;

      stream.on('text', (chunk) => {
        if (abort.signal.aborted) return;
        if (!sentStatus) {
          emitter.emit('event', { type: 'status', data: 'Writing response...' });
          sentStatus = true;
        }
        fullText += chunk;
        emitter.emit('event', { type: 'text', data: chunk });
      });

      stream.on('end', () => {
        if (abort.signal.aborted) return;
        const actions = extractActions(fullText);
        const cleanedText = cleanText(fullText);
        emitter.emit('event', {
          type: 'done',
          data: JSON.stringify({ text: cleanedText, workflowActions: actions }),
        });
        activeAbort = null;
      });

      stream.on('error', (err: Error) => {
        if (abort.signal.aborted) return;
        emitter.emit('event', { type: 'error', data: err.message });
        activeAbort = null;
      });
    } catch (err: any) {
      if (!abort.signal.aborted) {
        emitter.emit('event', { type: 'error', data: err.message });
      }
      activeAbort = null;
    }
  })();

  return emitter;
}

// ── Streaming CLI mode ─────────────────────────────────────────────────────
function streamClaudeCli(
  message: string,
  workflowContext: string,
  screenshot?: string
): EventEmitter {
  const emitter = new EventEmitter();
  const safePromptFile = join(SAFE_DIR, 'system-prompt-full.txt');
  writeFileSync(safePromptFile, BASE_SYSTEM_PROMPT);

  let screenshotPath = '';
  if (screenshot) {
    screenshotPath = join(SAFE_DIR, `canvas-${Date.now()}.png`);
    const data = screenshot.replace(/^data:image\/\w+;base64,/, '');
    writeFileSync(screenshotPath, Buffer.from(data, 'base64'));
  }

  const userPrompt = buildUserPrompt(message, workflowContext, screenshotPath);

  // Generate MCP config with FAL_KEY from env (template has __FAL_KEY__ placeholder)
  const mcpTemplate = readFileSync(join(MCP_DIR, 'mcp-config.json'), 'utf-8');
  const mcpConfigFile = join(SAFE_DIR, 'mcp-config.json');
  writeFileSync(mcpConfigFile, mcpTemplate.replace('__FAL_KEY__', process.env.FAL_KEY || ''));

  // Use stream-json to get real-time events from CLI
  const args = [
    '-p',
    '--verbose',
    '--model', 'sonnet',
    '--output-format', 'stream-json',
    '--append-system-prompt-file', safePromptFile,
    '--strict-mcp-config',
    '--mcp-config', mcpConfigFile,
  ];

  if (screenshotPath) {
    args.push('--allowedTools', 'Read,mcp__fal-ai__*');
  } else {
    args.push('--allowedTools', 'mcp__fal-ai__*');
  }

  // Defer so the caller can attach listeners before this fires
  process.nextTick(() => {
    emitter.emit('event', { type: 'status', data: 'Starting Claude CLI...' });
  });

  const proc = spawn(CLAUDE_PATH, args, {
    shell: false,
    cwd: SAFE_DIR, // Isolate from project directory so agent can't see source code
    env: { ...process.env },
    // Create a process group so we can kill the whole tree
    detached: false,
  });

  // Emit status when the process spawns successfully
  proc.on('spawn', () => {
    emitter.emit('event', { type: 'status', data: 'Claude CLI started, initializing...' });
  });

  // Track the active process so we can kill it later
  activeProc = proc;

  // Write prompt to stdin and close — CLI reads from stdin with -p flag
  proc.stdin!.write(userPrompt);
  proc.stdin!.end();

  let fullText = '';
  let buffer = '';
  let sentWriting = false;
  let receivedOutput = false;

  // Warn the user if no output after 15 seconds (e.g. MCP server slow to connect)
  const initialTimeout = setTimeout(() => {
    if (!receivedOutput) {
      emitter.emit('event', { type: 'status', data: 'Still waiting for Claude CLI...' });
    }
  }, 15000);

  proc.stdout.on('data', (chunk: Buffer) => {
    receivedOutput = true;
    clearTimeout(initialTimeout);
    const chunkStr = chunk.toString();
    // Debug: console.log(`[Claude CLI stdout] ${chunkStr.length} chars`);
    buffer += chunkStr;

    // stream-json outputs one JSON object per line
    const lines = buffer.split('\n');
    buffer = lines.pop() || ''; // keep incomplete line in buffer

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;

      try {
        const event = JSON.parse(trimmed);

        // Handle different stream-json event types
        if (event.type === 'assistant' && event.message) {
          emitter.emit('event', { type: 'status', data: 'Thinking...' });
        } else if (event.type === 'content_block_start') {
          if (event.content_block?.type === 'thinking') {
            emitter.emit('event', { type: 'status', data: 'Thinking...' });
          } else if (event.content_block?.type === 'text') {
            emitter.emit('event', { type: 'status', data: 'Writing response...' });
          } else if (event.content_block?.type === 'tool_use') {
            const toolName = event.content_block?.name || 'tool';
            emitter.emit('event', { type: 'status', data: `Using ${toolName}...` });
          }
        } else if (event.type === 'content_block_delta') {
          if (event.delta?.type === 'text_delta' && event.delta.text) {
            if (!sentWriting) {
              emitter.emit('event', { type: 'status', data: 'Writing response...' });
              sentWriting = true;
            }
            fullText += event.delta.text;
            emitter.emit('event', { type: 'text', data: event.delta.text });
          }
        } else if (event.type === 'result') {
          // Final result from CLI — use this as the authoritative text
          const resultText = event.result ?? fullText;
          const actions = extractActions(resultText);
          emitter.emit('event', {
            type: 'done',
            data: JSON.stringify({ text: cleanText(resultText), workflowActions: actions }),
          });
          activeProc = null;
          return; // done
        }
      } catch {
        // Not valid JSON line — ignore
      }
    }
  });

  proc.stderr.on('data', (data: Buffer) => {
    const msg = data.toString().trim();
    if (msg) {
      console.error('[Claude CLI stderr]', msg);
      // Forward any stderr to UI as status so user can see what's happening
      emitter.emit('event', { type: 'status', data: `CLI: ${msg.slice(0, 100)}` });
    }
  });

  proc.on('close', (code, signal) => {
    // Debug: console.log(`[Claude CLI] closed code=${code} signal=${signal} buffer=${buffer.length}`);
    // Clear active process reference
    if (activeProc === proc) activeProc = null;

    // Process any remaining buffer
    if (buffer.trim()) {
      try {
        const event = JSON.parse(buffer.trim());
        if (event.type === 'result') {
          const resultText = event.result ?? fullText;
          const actions = extractActions(resultText);
          emitter.emit('event', {
            type: 'done',
            data: JSON.stringify({ text: cleanText(resultText), workflowActions: actions }),
          });
          return;
        }
      } catch {}
    }

    // If we got text but no 'result' event, still finish with what we have
    if (fullText) {
      const actions = extractActions(fullText);
      emitter.emit('event', {
        type: 'done',
        data: JSON.stringify({ text: cleanText(fullText), workflowActions: actions }),
      });
    } else if (code !== 0) {
      emitter.emit('event', { type: 'error', data: `Claude CLI exited with code ${code}` });
    }
  });

  proc.on('error', (err) => {
    if (activeProc === proc) activeProc = null;
    emitter.emit('event', { type: 'error', data: `Failed to spawn claude CLI: ${err.message}` });
  });

  // 5 minute timeout
  const timeout = setTimeout(() => {
    if (activeProc === proc) {
      killActive();
      emitter.emit('event', { type: 'error', data: 'Claude CLI timed out after 5 minutes' });
    }
  }, 300000);

  // Clean up timeouts when process exits
  proc.on('close', () => {
    clearTimeout(timeout);
    clearTimeout(initialTimeout);
  });

  return emitter;
}

// ── Public API ─────────────────────────────────────────────────────────────
export function streamClaude(
  message: string,
  workflowContext: string,
  screenshot?: string
): EventEmitter {
  // Kill any previous active process before starting a new one
  killActive();

  if (MODE === 'api') {
    return streamClaudeApi(message, workflowContext, screenshot);
  }
  return streamClaudeCli(message, workflowContext, screenshot);
}

export function cancelClaude(): void {
  killActive();
}

export function getClaudeMode(): ClaudeMode {
  return MODE;
}

export function isClaudeAvailable(): boolean {
  if (MODE === 'api') return true;
  try {
    execSync(`"${CLAUDE_PATH}" --version`, { stdio: 'pipe', timeout: 5000 });
    return true;
  } catch {
    return false;
  }
}

// ── Helpers ────────────────────────────────────────────────────────────────
function extractActions(text: string): WorkflowAction[] {
  const allMatches = [...text.matchAll(/```json\s*([\s\S]*?)```/g)];
  if (allMatches.length === 0) return [];

  const allActions: WorkflowAction[] = [];
  for (const match of allMatches) {
    try {
      const parsed = JSON.parse(match[1]);
      if (parsed.actions && Array.isArray(parsed.actions)) {
        allActions.push(...(parsed.actions as WorkflowAction[]));
      }
    } catch { /* skip unparseable blocks */ }
  }
  return allActions;
}

function cleanText(text: string): string {
  return text.replace(/```json[\s\S]*?```/g, '').trim();
}
