import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import {
  Eye, Undo2, Redo2, Sparkles, AlertTriangle, RefreshCw,
  CheckCircle2, Clock, Loader2, Download, BarChart3, X,
  Play, SkipForward, Edit3, FastForward, ArrowRight
} from 'lucide-react';
import { useStore } from '../store';
import { Navbar } from '../components/Navbar';
import { useWebSocket } from '../hooks/useWebSocket';
import * as api from '../api';
import { Card } from '../components/Card';

export function CleaningScreenEnhanced() {
  const navigate = useNavigate();
  const [preview, setPreview] = useState(null);
  const [originalPreview, setOriginalPreview] = useState(null);
  const [showPreview, setShowPreview] = useState(false);
  const [error, setError] = useState(null);
  const [overrideParams, setOverrideParams] = useState('');
  const [showOverride, setShowOverride] = useState(false);

  const sessionId = useStore((s) => s.sessionId);
  const stepsCompleted = useStore((s) => s.stepsCompleted) || [];
  const stepsRemaining = useStore((s) => s.stepsRemaining) || [];
  const currentStep = useStore((s) => s.currentStep);
  const cleaningStatus = useStore((s) => s.cleaningStatus);
  const mode = useStore((s) => s.mode);
  const qualityScoreBefore = useStore((s) => s.qualityScoreBefore);
  const qualityScoreAfter = useStore((s) => s.qualityScoreAfter);

  useWebSocket(sessionId);

  // Auto-load preview data in background when cleaning completes
  useEffect(() => {
    if (cleaningStatus === 'complete' && !preview) {
      loadPreview();
    }
  }, [cleaningStatus]);

  // Polling fallback (every 5s)
  useEffect(() => {
    if (!sessionId) return;
    if (!['running', 'waiting_for_human'].includes(cleaningStatus)) return;

    const interval = setInterval(async () => {
      try {
        const status = await api.getCleaningStatus(sessionId);
        const store = useStore.getState();
        // Only update status if it's a meaningful forward transition
        // Don't let stale polling override WebSocket-driven status
        if (status.status && status.status !== 'unknown') {
          const current = store.cleaningStatus;
          // Allow: running → waiting_for_human, running → complete, running → error
          // Allow: waiting_for_human → running (when user approves)
          // Don't allow: waiting_for_human → error (could be stale from previous run)
          const validTransitions = {
            'running': ['waiting_for_human', 'complete', 'error', 'running'],
            'waiting_for_human': ['running', 'waiting_for_human', 'complete'],
          };
          const allowed = validTransitions[current] || [status.status];
          if (allowed.includes(status.status)) {
            store.setCleaningStatus(status.status);
          }
        }
        if (Array.isArray(status.steps_completed)) store.setStepsCompleted(status.steps_completed);
        if (Array.isArray(status.steps_remaining)) store.setStepsRemaining(status.steps_remaining);
        if (status.current_tool_call) store.setCurrentStep(status.current_tool_call);
        if (status.quality_score_after != null) store.setQualityScoreAfter(status.quality_score_after);
        if (status.error_message && status.status === 'error') setError(status.error_message);
      } catch (err) {
        console.error('Polling error:', err);
      }
    }, 5000);
    return () => clearInterval(interval);
  }, [sessionId, cleaningStatus]);

  // ── Actions ──
  const handleApprove = async () => {
    try {
      await api.resumeCleaning(sessionId, 'approve');
    } catch (e) { setError(`Approve failed: ${e.message}`); }
  };

  const handleSkip = async () => {
    try {
      await api.resumeCleaning(sessionId, 'skip');
    } catch (e) { setError(`Skip failed: ${e.message}`); }
  };

  const handleOverride = async () => {
    try {
      const params = overrideParams ? JSON.parse(overrideParams) : {};
      await api.resumeCleaning(sessionId, 'override', params);
      setShowOverride(false);
      setOverrideParams('');
    } catch (e) { setError(`Override failed: ${e.message}`); }
  };

  const handleFinishNow = async () => {
    try {
      await api.resumeCleaning(sessionId, 'finish_now');
    } catch (e) { setError(`Finish failed: ${e.message}`); }
  };

  const handleUndo = async () => {
    try {
      const result = await api.undoStep(sessionId);
      if (result.status === 'ok') {
        // Remove the last completed step and add it back to remaining
        const store = useStore.getState();
        const completed = [...(store.stepsCompleted || [])];
        const undone = completed.pop();
        store.setStepsCompleted(completed);
        if (undone) {
          store.setStepsRemaining([{ tool_name: undone.tool_name, parameters: undone.parameters }, ...(store.stepsRemaining || [])]);
        }
      } else {
        setError(result.message || 'Nothing to undo');
      }
    } catch (e) { setError(`Undo failed: ${e.message}`); }
  };

  const handleRedo = async () => {
    try {
      const result = await api.redoStep(sessionId);
      if (result.status === 'ok' && result.step_to_reapply) {
        // Re-apply: trigger cleaning for this step
        const step = result.step_to_reapply;
        await api.resumeCleaning(sessionId, 'approve', step.parameters || {});
      } else {
        setError(result.message || 'Nothing to redo');
      }
    } catch (e) { setError(`Redo failed: ${e.message}`); }
  };

  const handleRetry = async () => {
    setError(null);
    try {
      useStore.getState().setCleaningStatus('running');
      await api.startCleaning(sessionId, mode || 'automated');
    } catch (e) { setError(`Retry failed: ${e.message}`); }
  };

  const loadPreview = async () => {
    try {
      const [current, original] = await Promise.all([
        api.getPreview(sessionId, 'current', 1, 30),
        api.getPreview(sessionId, '0', 1, 30),
      ]);
      setPreview(current);
      setOriginalPreview(original);
      setShowPreview(true);
    } catch (err) {
      setError('Failed to load preview');
    }
  };

  const handleDownload = async () => {
    try {
      const blob = await api.exportDataset(sessionId, 'csv');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `cleaned_data_${sessionId.slice(0, 8)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) { setError('Download failed'); }
  };

  // ── Helpers ──
  const getStepLabel = (step) => {
    if (!step) return 'Unknown';
    if (typeof step === 'string') return step.replace(/_/g, ' ');
    return (step.tool_name || 'unknown').replace(/_/g, ' ');
  };

  const completedCount = stepsCompleted.length;
  const remainingCount = stepsRemaining.length;
  const totalSteps = completedCount + remainingCount + (currentStep ? 1 : 0);
  const progress = totalSteps > 0 ? completedCount / totalSteps : 0;

  const isSupervised = mode === 'supervised';
  const isWaiting = cleaningStatus === 'waiting_for_human';
  const isRunning = cleaningStatus === 'running';
  const isComplete = cleaningStatus === 'complete';
  const isError = cleaningStatus === 'error';

  // No session guard
  if (!sessionId) {
    return (
      <div className="min-h-screen">
        <Navbar />
        <div className="max-w-7xl mx-auto px-6 py-20 text-center">
          <AlertTriangle className="w-12 h-12 text-amber-400 mx-auto mb-4" />
          <h2 className="text-2xl font-display font-bold mb-2">No Active Session</h2>
          <p className="text-cyber-text-dim mb-6">Please upload a dataset first.</p>
          <button onClick={() => navigate('/upload')} className="px-6 py-3 bg-cyber-accent text-cyber-dark rounded-xl font-medium">
            Go to Upload
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <Navbar />

      <div className="max-w-7xl mx-auto px-6 py-8">
        {/* Header */}
        <motion.div className="mb-6" initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }}>
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-cyber-accent/10 border border-cyber-accent/20 mb-3">
                <Sparkles className="w-4 h-4 text-cyber-accent" />
                <span className="text-sm text-cyber-accent font-medium">
                  {isSupervised ? '👥 Supervised Mode' : '⚡ Automated Mode'}
                </span>
              </div>
              <h1 className="text-3xl font-display font-bold">
                Data <span className="gradient-text">Cleaning</span>
              </h1>
            </div>
            <div className="flex gap-2">
              {completedCount > 0 && (
                <button onClick={loadPreview} className="px-4 py-2 bg-cyber-border/30 text-cyber-text rounded-xl hover:bg-cyber-accent/20 transition-all flex items-center gap-2 text-sm border border-cyber-border/50">
                  <Eye className="w-4 h-4" /> Preview
                </button>
              )}
              {isComplete && (
                <button onClick={handleDownload} className="px-4 py-2 bg-emerald-500/20 text-emerald-400 rounded-xl hover:bg-emerald-500/30 transition-all flex items-center gap-2 text-sm border border-emerald-500/30">
                  <Download className="w-4 h-4" /> Download
                </button>
              )}
              {isComplete && (
                <button onClick={() => navigate('/completion')} className="px-4 py-2 bg-gradient-to-r from-cyan-500/20 to-emerald-500/20 text-cyan-400 rounded-xl hover:from-cyan-500/30 hover:to-emerald-500/30 transition-all flex items-center gap-2 text-sm border border-cyan-500/30">
                  <BarChart3 className="w-4 h-4" /> View Analytics
                </button>
              )}
            </div>
          </div>
        </motion.div>

        {/* Error Banner */}
        <AnimatePresence>
          {error && (
            <motion.div className="mb-6 p-4 bg-red-900/20 border border-red-500/30 rounded-xl flex items-center justify-between"
              initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>
              <div className="flex items-center gap-3">
                <AlertTriangle className="w-5 h-5 text-red-400" />
                <p className="text-red-300 text-sm">{error}</p>
              </div>
              <div className="flex gap-2">
                <button onClick={() => setError(null)} className="p-1.5 text-red-400 hover:text-red-300"><X className="w-4 h-4" /></button>
                <button onClick={handleRetry} className="px-3 py-1.5 bg-red-500/20 border border-red-500/30 text-red-300 rounded-lg hover:bg-red-500/30 text-sm flex items-center gap-1">
                  <RefreshCw className="w-3.5 h-3.5" /> Retry
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Progress Bar */}
        <motion.div className="mb-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.1 }}>
          <div className="flex justify-between mb-2">
            <span className="text-sm font-medium text-cyber-text flex items-center gap-2">
              {isRunning && <Loader2 className="w-4 h-4 animate-spin text-cyber-accent" />}
              {isWaiting && <Clock className="w-4 h-4 text-amber-400" />}
              {isComplete && <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
              {isRunning ? 'Processing...' : isWaiting ? 'Waiting for your decision' : isComplete ? 'Complete!' : 'Progress'}
            </span>
            <span className="text-sm text-cyber-accent font-mono">{completedCount} / {totalSteps} steps</span>
          </div>
          <div className="h-3 bg-cyber-border/30 rounded-full overflow-hidden">
            <motion.div
              className={`h-full rounded-full ${isComplete ? 'bg-gradient-to-r from-emerald-500 to-green-400' : isError ? 'bg-red-500' : 'bg-gradient-to-r from-cyan-500 to-emerald-500'}`}
              initial={{ width: 0 }}
              animate={{ width: `${Math.max(progress * 100, 2)}%` }}
              transition={{ duration: 0.6, ease: 'easeOut' }}
            />
          </div>
        </motion.div>

        {/* Cleaning Complete Banner */}
        <AnimatePresence>
          {isComplete && (
            <motion.div
              className="mb-6 p-6 rounded-2xl border border-emerald-500/30 bg-gradient-to-r from-emerald-900/20 via-emerald-900/10 to-cyan-900/20"
              initial={{ opacity: 0, y: -20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ type: 'spring', stiffness: 200 }}
            >
              <div className="flex flex-col md:flex-row items-center justify-between gap-6">
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 rounded-full bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center">
                    <CheckCircle2 className="w-7 h-7 text-emerald-400" />
                  </div>
                  <div>
                    <h2 className="text-xl font-display font-bold text-emerald-300">Cleaning Complete!</h2>
                    <p className="text-cyber-text-dim text-sm">All {completedCount} steps finished. Review the results below before proceeding.</p>
                  </div>
                </div>

                {/* Quality Score Mini Graph */}
                <div className="flex items-center gap-4">
                  {(qualityScoreBefore > 0 || qualityScoreAfter != null) && (
                    <div className="flex items-end gap-3 px-4 py-2 bg-cyber-dark/50 rounded-xl border border-cyber-border/30">
                      <div className="text-center">
                        <div className="h-16 w-8 bg-cyber-border/20 rounded-t-md relative overflow-hidden flex items-end">
                          <motion.div
                            className="w-full bg-amber-500/60 rounded-t-md"
                            initial={{ height: 0 }}
                            animate={{ height: `${Math.max((qualityScoreBefore || 0), 5)}%` }}
                            transition={{ duration: 1, delay: 0.3 }}
                          />
                        </div>
                        <p className="text-[10px] text-amber-400 mt-1 font-mono">{(qualityScoreBefore || 0).toFixed(0)}%</p>
                        <p className="text-[9px] text-cyber-text-dim">Before</p>
                      </div>
                      <div className="text-center">
                        <div className="h-16 w-8 bg-cyber-border/20 rounded-t-md relative overflow-hidden flex items-end">
                          <motion.div
                            className="w-full bg-emerald-500/80 rounded-t-md"
                            initial={{ height: 0 }}
                            animate={{ height: `${Math.max((qualityScoreAfter || 0), 5)}%` }}
                            transition={{ duration: 1, delay: 0.5 }}
                          />
                        </div>
                        <p className="text-[10px] text-emerald-400 mt-1 font-mono">{(qualityScoreAfter || 0).toFixed(0)}%</p>
                        <p className="text-[9px] text-cyber-text-dim">After</p>
                      </div>
                      {qualityScoreAfter != null && qualityScoreBefore > 0 && (
                        <div className="ml-2 text-center">
                          <p className="text-lg font-bold text-emerald-400">+{(qualityScoreAfter - qualityScoreBefore).toFixed(1)}%</p>
                          <p className="text-[9px] text-cyber-text-dim">Improvement</p>
                        </div>
                      )}
                    </div>
                  )}

                  <button
                    onClick={() => navigate('/completion')}
                    className="px-6 py-3 bg-gradient-to-r from-emerald-500 to-cyan-500 text-white rounded-xl font-medium hover:shadow-lg hover:shadow-emerald-500/25 transition-all flex items-center gap-2"
                  >
                    View Results & Download <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main Panel - Steps Timeline */}
          <div className="lg:col-span-2 space-y-4">

            {/* Current Step Card (Supervised - waiting for approval) */}
            <AnimatePresence>
              {isSupervised && isWaiting && currentStep && (
                <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
                  <Card className="border-amber-500/50 bg-amber-900/10">
                    <div className="flex items-start justify-between mb-4">
                      <div>
                        <h3 className="text-lg font-display font-bold text-amber-300 flex items-center gap-2">
                          <Clock className="w-5 h-5" /> Awaiting Approval
                        </h3>
                        <p className="text-cyber-text mt-1 capitalize text-lg">{getStepLabel(currentStep)}</p>
                        {currentStep.parameters && currentStep.parameters.column && (
                          <p className="text-cyber-text-dim text-sm mt-1">
                            Column: <span className="text-cyber-accent">{currentStep.parameters.column}</span>
                            {currentStep.parameters.method && <> · Method: <span className="text-cyber-accent">{currentStep.parameters.method}</span></>}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-3">
                      <button onClick={handleApprove}
                        className="px-5 py-2.5 bg-emerald-500 text-white rounded-xl font-medium hover:bg-emerald-400 transition-all flex items-center gap-2 shadow-lg shadow-emerald-500/20">
                        <CheckCircle2 className="w-4 h-4" /> Approve
                      </button>
                      <button onClick={handleSkip}
                        className="px-5 py-2.5 bg-amber-500/20 text-amber-300 rounded-xl font-medium hover:bg-amber-500/30 transition-all flex items-center gap-2 border border-amber-500/30">
                        <SkipForward className="w-4 h-4" /> Skip
                      </button>
                      <button onClick={() => setShowOverride(!showOverride)}
                        className="px-5 py-2.5 bg-purple-500/20 text-purple-300 rounded-xl font-medium hover:bg-purple-500/30 transition-all flex items-center gap-2 border border-purple-500/30">
                        <Edit3 className="w-4 h-4" /> Override
                      </button>
                      <button onClick={handleFinishNow}
                        className="px-5 py-2.5 bg-cyan-500/20 text-cyan-300 rounded-xl font-medium hover:bg-cyan-500/30 transition-all flex items-center gap-2 border border-cyan-500/30">
                        <FastForward className="w-4 h-4" /> Finish Now
                      </button>
                    </div>
                    {showOverride && (
                      <div className="mt-4">
                        <textarea
                          className="w-full p-3 bg-cyber-dark border border-purple-500/30 rounded-xl text-cyber-text text-sm font-mono resize-none h-20"
                          placeholder='{"strategy": "mean"} — custom parameters (JSON)'
                          value={overrideParams}
                          onChange={(e) => setOverrideParams(e.target.value)}
                        />
                        <button onClick={handleOverride} className="mt-2 px-4 py-2 bg-purple-500 text-white rounded-lg text-sm">
                          Apply Override
                        </button>
                      </div>
                    )}
                  </Card>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Currently Processing Step (Automated mode animation) */}
            <AnimatePresence>
              {isRunning && currentStep && (
                <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}>
                  <Card className="border-cyan-500/50">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-cyan-500/20 flex items-center justify-center">
                        <Loader2 className="w-5 h-5 text-cyan-400 animate-spin" />
                      </div>
                      <div>
                        <p className="text-sm text-cyan-400 font-medium">Currently Processing</p>
                        <p className="text-cyber-text capitalize font-display">{getStepLabel(currentStep)}</p>
                      </div>
                    </div>
                  </Card>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Steps Timeline */}
            <Card>
              <h3 className="text-lg font-display font-bold mb-4 flex items-center gap-2">
                <BarChart3 className="w-5 h-5 text-cyber-accent" /> Pipeline Steps
              </h3>
              <div className="space-y-2 max-h-[400px] overflow-y-auto pr-2 custom-scrollbar">
                {/* Completed */}
                {stepsCompleted.map((step, idx) => (
                  <motion.div key={`done-${idx}`}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: idx * 0.05 }}
                    className="flex items-center gap-3 p-3 bg-emerald-900/10 border border-emerald-700/20 rounded-xl"
                  >
                    <CheckCircle2 className="w-5 h-5 text-emerald-400 flex-shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-emerald-300 text-sm font-medium capitalize truncate">{getStepLabel(step)}</p>
                      {step.rows_affected > 0 && (
                        <p className="text-emerald-400/60 text-xs">{step.rows_affected} rows affected</p>
                      )}
                    </div>
                    <span className="text-emerald-500/50 text-xs font-mono">#{idx + 1}</span>
                  </motion.div>
                ))}

                {/* Remaining */}
                {stepsRemaining.map((step, idx) => (
                  <div key={`rem-${idx}`} className="flex items-center gap-3 p-3 bg-cyber-border/10 border border-cyber-border/20 rounded-xl opacity-60">
                    <div className="w-5 h-5 rounded-full border-2 border-cyber-border/40 flex-shrink-0" />
                    <p className="text-cyber-text-dim text-sm capitalize truncate">{getStepLabel(step)}</p>
                  </div>
                ))}
              </div>
            </Card>

          </div>

          {/* Sidebar */}
          <div className="space-y-4">
            {/* Quality Score — only show when cleaning is complete */}
            {isComplete && (
              <Card>
                <h3 className="text-sm font-medium text-cyber-text-dim mb-3 flex items-center gap-2">
                  <BarChart3 className="w-4 h-4" /> Quality Score
                </h3>
                {(qualityScoreBefore > 0 || qualityScoreAfter != null) ? (
                  <div className="space-y-3">
                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-cyber-text-dim">Before</span>
                        <span className="text-amber-400 font-mono">{(qualityScoreBefore || 0).toFixed(1)}%</span>
                      </div>
                      <div className="h-3 bg-cyber-border/20 rounded-full overflow-hidden">
                        <motion.div
                          className="h-full bg-amber-500/70 rounded-full"
                          initial={{ width: 0 }}
                          animate={{ width: `${qualityScoreBefore || 0}%` }}
                          transition={{ duration: 1 }}
                        />
                      </div>
                    </div>
                    {qualityScoreAfter != null && (
                      <div>
                        <div className="flex justify-between text-xs mb-1">
                          <span className="text-cyber-text-dim">After</span>
                          <span className="text-emerald-400 font-mono">{qualityScoreAfter.toFixed(1)}%</span>
                        </div>
                        <div className="h-3 bg-cyber-border/20 rounded-full overflow-hidden">
                          <motion.div
                            className="h-full bg-emerald-500/80 rounded-full"
                            initial={{ width: 0 }}
                            animate={{ width: `${qualityScoreAfter}%` }}
                            transition={{ duration: 1, delay: 0.3 }}
                          />
                        </div>
                        <p className="text-emerald-400 text-xs text-center mt-2 font-medium">
                          +{(qualityScoreAfter - (qualityScoreBefore || 0)).toFixed(1)}% improvement
                        </p>
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-cyber-text-dim text-sm">Calculating...</p>
                )}
              </Card>
            )}

            {/* Stats */}
            <Card>
              <h3 className="text-sm font-medium text-cyber-text-dim mb-3">Status</h3>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-cyber-text-dim">Completed</span>
                  <span className="text-emerald-400 font-mono">{completedCount}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-cyber-text-dim">Remaining</span>
                  <span className="text-amber-400 font-mono">{remainingCount}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-cyber-text-dim">State</span>
                  <span className={`font-mono text-xs px-2 py-0.5 rounded-full ${
                    isRunning ? 'bg-cyan-500/20 text-cyan-400' :
                    isWaiting ? 'bg-amber-500/20 text-amber-400' :
                    isComplete ? 'bg-emerald-500/20 text-emerald-400' :
                    isError ? 'bg-red-500/20 text-red-400' :
                    'bg-cyber-border/20 text-cyber-text-dim'
                  }`}>
                    {cleaningStatus || 'idle'}
                  </span>
                </div>
              </div>
            </Card>

            {/* Controls (supervised mode, hide when complete) */}
            {isSupervised && !isComplete && (
              <Card>
                <h3 className="text-sm font-medium text-cyber-text-dim mb-3">Controls</h3>
                <div className="space-y-2">
                  <button onClick={handleUndo} className="w-full px-3 py-2.5 bg-cyber-border/30 text-cyber-text rounded-xl hover:bg-cyber-accent/20 transition-all flex items-center justify-center gap-2 text-sm border border-cyber-border/40">
                    <Undo2 className="w-4 h-4" /> Undo Last Step
                  </button>
                  <button onClick={handleRedo} className="w-full px-3 py-2.5 bg-cyber-border/30 text-cyber-text rounded-xl hover:bg-cyber-accent/20 transition-all flex items-center justify-center gap-2 text-sm border border-cyber-border/40">
                    <Redo2 className="w-4 h-4" /> Redo
                  </button>
                </div>
              </Card>
            )}
          </div>
        </div>
      </div>

      {/* Side-by-Side Preview Modal */}
      <AnimatePresence>
        {showPreview && (
          <motion.div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={() => setShowPreview(false)}>
            <motion.div className="bg-cyber-dark border border-cyber-border rounded-2xl w-full max-w-6xl max-h-[80vh] overflow-hidden"
              initial={{ scale: 0.9 }} animate={{ scale: 1 }} exit={{ scale: 0.9 }}
              onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center justify-between p-4 border-b border-cyber-border">
                <h2 className="text-lg font-display font-bold">Data Preview — Side by Side</h2>
                <button onClick={() => setShowPreview(false)} className="p-2 hover:bg-cyber-border/30 rounded-lg">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-0 divide-x divide-cyber-border overflow-auto max-h-[calc(80vh-60px)]">
                {/* Original */}
                <div className="p-4">
                  <h3 className="text-sm font-medium text-amber-400 mb-2">Original (v0)</h3>
                  {originalPreview?.rows ? (
                    <div className="overflow-auto text-xs">
                      <table className="w-full border-collapse">
                        <thead>
                          <tr>{originalPreview.columns?.map((col, i) => (
                            <th key={i} className="px-2 py-1 bg-cyber-border/20 text-left text-cyber-text-dim font-mono border border-cyber-border/20">{col}</th>
                          ))}</tr>
                        </thead>
                        <tbody>
                          {originalPreview.rows.slice(0, 15).map((row, ri) => (
                            <tr key={ri}>{originalPreview.columns?.map((col, ci) => (
                              <td key={ci} className="px-2 py-1 border border-cyber-border/10 text-cyber-text truncate max-w-[120px]">{String(row[col] ?? '')}</td>
                            ))}</tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : <p className="text-cyber-text-dim text-sm">Loading...</p>}
                </div>
                {/* Current */}
                <div className="p-4">
                  <h3 className="text-sm font-medium text-emerald-400 mb-2">Current (cleaned)</h3>
                  {preview?.rows ? (
                    <div className="overflow-auto text-xs">
                      <table className="w-full border-collapse">
                        <thead>
                          <tr>{preview.columns?.map((col, i) => (
                            <th key={i} className="px-2 py-1 bg-cyber-border/20 text-left text-cyber-text-dim font-mono border border-cyber-border/20">{col}</th>
                          ))}</tr>
                        </thead>
                        <tbody>
                          {preview.rows.slice(0, 15).map((row, ri) => (
                            <tr key={ri}>{preview.columns?.map((col, ci) => (
                              <td key={ci} className="px-2 py-1 border border-cyber-border/10 text-cyber-text truncate max-w-[120px]">{String(row[col] ?? '')}</td>
                            ))}</tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : <p className="text-cyber-text-dim text-sm">Loading...</p>}
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
