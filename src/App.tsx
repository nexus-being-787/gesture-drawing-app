import { CanvasEngine } from './components/CanvasEngine';
import { Toolbar } from './components/ui/Toolbar';
import { HandTracker } from './components/ui/HandTracker';
import { RealtimeSync } from './components/RealtimeSync';

function App() {
  return (
    <main className="w-screen h-screen relative bg-zinc-950 overflow-hidden">
      <CanvasEngine />
      <Toolbar />
      <div className="absolute top-6 left-6 pointer-events-none drop-shadow-lg">
        <h1 className="text-2xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-blue-400 to-emerald-400 select-none">
          Gesture Drawing Studio
        </h1>
      </div>
      <HandTracker />
      <RealtimeSync />
    </main>
  );
}

export default App;
