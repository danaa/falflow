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
import { NodeStatus, DataType, areTypesCompatible, type FalFlowNodeData, type HandleDefinition, type FalModelDefinition } from '@falflow/shared';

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
  type: 'add_node' | 'remove_node' | 'connect_nodes' | 'update_params' | 'build_workflow';
  payload: Record<string, unknown>;
}

interface WorkflowState {
  nodes: AppNode[];
  edges: AppEdge[];
  selectedNodeId: string | null;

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
}

export const useWorkflowStore = create<WorkflowState>((set, get) => ({
  nodes: [],
  edges: [],
  selectedNodeId: null,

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
            const model = models.find(m => m.endpointId === endpointId);
            if (model) {
              const id = get().addFalNode(model, position);
              if (p.tempId) tempIdToRealId.set(p.tempId, id);
              if (Object.keys(inputs).length > 0) {
                get().updateNodeInputs(id, inputs);
              }
            } else {
              console.warn(`[Claude Actions] Model not found: ${endpointId}`);
            }
          }
          break;
        }

        case 'connect_nodes': {
          const p = action.payload as any;
          const sourceId = tempIdToRealId.get(p.sourceTempId) ?? p.sourceTempId;
          const targetId = tempIdToRealId.get(p.targetTempId) ?? p.targetTempId;

          get().onConnect({
            source: sourceId,
            target: targetId,
            sourceHandle: p.sourceHandle ?? null,
            targetHandle: p.targetHandle ?? null,
          });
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
}));
