import { create } from 'zustand';
import {
  applyNodeChanges,
  applyEdgeChanges,
  type Node,
  type Edge,
  type NodeChange,
  type EdgeChange,
  type Connection,
} from '@xyflow/react';
import { NodeStatus, DataType, areTypesCompatible, type FalFlowNodeData, type HandleDefinition, type FalModelDefinition, type Workflow } from '@falflow/shared';
import { clearAutosave } from '../utils/autosave.js';

// Utility node definitions for Claude action applier
const UTILITY_DEFS: Record<string, { label: string; inputDefs: HandleDefinition[]; outputDefs: HandleDefinition[] }> = {
  'util:text-input': {
    label: 'Text Input',
    inputDefs: [],
    outputDefs: [{ id: 'text', label: 'Text', dataType: DataType.TEXT, required: true }],
  },
  'util:number': {
    label: 'Number',
    inputDefs: [],
    outputDefs: [{ id: 'value', label: 'Value', dataType: DataType.NUMBER, required: true }],
  },
  'util:image-preview': {
    label: 'Image Preview',
    inputDefs: [{ id: 'image', label: 'Image', dataType: DataType.IMAGE, required: true }],
    outputDefs: [],
  },
  'util:video-preview': {
    label: 'Video Preview',
    inputDefs: [{ id: 'video', label: 'Video', dataType: DataType.VIDEO, required: true }],
    outputDefs: [],
  },
  'util:audio-preview': {
    label: 'Audio Preview',
    inputDefs: [{ id: 'audio', label: 'Audio', dataType: DataType.AUDIO, required: true }],
    outputDefs: [],
  },
  'util:combine-text': {
    label: 'Combine Text',
    inputDefs: [
      { id: 'a', label: 'A', dataType: DataType.TEXT, required: false },
      { id: 'b', label: 'B', dataType: DataType.TEXT, required: false },
    ],
    outputDefs: [{ id: 'result', label: 'Result', dataType: DataType.TEXT, required: true }],
  },
  'util:json-extract': {
    label: 'JSON Extract',
    inputDefs: [
      { id: 'input', label: 'Input', dataType: DataType.JSON, required: true },
    ],
    outputDefs: [{ id: 'value', label: 'Value', dataType: DataType.ANY, required: true }],
  },
  'util:switch': {
    label: 'Switch',
    inputDefs: [
      { id: 'condition', label: 'Condition', dataType: DataType.BOOLEAN, required: true },
      { id: 'a', label: 'If True', dataType: DataType.ANY, required: false },
      { id: 'b', label: 'If False', dataType: DataType.ANY, required: false },
    ],
    outputDefs: [{ id: 'result', label: 'Result', dataType: DataType.ANY, required: true }],
  },
  'util:code': {
    label: 'Code',
    inputDefs: [
      { id: 'a', label: 'A', dataType: DataType.ANY, required: false },
      { id: 'b', label: 'B', dataType: DataType.ANY, required: false },
      { id: 'c', label: 'C', dataType: DataType.ANY, required: false },
    ],
    outputDefs: [{ id: 'result', label: 'Result', dataType: DataType.ANY, required: true }],
  },
  'util:image-resize': {
    label: 'Image Resize',
    inputDefs: [{ id: 'image', label: 'Image', dataType: DataType.IMAGE, required: true }],
    outputDefs: [{ id: 'image', label: 'Image', dataType: DataType.IMAGE, required: true }],
  },
  'util:image-crop': {
    label: 'Image Crop',
    inputDefs: [{ id: 'image', label: 'Image', dataType: DataType.IMAGE, required: true }],
    outputDefs: [{ id: 'image', label: 'Image', dataType: DataType.IMAGE, required: true }],
  },
  'util:image-overlay': {
    label: 'Image Overlay',
    inputDefs: [
      { id: 'base', label: 'Base', dataType: DataType.IMAGE, required: true },
      { id: 'overlay', label: 'Overlay', dataType: DataType.IMAGE, required: true },
    ],
    outputDefs: [{ id: 'image', label: 'Image', dataType: DataType.IMAGE, required: true }],
  },
  'util:image-effects': {
    label: 'Image Effects',
    inputDefs: [{ id: 'image', label: 'Image', dataType: DataType.IMAGE, required: true }],
    outputDefs: [{ id: 'image', label: 'Image', dataType: DataType.IMAGE, required: true }],
  },
  'util:image-format': {
    label: 'Image Format',
    inputDefs: [{ id: 'image', label: 'Image', dataType: DataType.IMAGE, required: true }],
    outputDefs: [{ id: 'image', label: 'Image', dataType: DataType.IMAGE, required: true }],
  },
  'util:image-grid-split': {
    label: 'Grid Split',
    inputDefs: [{ id: 'image', label: 'Image', dataType: DataType.IMAGE, required: true }],
    outputDefs: [{ id: 'images', label: 'Images', dataType: DataType.IMAGE, required: true }],
  },
};

type AppNode = Node<FalFlowNodeData>;
type AppEdge = Edge;

let nodeIdCounter = 0;
function nextNodeId(): string {
  return `node_${++nodeIdCounter}`;
}

let edgeIdCounter = 0;
function nextEdgeId(): string {
  return `edge_${++edgeIdCounter}`;
}

export interface WorkflowAction {
  type: 'add_node' | 'remove_node' | 'connect_nodes' | 'disconnect_nodes' | 'update_params' | 'build_workflow';
  payload: Record<string, unknown>;
}

export interface WorkflowSummary {
  id: string;
  name: string;
  description: string;
  nodeCount: number;
  edgeCount: number;
  updatedAt: string;
  createdAt: string;
}

interface WorkflowState {
  nodes: AppNode[];
  edges: AppEdge[];
  selectedNodeId: string | null;
  currentWorkflowId: string | null;
  currentWorkflowName: string;

  onNodesChange: (changes: NodeChange<AppNode>[]) => void;
  onEdgesChange: (changes: EdgeChange<AppEdge>[]) => void;
  onConnect: (connection: Connection) => void;

  addFalNode: (model: FalModelDefinition, position: { x: number; y: number }) => string;
  addUtilityNode: (typeId: string, label: string, inputDefs: HandleDefinition[], outputDefs: HandleDefinition[], position: { x: number; y: number }) => string;
  removeNode: (nodeId: string) => void;
  updateNodeInputs: (nodeId: string, inputs: Record<string, unknown>) => void;
  updateNodeStatus: (nodeId: string, status: NodeStatus, outputs?: Record<string, unknown>, error?: string) => void;
  resetAllNodeStatus: () => void;
  selectNode: (nodeId: string | null) => void;
  getSelectedNode: () => AppNode | undefined;
  applyClaudeActions: (actions: WorkflowAction[], models: FalModelDefinition[]) => void;

  // Save/Load
  saveWorkflow: (name?: string) => Promise<void>;
  loadWorkflow: (id: string) => Promise<void>;
  listWorkflows: () => Promise<WorkflowSummary[]>;
  deleteWorkflow: (id: string) => Promise<void>;
  clearCanvas: () => void;
  setWorkflowName: (name: string) => void;
  restoreFromAutosave: (nodes: AppNode[], edges: AppEdge[], workflowName: string) => void;
}

export const useWorkflowStore = create<WorkflowState>((set, get) => ({
  nodes: [],
  edges: [],
  selectedNodeId: null,
  currentWorkflowId: null,
  currentWorkflowName: 'Untitled Workflow',

  onNodesChange: (changes) => {
    set((state) => ({
      nodes: applyNodeChanges(changes, state.nodes),
    }));
  },

  onEdgesChange: (changes) => {
    set((state) => ({
      edges: applyEdgeChanges(changes, state.edges),
    }));
  },

  onConnect: (connection) => {
    if (!connection.source || !connection.target) return;

    const { nodes } = get();
    const sourceNode = nodes.find(n => n.id === connection.source);
    const targetNode = nodes.find(n => n.id === connection.target);
    if (!sourceNode || !targetNode) return;

    const sourceData = sourceNode.data as FalFlowNodeData;
    const targetData = targetNode.data as FalFlowNodeData;

    const sourceHandle = sourceData.outputDefs.find(h => h.id === connection.sourceHandle);
    const targetHandle = targetData.inputDefs.find(h => h.id === connection.targetHandle);

    if (sourceHandle && targetHandle && !areTypesCompatible(sourceHandle.dataType, targetHandle.dataType)) {
      return;
    }

    const edge: AppEdge = {
      id: nextEdgeId(),
      source: connection.source,
      target: connection.target,
      sourceHandle: connection.sourceHandle ?? undefined,
      targetHandle: connection.targetHandle ?? undefined,
    };

    set((state) => ({ edges: [...state.edges, edge] }));
  },

  addFalNode: (model, position) => {
    const id = nextNodeId();
    const defaults: Record<string, unknown> = {};
    for (const input of model.parsedInputs) {
      if (input.defaultValue !== undefined) {
        defaults[input.id] = input.defaultValue;
      }
    }

    const nodeData: FalFlowNodeData = {
      label: model.name,
      nodeTypeId: `fal:${model.endpointId}`,
      inputs: defaults,
      outputs: {},
      inputDefs: model.parsedInputs,
      outputDefs: model.parsedOutputs,
      status: NodeStatus.IDLE,
    };

    const node: AppNode = {
      id,
      type: 'falModel',
      position,
      data: nodeData,
    };

    set((state) => ({ nodes: [...state.nodes, node] }));
    return id;
  },

  addUtilityNode: (typeId, label, inputDefs, outputDefs, position) => {
    const id = nextNodeId();
    // Default inputs for specific node types
    const defaultInputs: Record<string, Record<string, unknown>> = {
      'util:combine-text': { template: '{a} {b}' },
      'util:code': { code: '// Available: inputs.a, inputs.b, inputs.c\n// Return an object with your outputs\nreturn { result: inputs.a }' },
    };
    const nodeData: FalFlowNodeData = {
      label,
      nodeTypeId: typeId,
      inputs: defaultInputs[typeId] ?? {},
      outputs: {},
      inputDefs,
      outputDefs,
      status: NodeStatus.IDLE,
    };

    const node: AppNode = {
      id,
      type: typeId,
      position,
      data: nodeData,
    };

    set((state) => ({ nodes: [...state.nodes, node] }));
    return id;
  },

  removeNode: (nodeId) => {
    set((state) => ({
      nodes: state.nodes.filter(n => n.id !== nodeId),
      edges: state.edges.filter(e => e.source !== nodeId && e.target !== nodeId),
      selectedNodeId: state.selectedNodeId === nodeId ? null : state.selectedNodeId,
    }));
  },

  updateNodeInputs: (nodeId, inputs) => {
    set((state) => ({
      nodes: state.nodes.map(n =>
        n.id === nodeId
          ? { ...n, data: { ...n.data, inputs: { ...(n.data as FalFlowNodeData).inputs, ...inputs } } }
          : n
      ),
    }));
  },

  updateNodeStatus: (nodeId, status, outputs, error) => {
    set((state) => ({
      nodes: state.nodes.map(n => {
        if (n.id !== nodeId) return n;
        const data = n.data as FalFlowNodeData;
        return {
          ...n,
          data: {
            ...data,
            status,
            ...(outputs !== undefined ? { outputs } : {}),
            ...(error !== undefined ? { error } : {}),
          },
        };
      }),
    }));
  },

  resetAllNodeStatus: () => {
    set((state) => ({
      nodes: state.nodes.map(n => ({
        ...n,
        data: { ...(n.data as FalFlowNodeData), status: NodeStatus.IDLE, error: undefined },
      })),
    }));
  },

  selectNode: (nodeId) => set({ selectedNodeId: nodeId }),

  getSelectedNode: () => {
    const { nodes, selectedNodeId } = get();
    return nodes.find(n => n.id === selectedNodeId);
  },

  applyClaudeActions: (actions, models) => {
    const tempIdToRealId = new Map<string, string>();
    const store = get();

    // Pre-scan: collect all target handles from connect_nodes so fallback nodes get proper input handles
    const targetHandlesByTempId = new Map<string, Set<string>>();
    for (const a of actions) {
      if (a.type === 'connect_nodes') {
        const p = a.payload as any;
        const tid = p.targetTempId;
        const handle = p.targetHandle;
        if (tid && handle) {
          if (!targetHandlesByTempId.has(tid)) targetHandlesByTempId.set(tid, new Set());
          targetHandlesByTempId.get(tid)!.add(handle);
        }
      }
    }

    for (const action of actions) {
      switch (action.type) {
        case 'add_node': {
          const p = action.payload as any;
          const nodeTypeId: string = p.nodeTypeId ?? '';
          const position = p.position ?? { x: 100, y: 200 };
          const inputs = p.inputs ?? {};

          if (nodeTypeId.startsWith('util:')) {
            const def = UTILITY_DEFS[nodeTypeId];
            if (def) {
              const id = get().addUtilityNode(nodeTypeId, p.label ?? def.label, def.inputDefs, def.outputDefs, position);
              if (p.tempId) tempIdToRealId.set(p.tempId, id);
              // Apply any initial inputs (e.g. text value for text-input)
              if (Object.keys(inputs).length > 0) {
                get().updateNodeInputs(id, inputs);
              }
            }
          } else if (nodeTypeId.startsWith('fal:')) {
            const endpointId = nodeTypeId.replace('fal:', '');
            let model = models.find(m => m.endpointId === endpointId);

            // If model not in catalog, create a minimal definition so the node still appears
            if (!model) {
              console.warn(`[Claude Actions] Model not in catalog, creating fallback: ${endpointId}`);
              model = {
                endpointId,
                name: p.label ?? endpointId.split('/').pop() ?? endpointId,
                description: '',
                category: 'Other' as any,
                tags: [],
                parsedInputs: [
                  ...Object.keys(inputs).map(k => ({
                    id: k, label: k, dataType: DataType.ANY, required: false,
                  })),
                  // Also create handles for any connection targets pointing at this node
                  ...Array.from(targetHandlesByTempId.get(p.tempId) ?? [])
                    .filter(h => !(h in inputs))
                    .map(h => ({ id: h, label: h, dataType: DataType.ANY, required: false })),
                ],
                parsedOutputs: [
                  { id: 'output', label: 'Output', dataType: DataType.ANY, required: true },
                  { id: 'images', label: 'Images', dataType: DataType.IMAGE, required: false },
                  { id: 'image', label: 'Image', dataType: DataType.IMAGE, required: false },
                  { id: 'audio', label: 'Audio', dataType: DataType.AUDIO, required: false },
                  { id: 'video', label: 'Video', dataType: DataType.VIDEO, required: false },
                ],
              };
            }

            const id = get().addFalNode(model, position);
            if (p.tempId) tempIdToRealId.set(p.tempId, id);
            if (Object.keys(inputs).length > 0) {
              get().updateNodeInputs(id, inputs);
            }
          }
          break;
        }

        case 'connect_nodes': {
          const p = action.payload as any;
          // Resolve temp IDs to real IDs; also check if the raw ID is an existing node
          const nodeIds = new Set(get().nodes.map(n => n.id));
          const resolveId = (tempId: string | undefined, nodeId: string | undefined): string | undefined => {
            if (tempId && tempIdToRealId.has(tempId)) return tempIdToRealId.get(tempId);
            if (tempId && nodeIds.has(tempId)) return tempId;
            if (nodeId && nodeIds.has(nodeId)) return nodeId;
            return undefined;
          };
          const sourceId = resolveId(p.sourceTempId, p.sourceNodeId);
          const targetId = resolveId(p.targetTempId, p.targetNodeId);

          // Only create edge if both source and target are valid existing nodes
          if (sourceId && targetId && p.sourceHandle && p.targetHandle) {
            const edge: AppEdge = {
              id: nextEdgeId(),
              source: sourceId,
              target: targetId,
              sourceHandle: p.sourceHandle,
              targetHandle: p.targetHandle,
            };
            set((state) => ({ edges: [...state.edges, edge] }));
          } else {
            console.warn('[applyClaudeActions] Skipped invalid connect_nodes — source:', sourceId, 'target:', targetId, 'payload:', p);
          }
          break;
        }

        case 'disconnect_nodes': {
          const p = action.payload as any;
          const sourceId = tempIdToRealId.get(p.sourceTempId) ?? p.sourceNodeId ?? p.sourceTempId;
          const targetId = tempIdToRealId.get(p.targetTempId) ?? p.targetNodeId ?? p.targetTempId;
          set((state) => ({
            edges: state.edges.filter(e => {
              const matchSource = e.source === sourceId;
              const matchTarget = e.target === targetId;
              const matchSourceHandle = !p.sourceHandle || e.sourceHandle === p.sourceHandle;
              const matchTargetHandle = !p.targetHandle || e.targetHandle === p.targetHandle;
              return !(matchSource && matchTarget && matchSourceHandle && matchTargetHandle);
            }),
          }));
          break;
        }

        case 'remove_node': {
          const p = action.payload as any;
          const nodeId = tempIdToRealId.get(p.tempId) ?? p.nodeId ?? p.tempId;
          if (nodeId) get().removeNode(nodeId);
          break;
        }

        case 'update_params': {
          const p = action.payload as any;
          const nodeId = tempIdToRealId.get(p.tempId) ?? p.nodeId ?? p.tempId;
          if (nodeId && p.inputs) {
            get().updateNodeInputs(nodeId, p.inputs);
          }
          break;
        }

        case 'build_workflow': {
          // build_workflow is just a batch of add_node + connect_nodes
          // Claude should emit individual actions, but handle gracefully
          if (action.payload.actions && Array.isArray(action.payload.actions)) {
            get().applyClaudeActions(action.payload.actions as WorkflowAction[], models);
          }
          break;
        }
      }
    }
  },

  // ── Save / Load ──────────────────────────────────────────────────────────

  saveWorkflow: async (name) => {
    const { nodes, edges, currentWorkflowId, currentWorkflowName } = get();
    const wfName = name ?? currentWorkflowName;
    const id = currentWorkflowId ?? `wf_${Date.now()}`;

    // Strip runtime state (status, outputs) before saving
    const cleanNodes = nodes.map(n => ({
      id: n.id,
      type: n.type,
      position: n.position,
      data: {
        ...n.data,
        status: NodeStatus.IDLE,
        outputs: {},
        error: undefined,
        progress: undefined,
        executionTimeMs: undefined,
      },
    }));

    const workflow: Workflow = {
      id,
      name: wfName,
      version: 1,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      nodes: cleanNodes as Workflow['nodes'],
      edges: edges.map(e => ({ id: e.id, source: e.source, target: e.target, sourceHandle: e.sourceHandle ?? undefined, targetHandle: e.targetHandle ?? undefined })),
      viewport: { x: 0, y: 0, zoom: 1 },
    };

    await fetch('/api/workflows', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(workflow),
    });

    set({ currentWorkflowId: id, currentWorkflowName: wfName });
  },

  loadWorkflow: async (id) => {
    const res = await fetch(`/api/workflows/${id}`);
    if (!res.ok) throw new Error('Failed to load workflow');
    const workflow: Workflow = await res.json();

    // Restore ID counters based on loaded nodes/edges
    const maxNodeId = workflow.nodes.reduce((max, n) => {
      const num = parseInt(n.id.replace('node_', ''), 10);
      return isNaN(num) ? max : Math.max(max, num);
    }, 0);
    const maxEdgeId = workflow.edges.reduce((max, e) => {
      const num = parseInt(e.id.replace('edge_', ''), 10);
      return isNaN(num) ? max : Math.max(max, num);
    }, 0);
    nodeIdCounter = maxNodeId;
    edgeIdCounter = maxEdgeId;

    set({
      nodes: workflow.nodes.map(n => ({
        ...n,
        data: { ...n.data, status: NodeStatus.IDLE, outputs: {}, error: undefined },
      })) as AppNode[],
      edges: workflow.edges as AppEdge[],
      selectedNodeId: null,
      currentWorkflowId: workflow.id,
      currentWorkflowName: workflow.name,
    });
  },

  listWorkflows: async () => {
    const res = await fetch('/api/workflows');
    if (!res.ok) return [];
    return res.json();
  },

  deleteWorkflow: async (id) => {
    await fetch(`/api/workflows/${id}`, { method: 'DELETE' });
  },

  clearCanvas: () => {
    nodeIdCounter = 0;
    edgeIdCounter = 0;
    clearAutosave();
    set({
      nodes: [],
      edges: [],
      selectedNodeId: null,
      currentWorkflowId: null,
      currentWorkflowName: 'Untitled Workflow',
    });
  },

  setWorkflowName: (name) => set({ currentWorkflowName: name }),

  restoreFromAutosave: (nodes, edges, workflowName) => {
    // Reset ID counters based on existing nodes/edges
    let maxNode = 0;
    let maxEdge = 0;
    for (const n of nodes) {
      const m = n.id.match(/^node_(\d+)$/);
      if (m) maxNode = Math.max(maxNode, Number(m[1]));
    }
    for (const e of edges) {
      const m = e.id.match(/^edge_(\d+)$/);
      if (m) maxEdge = Math.max(maxEdge, Number(m[1]));
    }
    nodeIdCounter = maxNode;
    edgeIdCounter = maxEdge;

    set({
      nodes,
      edges,
      selectedNodeId: null,
      currentWorkflowId: null,
      currentWorkflowName: workflowName,
    });
  },
}));
