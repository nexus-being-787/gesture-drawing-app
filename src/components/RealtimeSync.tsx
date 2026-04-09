import { useEffect } from 'react';
import { supabase, isMockSupabase } from '../lib/supabase';
import { useCanvasStore } from '../store/canvasStore';

export const RealtimeSync = () => {
  const { startStroke, updateStroke, endStroke } = useCanvasStore();

  useEffect(() => {
    // Only attempt connection if it's a valid Supabase URL
    if (isMockSupabase) {
        console.log('Skipping Supabase Realtime - No valid credentials found.');
        return;
    }

    const channel = supabase.channel('room-1');

    channel
      .on('broadcast', { event: 'cursor-pos' }, () => {
        // E.g., showing other user cursors
      })
      .on('broadcast', { event: 'draw-start' }, (payload) => {
        startStroke(payload.payload.point);
      })
      .on('broadcast', { event: 'draw-update' }, (payload) => {
        updateStroke(payload.payload.point);
      })
      .on('broadcast', { event: 'draw-end' }, () => {
        endStroke();
      })
      .subscribe();

    return () => {
      channel.unsubscribe();
    };
  }, [startStroke, updateStroke, endStroke]);

  return null;
};
