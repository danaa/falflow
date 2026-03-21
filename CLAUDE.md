# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What is FalFlow

FalFlow is a visual node-based workflow editor for fal.ai AI models. Users drag model nodes onto a canvas, connect typed handles (image, text, audio, etc.), and execute the workflow. It also has a Claude-powered chat panel that can build/modify workflows via natural language.

## Monorepo Structure

npm workspaces monorepo with three packages:

- **`packages/shared`** (`@falflow/shared`) — Shared types and utilities: DataType enum, HandleDefinition, workflow/node/edge types, schema parsing for fal.ai OpenAPI specs, type compatibility checks. Imported by both server and UI.
- **`packages/server`** (`@falflow/server`) — Express 5 API server (port 3001). Routes: `/api/catalog` (model catalog), `/api/execute` (workflow execution via SSE), `/api/claude` (Claude chat agent). Uses `@fal-ai/client` for model execution and `@anthropic-ai/sdk` for Claude integration.
- **`packages/ui`** (`@falflow/ui`) — React + Vite frontend (port 5173). Uses `@xyflow/react` (React Flow) for the node canvas, Zustand for state, Tailwind CSS v4.

## Commands

```bash
npm run dev          # Start both server (tsx watch) and UI (vite) concurrently
npm run dev:server   # Server only
npm run dev:ui       # UI only
npm run build        # Build all packages (shared → server → ui)
npm run build:shared # Build shared only (needed if you change shared types)
```

## Environment

Copy `.env.example` to `.env`. Required: `FAL_KEY`. Optional: `ANTHROPIC_API_KEY` (enables direct API mode for Claude chat instead of spawning CLI).

## Architecture

### Execution Pipeline
1. UI sends nodes + edges to `POST /api/execute`
2. `ExecutorService` performs topological sort to determine execution order
3. `runNode()` dispatches: utility nodes (`util:*`) run locally, fal.ai nodes (`fal:*`) call `fal.subscribe()`
4. Progress streams back to UI via SSE (Server-Sent Events)

### Typed Handle System
Every connection has a `DataType` (IMAGE, VIDEO, AUDIO, TEXT, NUMBER, BOOLEAN, JSON, FILE, ENUM, ARRAY, ANY). Connections are validated via `areTypesCompatible()` in shared. Handle colors are defined in `DATA_TYPE_COLORS`.

### Model Catalog
`CatalogService` (singleton) fetches all fal.ai models from their v1 API, parses OpenAPI schemas into `HandleDefinition[]` for inputs/outputs, and caches to `~/.falflow/catalog-cache.json` (24h TTL).

### Claude Chat Agent
Two modes controlled by `ANTHROPIC_API_KEY` presence:
- **API mode**: Uses `@anthropic-ai/sdk` streaming directly
- **CLI mode**: Spawns `claude` CLI with `--output-format stream-json`

Claude receives a system prompt + model index + workflow state, and returns text + JSON action blocks (`add_node`, `connect_nodes`, `remove_node`, `update_params`). Actions are applied via `applyClaudeActions()` in the workflow store.

### State Management (UI)
Three Zustand stores:
- `workflow-store` — nodes, edges, selection, CRUD operations, Claude action applier
- `catalog-store` — model catalog from server
- `execution-store` — execution state and SSE progress
- `chat-store` — chat panel state

### Node Types
- **fal.ai model nodes** (`fal:*`) — dynamically generated from catalog, rendered by `FalModelNode`
- **Utility nodes** (`util:*`) — TextInput, Number, CombineText, JsonExtract, Switch, Code, ImagePreview, VideoPreview, AudioPreview

### Vite Proxy
The UI dev server proxies `/api` requests to `localhost:3001`, so the server and UI can run on different ports without CORS issues.
