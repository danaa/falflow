import { useCallback, useRef, type DragEvent } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  BackgroundVariant,
  type ReactFlowInstance,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';

import { useWorkflowStore } from '../store/workflow-store.js';
import { useCatalogStore } from '../store/catalog-store.js';
import { FalModelNode } from './nodes/FalModelNode.js';
import { TextInputNode } from './nodes/utility/TextInputNode.js';
import { NumberNode } from './nodes/utility/NumberNode.js';
import { ImagePreviewNode } from './nodes/utility/ImagePreviewNode.js';
import { VideoPreviewNode } from './nodes/utility/VideoPreviewNode.js';
import { AudioPreviewNode } from './nodes/utility/AudioPreviewNode.js';
import { CombineTextNode } from './nodes/utility/CombineTextNode.js';
import { JsonExtractNode } from './nodes/utility/JsonExtractNode.js';
import { SwitchNode } from './nodes/utility/SwitchNode.js';
import { CodeNode } from './nodes/utility/CodeNode.js';
import { ImageResizeNode } from './nodes/utility/ImageResizeNode.js';
import { ImageCropNode } from './nodes/utility/ImageCropNode.js';
import { ImageOverlayNode } from './nodes/utility/ImageOverlayNode.js';
import { ImageEffectsNode } from './nodes/utility/ImageEffectsNode.js';
import { ImageFormatNode } from './nodes/utility/ImageFormatNode.js';
import { ImageGridSplitNode } from './nodes/utility/ImageGridSplitNode.js';
import { DataType, type HandleDefinition } from '@falflow/shared';

const nodeTypes: Record<string, React.ComponentType<any>> = {
  falModel: FalModelNode,
  'util:text-input': TextInputNode,
  'util:number': NumberNode,
  'util:image-preview': ImagePreviewNode,
  'util:video-preview': VideoPreviewNode,
  'util:audio-preview': AudioPreviewNode,
  'util:combine-text': CombineTextNode,
  'util:json-extract': JsonExtractNode,
  'util:switch': SwitchNode,
  'util:code': CodeNode,
  'util:image-resize': ImageResizeNode,
  'util:image-crop': ImageCropNode,
  'util:image-overlay': ImageOverlayNode,
  'util:image-effects': ImageEffectsNode,
  'util:image-format': ImageFormatNode,
  'util:image-grid-split': ImageGridSplitNode,
};

// Define utility node schemas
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

export function Canvas() {
  const rfInstance = useRef<ReactFlowInstance | null>(null);
  const { nodes, edges, onNodesChange, onEdgesChange, onConnect, addFalNode, addUtilityNode } = useWorkflowStore();
  const models = useCatalogStore(s => s.models);

  const onDragOver = useCallback((event: DragEvent) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  }, []);

  const onDrop = useCallback((event: DragEvent) => {
    event.preventDefault();

    if (!rfInstance.current) return;

    const position = rfInstance.current.screenToFlowPosition({
      x: event.clientX,
      y: event.clientY,
    });

    // Check for fal model drop
    const modelEndpointId = event.dataTransfer.getData('application/falflow-model');
    if (modelEndpointId) {
      const model = models.find(m => m.endpointId === modelEndpointId);
      if (model) {
        addFalNode(model, position);
      }
      return;
    }

    // Check for utility node drop
    const utilTypeId = event.dataTransfer.getData('application/falflow-utility');
    if (utilTypeId && UTILITY_DEFS[utilTypeId]) {
      const def = UTILITY_DEFS[utilTypeId];
      addUtilityNode(utilTypeId, def.label, def.inputDefs, def.outputDefs, position);
    }
  }, [models, addFalNode, addUtilityNode]);

  return (
    <div className="flex-1 h-full">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onInit={(instance: any) => { rfInstance.current = instance; }}
        onDrop={onDrop}
        onDragOver={onDragOver}
        nodeTypes={nodeTypes}
        fitView
        deleteKeyCode={["Delete", "Backspace"]}
        edgesFocusable
        edgesReconnectable
        className="bg-zinc-950"
        defaultEdgeOptions={{
          style: { strokeWidth: 2, stroke: '#52525b' },
          type: 'smoothstep',
          selectable: true,
        }}
      >
        <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="#27272a" />
        <Controls className="!bg-zinc-800 !border-zinc-700 !shadow-lg [&>button]:!bg-zinc-800 [&>button]:!border-zinc-700 [&>button]:!text-zinc-300 [&>button:hover]:!bg-zinc-700" />
        <MiniMap
          className="!bg-zinc-900 !border-zinc-700"
          nodeColor="#3f3f46"
          maskColor="rgba(0, 0, 0, 0.7)"
        />
      </ReactFlow>
    </div>
  );
}
