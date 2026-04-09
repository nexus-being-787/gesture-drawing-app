import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useCanvasStore } from '../store/canvasStore';
import { getStroke } from 'perfect-freehand';

function getSvgPathFromStroke(stroke: number[][]) {
  if (!stroke.length) return '';

  const d = stroke.reduce(
    (acc, [x0, y0], i, arr) => {
      const [x1, y1] = arr[(i + 1) % arr.length];
      acc.push(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2);
      return acc;
    },
    ['M', ...stroke[0], 'Q']
  );

  d.push('Z');
  return d.join(' ');
}

export const CanvasEngine = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const {
    layers, currentTool,
    startStroke, updateStroke, endStroke,
    zoom, offset, setPan
  } = useCanvasStore();

  const [dimensions, setDimensions] = useState({ width: window.innerWidth, height: window.innerHeight });
  const [isPanning, setIsPanning] = useState(false);
  const lastPanPoint = useRef<{x: number, y: number} | null>(null);

  // Handle Resize
  useEffect(() => {
    const handleResize = () => setDimensions({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Draw loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    // Apply Pan/Zoom
    ctx.save();
    ctx.translate(offset.x, offset.y);
    ctx.scale(zoom, zoom);

    // Render layers from bottom to top
    const reversedLayers = [...layers].reverse();
    for (const layer of reversedLayers) {
      if (!layer.isVisible) continue;

      for (const stroke of layer.strokes) {
        if (stroke.points.length === 0) continue;

        // Eraser uses destination-out composite mode
        if (stroke.tool === 'eraser') {
            ctx.globalCompositeOperation = 'destination-out';
            ctx.fillStyle = 'rgba(0,0,0,1)';
        } else {
            ctx.globalCompositeOperation = 'source-over';
            ctx.fillStyle = stroke.color;
        }

        const outlinePoints = getStroke(stroke.points.map(p => [p[0], p[1], p[2] || 0.5]), {
          size: stroke.size,
          thinning: 0.5,
          smoothing: 0.5,
          streamline: 0.5,
        });

        const pathData = getSvgPathFromStroke(outlinePoints as number[][]);
        const path = new Path2D(pathData);
        ctx.fill(path);
      }
    }
    
    ctx.restore();
  }, [layers, zoom, offset]);

  // Pointer events
  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    // If middle click or space bar (pan mode)
    if (e.button === 1 || currentTool === 'pan') {
      setIsPanning(true);
      lastPanPoint.current = { x: e.clientX, y: e.clientY };
      return;
    }

    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = (e.clientX - rect.left - offset.x) / zoom;
    const y = (e.clientY - rect.top - offset.y) / zoom;
    const pressure = e.pressure !== 0 ? e.pressure : 0.5;
    startStroke([x, y, pressure]);
  }, [startStroke, zoom, offset, currentTool]);

  const handlePointerMove = useCallback((e: React.PointerEvent) => {
    if (isPanning && lastPanPoint.current) {
      const dx = e.clientX - lastPanPoint.current.x;
      const dy = e.clientY - lastPanPoint.current.y;
      setPan({ x: offset.x + dx, y: offset.y + dy });
      lastPanPoint.current = { x: e.clientX, y: e.clientY };
      return;
    }

    if (e.buttons !== 1) return;
    if (currentTool === 'pan') return;

    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = (e.clientX - rect.left - offset.x) / zoom;
    const y = (e.clientY - rect.top - offset.y) / zoom;
    const pressure = e.pressure !== 0 ? e.pressure : 0.5;
    updateStroke([x, y, pressure]);
  }, [updateStroke, zoom, offset, isPanning, currentTool, setPan]);

  const handlePointerUp = useCallback((e: React.PointerEvent) => {
    if (isPanning) {
      setIsPanning(false);
      lastPanPoint.current = null;
      return;
    }
    (e.target as HTMLElement).releasePointerCapture(e.pointerId);
    endStroke();
  }, [endStroke, isPanning]);

  return (
    <div ref={containerRef} className="absolute inset-0 w-full h-full touch-none overflow-hidden bg-zinc-950">
      <canvas
        ref={canvasRef}
        width={dimensions.width}
        height={dimensions.height}
        className="block touch-none cursor-crosshair"
        style={{ cursor: currentTool === 'pan' ? 'grab' : 'crosshair' }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      />
    </div>
  );
};
