import { useEffect, useRef } from 'react';
import { useStore } from '../store';

export const useWebSocket = (sessionId) => {
  const wsRef = useRef(null);
  const setWsConnected = useStore((s) => s.setWsConnected);
  const setCleaningStatus = useStore((s) => s.setCleaningStatus);
  const setStepsCompleted = useStore((s) => s.setStepsCompleted);
  const setStepsRemaining = useStore((s) => s.setStepsRemaining);
  const setCurrentStep = useStore((s) => s.setCurrentStep);
  const setQualityScoreAfter = useStore((s) => s.setQualityScoreAfter);

  useEffect(() => {
    if (!sessionId) return;
    if (wsRef.current) return;

    const ws = new WebSocket(`ws://localhost:4000/ws?session_id=${sessionId}`);
    wsRef.current = ws;

    ws.onopen = () => {
      console.log('[WS] Connected');
      ws.send(JSON.stringify({ type: 'register', sessionId }));
      setWsConnected(true);
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        console.log('[WS] Event:', msg.type, msg);

        switch (msg.type) {
          case 'graph_status':
            setCleaningStatus(msg.status);
            if (msg.steps_completed) setStepsCompleted(msg.steps_completed);
            if (msg.steps_remaining) setStepsRemaining(msg.steps_remaining);
            if (msg.current_tool_call) setCurrentStep(msg.current_tool_call);
            if (msg.quality_score_after != null) setQualityScoreAfter(msg.quality_score_after);
            break;

          case 'step_pending':
            setCurrentStep(msg.step);
            break;

          case 'step_complete': {
            setCurrentStep(null);
            const store = useStore.getState();
            const newCompleted = [...(store.stepsCompleted || []), {
              tool_name: msg.step?.tool_name,
              rows_affected: msg.result?.rows_affected || 0,
              message: msg.result?.message || '',
              new_version: msg.result?.new_version,
              timestamp: new Date().toISOString(),
            }];
            setStepsCompleted(newCompleted);
            // Remove only first matching step from remaining
            const remaining = [...(store.stepsRemaining || [])];
            const matchIdx = remaining.findIndex(s => s.tool_name === msg.step?.tool_name);
            if (matchIdx !== -1) remaining.splice(matchIdx, 1);
            setStepsRemaining(remaining);
            break;
          }

          case 'error':
            setCleaningStatus('error');
            break;

          case 'llm_switch':
            break;

          default:
            break;
        }
      } catch (e) {
        console.error('[WS] Parse error:', e);
      }
    };

    ws.onerror = () => setWsConnected(false);
    ws.onclose = () => {
      setWsConnected(false);
      wsRef.current = null;
    };

    return () => {
      ws.close();
      wsRef.current = null;
    };
  }, [sessionId]);
};
