import { useEffect, useRef, useState, useCallback } from 'react';
import { useCanvasStore } from '../../store/canvasStore';
import { Video, VideoOff } from 'lucide-react';
import { cn } from '../../lib/utils';

const PALETTE_COLORS = ['#ffffff', '#3b82f6', '#10b981', '#f59e0b', '#ef4444'];
const PALETTE_FINGERS = [4, 8, 12, 16, 20]; // Thumb, Index, Middle, Ring, Pinky

export const HandTracker = () => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const [isTracking, setIsTracking] = useState(false);
  const [status, setStatus] = useState<string>('Ready to start');
  
  const isDrawingRef = useRef(false);
  const lastGestureTimeRef = useRef(0);
  const lastWristXRef = useRef<number | null>(null);

  const handsRef = useRef<any>(null);
  const cameraRef = useRef<any>(null);

  const onResults = useCallback((results: any) => {
    const canvasCtx = overlayCanvasRef.current?.getContext('2d');
    if (!canvasCtx || !overlayCanvasRef.current || !videoRef.current) return;
    
    const width = overlayCanvasRef.current.width;
    const height = overlayCanvasRef.current.height;

    canvasCtx.save();
    canvasCtx.clearRect(0, 0, width, height);

    if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
      let drawingHand = null;
      let paletteHand = null;

      // Identify hands (Left hand draws, Right hand acts as color palette)
      // Because video is mirrored, physical right hand = 'Left' label in mediapipe 
      if (results.multiHandLandmarks.length === 1) {
          const label = results.multiHandedness[0].label;
          if (label === 'Right') { 
              paletteHand = results.multiHandLandmarks[0];
          } else {
              drawingHand = results.multiHandLandmarks[0];
          }
      } else {
          for (let i = 0; i < 2; i++) {
              if (results.multiHandedness[i].label === 'Right') {
                  paletteHand = results.multiHandLandmarks[i];
              } else {
                  drawingHand = results.multiHandLandmarks[i];
              }
          }
      }

      const state = useCanvasStore.getState();
      const now = Date.now();
      const cooldown = now - lastGestureTimeRef.current > 1200;

      // 1. Process Palette Hand
      if (paletteHand) {
          // @ts-ignore
          if (window.drawConnectors && window.drawLandmarks && window.HAND_CONNECTIONS) {
              // @ts-ignore
              window.drawConnectors(canvasCtx, paletteHand, window.HAND_CONNECTIONS, {color: '#a855f7', lineWidth: 4});
              // @ts-ignore
              window.drawLandmarks(canvasCtx, paletteHand, {color: '#f43f5e', lineWidth: 2, radius: 4});
          }

          // Draw the 5 colors on the 5 fingertips
          PALETTE_FINGERS.forEach((tipIndex, colorIndex) => {
              const tip = paletteHand[tipIndex];
              const color = PALETTE_COLORS[colorIndex];
              
              canvasCtx.beginPath();
              canvasCtx.fillStyle = color;
              canvasCtx.strokeStyle = '#ffffff';
              canvasCtx.lineWidth = 3;
              // Highlight the currently active color by making it larger
              const radius = state.brushColor === color ? 16 : 10;
              canvasCtx.arc(tip.x * width, tip.y * height, radius, 0, 2 * Math.PI);
              canvasCtx.fill();
              canvasCtx.stroke();
          });

          // Single-hand selection: Pinching thumb (0th color) to other fingers (1-4) on the palette hand itself
          const thumbObj = paletteHand[4];
          for (let i = 1; i < 5; i++) {
              const fingerObj = paletteHand[PALETTE_FINGERS[i]];
              const dx = (thumbObj.x - fingerObj.x) * width;
              const dy = (thumbObj.y - fingerObj.y) * height;
              if (Math.sqrt(dx*dx + dy*dy) < 30) {
                  if (state.brushColor !== PALETTE_COLORS[i] && cooldown) {
                      state.setBrushColor(PALETTE_COLORS[i]);
                      setStatus(`Color selected: ${PALETTE_COLORS[i]}`);
                      lastGestureTimeRef.current = now;
                  }
              }
          }
      }

      // 2. Process Drawing Hand
      if (drawingHand) {
        // @ts-ignore
        if (window.drawConnectors && window.drawLandmarks && window.HAND_CONNECTIONS) {
            // @ts-ignore
            window.drawConnectors(canvasCtx, drawingHand, window.HAND_CONNECTIONS, {color: '#10b981', lineWidth: 4});
            // @ts-ignore
            window.drawLandmarks(canvasCtx, drawingHand, {color: '#3b82f6', lineWidth: 2, radius: 4});
        }

        const thumbTip = drawingHand[4];
        const indexTip = drawingHand[8];
        const indexPip = drawingHand[6];
        const middleTip = drawingHand[12];
        const middlePip = drawingHand[10];
        const ringTip = drawingHand[16];
        const ringPip = drawingHand[14];
        const pinkyTip = drawingHand[20];
        const pinkyPip = drawingHand[18];
        const wrist = drawingHand[0];

        // Dual-hand selection: Using drawing hand's index finger to touch palette hand's colors
        if (paletteHand) {
            PALETTE_FINGERS.forEach((tipIndex, colorIndex) => {
                const pTip = paletteHand[tipIndex];
                const dx = (indexTip.x - pTip.x) * width;
                const dy = (indexTip.y - pTip.y) * height;
                if (Math.sqrt(dx*dx + dy*dy) < 40) {
                    if (state.brushColor !== PALETTE_COLORS[colorIndex] && cooldown) {
                        state.setBrushColor(PALETTE_COLORS[colorIndex]);
                        setStatus(`Color selected: ${PALETTE_COLORS[colorIndex]}`);
                        lastGestureTimeRef.current = now;
                    }
                }
            });
        }

        // Calculate relative pixel distance for pinch threshold (Drawing)
        const dxP = (indexTip.x - thumbTip.x) * width;
        const dyP = (indexTip.y - thumbTip.y) * height;
        const distance = Math.sqrt(dxP * dxP + dyP * dyP);

        // Map to CSS screen coordinates
        const mappedX = (1 - indexTip.x) * window.innerWidth;
        const mappedY = indexTip.y * window.innerHeight;

        const cx = (mappedX - state.offset.x) / state.zoom;
        const cy = (mappedY - state.offset.y) / state.zoom;

        // Fist Detection: fingertips fold below PIP joints
        const isFist = (indexTip.y > indexPip.y) && 
                       (middleTip.y > middlePip.y) && 
                       (ringTip.y > ringPip.y) && 
                       (pinkyTip.y > pinkyPip.y);

        // Swipe detection using X traversal mapped to pixels
        const absoluteWristX = wrist.x * width;
        if (lastWristXRef.current !== null && !isFist && distance > 50) {
          const wristDx = absoluteWristX - lastWristXRef.current;
          if (Math.abs(wristDx) > 80 && cooldown) {
              if (wristDx > 0) {
                 state.redo();
                 setStatus('Gesture: Redo');
              } else {
                 state.undo();
                 setStatus('Gesture: Undo');
              }
              lastGestureTimeRef.current = now;
          }
        }
        lastWristXRef.current = absoluteWristX;

        if (isFist && cooldown) {
           if (isDrawingRef.current) {
              isDrawingRef.current = false;
              state.endStroke();
           }
           state.clearActiveLayer();
           setStatus('Gesture: Fist (Cleared Layer)');
           lastGestureTimeRef.current = now;
        } else if (distance < 40) { 
           // Pinch to Draw
           if (now - lastGestureTimeRef.current > 1000) {
             setStatus('Tracking active (Drawing)');
           }
           if (!isDrawingRef.current) {
             isDrawingRef.current = true;
             state.startStroke([cx, cy, 0.8]);
           } else {
             state.updateStroke([cx, cy, 0.8]);
           }
        } else { 
           // Hovering
           if (now - lastGestureTimeRef.current > 1000) {
             setStatus('Tracking active (Hovering)');
           }
           if (isDrawingRef.current) {
             isDrawingRef.current = false;
             state.endStroke();
           }
        }
      } else {
        if (isDrawingRef.current) {
          isDrawingRef.current = false;
          useCanvasStore.getState().endStroke();
        }
        lastWristXRef.current = null;
      }
    } else {
      if (isDrawingRef.current) {
        isDrawingRef.current = false;
        useCanvasStore.getState().endStroke();
      }
      lastWristXRef.current = null;
    }
    canvasCtx.restore();
  }, []);

  const toggleTracking = async () => {
    if (isTracking) {
      setIsTracking(false);
      setStatus('Stopped');
      if (cameraRef.current) {
         cameraRef.current.stop();
         cameraRef.current = null;
      }
      if (handsRef.current) {
         handsRef.current.close();
         handsRef.current = null;
      }
      if (overlayCanvasRef.current) {
         const ctx = overlayCanvasRef.current.getContext('2d');
         if (ctx) ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      }
      if (videoRef.current?.srcObject) {
        (videoRef.current.srcObject as MediaStream).getTracks().forEach(t => t.stop());
        videoRef.current.srcObject = null;
      }
      if (isDrawingRef.current) {
        isDrawingRef.current = false;
        useCanvasStore.getState().endStroke();
      }
    } else {
      setIsTracking(true);
      setStatus('Initializing MediaPipe...');
      
      try {
        // @ts-ignore
        if (!window.Hands || !window.Camera) {
           setStatus('MediaPipe CDN not loaded correctly.');
           setTimeout(() => setIsTracking(false), 2000);
           return;
        }

        // @ts-ignore
        const hands = new window.Hands({locateFile: (file) => {
            return `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`;
        }});
        
        hands.setOptions({
            maxNumHands: 2,
            modelComplexity: 1,
            minDetectionConfidence: 0.5,
            minTrackingConfidence: 0.5
        });

        hands.onResults(onResults);
        handsRef.current = hands;

        if (videoRef.current) {
          // @ts-ignore
          const camera = new window.Camera(videoRef.current, {
              onFrame: async () => {
                 if (videoRef.current) {
                    await hands.send({image: videoRef.current});
                 }
              },
              width: 640,
              height: 480
          });
          cameraRef.current = camera;
          camera.start();
          setStatus('Tracking active');
        }
      } catch(e) {
          setStatus('Camera access denied or MediaPipe failed.');
          setIsTracking(false);
      }
    }
  };

  return (
    <div className="absolute right-6 bottom-6 flex flex-col items-end gap-2">
      {status && (
         <div className="bg-black/50 text-white/50 px-2 py-1 rounded text-xs select-none backdrop-blur-sm pointer-events-none transition-all duration-300 shadow">
           {status}
         </div>
      )}
      <div className={cn(
        "relative rounded-2xl overflow-hidden bg-zinc-900 border transition-all duration-300 shadow-2xl",
        isTracking ? "border-emerald-500/50 shadow-[0_0_15px_rgba(16,185,129,0.3)] w-60 h-44" : "border-white/10 w-12 h-12"
      )}>
        <video 
          ref={videoRef} 
          className={cn("w-full h-full object-cover -scale-x-100 absolute inset-0 z-0", !isTracking && "hidden")} 
          playsInline 
          muted 
        />
        <canvas 
          ref={overlayCanvasRef}
          width={640}
          height={480}
          className={cn("w-full h-full object-cover -scale-x-100 absolute inset-0 z-10 pointer-events-none", !isTracking && "hidden")}
        />
        
        <button 
          onClick={toggleTracking}
          className={cn(
            "absolute transition-all duration-300 flex items-center justify-center rounded-xl pointer-events-auto z-20",
            isTracking 
              ? "bottom-2 right-2 p-2 bg-red-500/80 hover:bg-red-500 text-white" 
              : "inset-0 w-full h-full text-zinc-400 hover:text-white hover:bg-white/10"
          )}
          title={isTracking ? "Stop AI Tracking" : "Start AI Tracking"}
        >
          {isTracking ? <VideoOff size={18} /> : <Video size={20} />}
        </button>
      </div>
    </div>
  );
};
