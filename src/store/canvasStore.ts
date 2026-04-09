import { create } from 'zustand';

export type Point = [number, number, number]; // x, y, pressure

export interface Stroke {
  id: string;
  points: Point[];
  color: string;
  size: number;
  tool: 'brush' | 'eraser';
}

export interface Layer {
  id: string;
  name: string;
  isVisible: boolean;
  strokes: Stroke[];
}

interface CanvasState {
  layers: Layer[];
  activeLayerId: string;
  currentTool: 'brush' | 'eraser' | 'pan';
  brushColor: string;
  brushSize: number;
  zoom: number;
  offset: { x: number; y: number };
  isDrawing: boolean;
  redoStack: Stroke[];
  
  // Actions
  addLayer: () => void;
  toggleLayerVisibility: (id: string) => void;
  removeLayer: (id: string) => void;
  setActiveLayer: (id: string) => void;
  setTool: (tool: CanvasState['currentTool']) => void;
  setBrushColor: (color: string) => void;
  setBrushSize: (size: number) => void;
  
  startStroke: (point: Point) => void;
  updateStroke: (point: Point) => void;
  endStroke: () => void;
  
  setPan: (offset: { x: number; y: number }) => void;
  setZoom: (zoom: number) => void;
  clearActiveLayer: () => void;
  undo: () => void;
  redo: () => void;
}

export const useCanvasStore = create<CanvasState>((set) => ({
  layers: [
    { id: 'layer-1', name: 'Background', isVisible: true, strokes: [] },
  ],
  activeLayerId: 'layer-1',
  currentTool: 'brush',
  brushColor: '#3b82f6', // Premium start color (blue)
  brushSize: 8,
  zoom: 1,
  offset: { x: 0, y: 0 },
  isDrawing: false,
  redoStack: [],

  addLayer: () => set((state) => {
    const id = `layer-${Date.now()}`;
    return {
      layers: [{ id, name: `Layer ${state.layers.length + 1}`, isVisible: true, strokes: [] }, ...state.layers],
      activeLayerId: id,
    };
  }),

  toggleLayerVisibility: (id) => set((state) => ({
    layers: state.layers.map(l => l.id === id ? { ...l, isVisible: !l.isVisible } : l)
  })),

  removeLayer: (id) => set((state) => ({
    layers: state.layers.filter(l => l.id !== id),
    activeLayerId: state.activeLayerId === id && state.layers.length > 1 
      ? state.layers.find(l => l.id !== id)!.id 
      : state.activeLayerId
  })),

  setActiveLayer: (id) => set({ activeLayerId: id }),
  setTool: (tool) => set({ currentTool: tool }),
  setBrushColor: (brushColor) => set({ brushColor }),
  setBrushSize: (brushSize) => set({ brushSize }),

  startStroke: (point) => set((state) => {
    const layerIndex = state.layers.findIndex(l => l.id === state.activeLayerId);
    if (layerIndex === -1) return state;

    const newStroke: Stroke = {
      id: `stroke-${Date.now()}`,
      points: [point],
      color: state.currentTool === 'eraser' ? '#000000' : state.brushColor,
      size: state.brushSize,
      tool: state.currentTool as 'brush' | 'eraser'
    };

    const newLayers = [...state.layers];
    newLayers[layerIndex] = {
      ...newLayers[layerIndex],
      strokes: [...newLayers[layerIndex].strokes, newStroke]
    };

    return { layers: newLayers, isDrawing: true, redoStack: [] };
  }),

  updateStroke: (point) => set((state) => {
    if (!state.isDrawing) return state;
    const layerIndex = state.layers.findIndex(l => l.id === state.activeLayerId);
    if (layerIndex === -1) return state;

    const layer = state.layers[layerIndex];
    if (layer.strokes.length === 0) return state;

    const lastStroke = layer.strokes[layer.strokes.length - 1];
    const updatedStroke = { ...lastStroke, points: [...lastStroke.points, point] };

    const newLayers = [...state.layers];
    newLayers[layerIndex] = {
      ...layer,
      strokes: [...layer.strokes.slice(0, -1), updatedStroke]
    };

    return { layers: newLayers };
  }),

  endStroke: () => set({ isDrawing: false }),

  setPan: (offset) => set({ offset }),
  setZoom: (zoom) => set({ zoom }),
  clearActiveLayer: () => set((state) => ({
    layers: state.layers.map(l => l.id === state.activeLayerId ? { ...l, strokes: [] } : l)
  })),

  undo: () => set((state) => {
    const layerIndex = state.layers.findIndex(l => l.id === state.activeLayerId);
    if (layerIndex === -1 || state.layers[layerIndex].strokes.length === 0) return state;
    
    let layer = state.layers[layerIndex];
    let lastStroke = layer.strokes[layer.strokes.length - 1];
    
    let newLayers = [...state.layers];
    newLayers[layerIndex] = {
      ...layer,
      strokes: layer.strokes.slice(0, -1)
    };
    return { layers: newLayers, redoStack: [...state.redoStack, lastStroke] };
  }),

  redo: () => set((state) => {
    if (state.redoStack.length === 0) return state;
    const layerIndex = state.layers.findIndex(l => l.id === state.activeLayerId);
    if (layerIndex === -1) return state;

    let layer = state.layers[layerIndex];
    let lastRedo = state.redoStack[state.redoStack.length - 1];
    
    let newLayers = [...state.layers];
    newLayers[layerIndex] = {
      ...layer,
      strokes: [...layer.strokes, lastRedo]
    };
    return { layers: newLayers, redoStack: state.redoStack.slice(0, -1) };
  }),
}));
