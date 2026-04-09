import { useCanvasStore } from '../../store/canvasStore';
import { Brush, Eraser, Hand, Trash2, Download } from 'lucide-react';
import { getStroke } from 'perfect-freehand';
import { cn } from '../../lib/utils';

export const Toolbar = () => {
  const { currentTool, setTool, brushColor, setBrushColor, brushSize, setBrushSize, clearActiveLayer } = useCanvasStore();

  const tools = [
    { id: 'brush', icon: Brush, label: 'Brush' },
    { id: 'eraser', icon: Eraser, label: 'Eraser' },
    { id: 'pan', icon: Hand, label: 'Pan Canvas' },
  ] as const;

  const colors = ['#ffffff', '#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#a855f7'];

  const handleExport = () => {
    const state = useCanvasStore.getState();
    const canvas = document.createElement('canvas');
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    
    // Draw background
    ctx.fillStyle = '#09090b'; 
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.save();
    ctx.translate(state.offset.x, state.offset.y);
    ctx.scale(state.zoom, state.zoom);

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

    const reversedLayers = [...state.layers].reverse();
    for (const layer of reversedLayers) {
      if (!layer.isVisible) continue;
      for (const stroke of layer.strokes) {
        if (stroke.points.length === 0) continue;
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

    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `gesture-drawing-${Date.now()}.png`;
    a.click();
  };

  return (
    <div className="absolute left-6 top-1/2 -translate-y-1/2 flex flex-col gap-4 bg-zinc-900/80 backdrop-blur-md p-3 rounded-2xl border border-white/10 shadow-2xl">
      {/* Tools */}
      <div className="flex flex-col gap-2">
        {tools.map((t) => (
          <button
            key={t.id}
            onClick={() => setTool(t.id)}
            className={cn(
              "p-3 rounded-xl transition-all duration-200 flex justify-center items-center",
              currentTool === t.id ? "bg-white/20 text-white" : "text-zinc-400 hover:bg-white/10 hover:text-white"
            )}
            title={t.label}
          >
            <t.icon size={24} />
          </button>
        ))}
      </div>

      <div className="h-[1px] bg-white/10 w-full" />

      {/* Colors */}
      <div className="flex flex-col gap-2 items-center relative">
        {colors.map(color => (
          <button
            key={color}
            onClick={() => setBrushColor(color)}
            className={cn(
              "w-8 h-8 rounded-full border-2 transition-transform duration-200",
              brushColor === color ? "scale-110 border-white" : "border-transparent hover:scale-110"
            )}
            style={{ backgroundColor: color }}
          />
        ))}
        {/* Custom Color Input via a pretty gradient ring */}
        <div className="relative mt-2 w-8 h-8">
          <input 
            type="color" 
            value={brushColor}
            onChange={(e) => setBrushColor(e.target.value)}
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
          />
          <div 
            className="w-full h-full rounded-full border-2 border-white/20 flex items-center justify-center pointer-events-none"
            style={{ background: 'conic-gradient(red, yellow, lime, aqua, blue, magenta, red)' }}
          />
        </div>
      </div>

      <div className="h-[1px] bg-white/10 w-full" />
      
      {/* Settings */}
      <div className="flex flex-col gap-2 items-center py-2 h-32 relative">
        <input 
          type="range" 
          min="1" 
          max="50" 
          value={brushSize}
          onChange={(e) => setBrushSize(parseInt(e.target.value))}
          className="w-24 absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 -rotate-90 origin-center opacity-70 hover:opacity-100 transition-opacity accent-white"
        />
      </div>

      <div className="h-[1px] bg-white/10 w-full" />

      <button
        onClick={clearActiveLayer}
        className="p-3 rounded-xl text-red-400 hover:bg-red-400/20 transition-all duration-200 flex justify-center items-center"
        title="Clear Layer"
      >
        <Trash2 size={24} />
      </button>
      
      <button
        onClick={handleExport}
        className="p-3 rounded-xl text-emerald-400 hover:bg-emerald-400/20 transition-all duration-200 flex justify-center items-center"
        title="Export PNG"
      >
        <Download size={24} />
      </button>

    </div>
  );
};
