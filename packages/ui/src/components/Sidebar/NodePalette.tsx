import type { DragEvent } from 'react';

interface NodeDef {
  typeId: string;
  label: string;
  color: string;
}

const CATEGORIES: { name: string; nodes: NodeDef[] }[] = [
  {
    name: 'Input',
    nodes: [
      { typeId: 'util:text-input', label: 'Text Input', color: 'text-blue-400' },
      { typeId: 'util:number', label: 'Number', color: 'text-amber-400' },
    ],
  },
  {
    name: 'Preview',
    nodes: [
      { typeId: 'util:image-preview', label: 'Image Preview', color: 'text-purple-400' },
      { typeId: 'util:video-preview', label: 'Video Preview', color: 'text-pink-400' },
      { typeId: 'util:audio-preview', label: 'Audio Preview', color: 'text-emerald-400' },
    ],
  },
  {
    name: 'Transform',
    nodes: [
      { typeId: 'util:combine-text', label: 'Combine Text', color: 'text-cyan-400' },
      { typeId: 'util:json-extract', label: 'JSON Extract', color: 'text-violet-400' },
      { typeId: 'util:switch', label: 'Switch', color: 'text-red-400' },
      { typeId: 'util:code', label: 'Code', color: 'text-emerald-300' },
    ],
  },
  {
    name: 'Image Processing',
    nodes: [
      { typeId: 'util:image-resize', label: 'Resize', color: 'text-orange-400' },
      { typeId: 'util:image-crop', label: 'Crop', color: 'text-orange-400' },
      { typeId: 'util:image-overlay', label: 'Overlay', color: 'text-orange-400' },
      { typeId: 'util:image-effects', label: 'Effects', color: 'text-orange-400' },
      { typeId: 'util:image-format', label: 'Format', color: 'text-orange-400' },
      { typeId: 'util:image-grid-split', label: 'Grid Split', color: 'text-teal-400' },
    ],
  },
];

export function NodePalette() {
  const onDragStart = (event: DragEvent, typeId: string) => {
    event.dataTransfer.setData('application/falflow-utility', typeId);
    event.dataTransfer.effectAllowed = 'move';
  };

  return (
    <div className="px-2 py-2 border-t border-zinc-800 space-y-3">
      {CATEGORIES.map(cat => (
        <div key={cat.name}>
          <h3 className="text-[10px] font-semibold text-zinc-500 uppercase tracking-wider mb-1.5">{cat.name}</h3>
          <div className="space-y-1">
            {cat.nodes.map(node => (
              <div
                key={node.typeId}
                className="bg-zinc-800 rounded px-2 py-1.5 cursor-grab hover:bg-zinc-700 transition-colors"
                draggable
                onDragStart={(e) => onDragStart(e, node.typeId)}
              >
                <span className={`text-xs font-medium ${node.color}`}>{node.label}</span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
