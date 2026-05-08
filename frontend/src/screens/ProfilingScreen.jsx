import { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { Play, Brain, TrendingUp, Sparkles, AlertTriangle, ChevronDown, ChevronUp, Layers } from 'lucide-react';
import { useStore } from '../store';
import { Navbar } from '../components/Navbar';
import { StatsOverview } from '../components/StatsOverview';
import { AuthModal } from '../components/AuthModal';
import { ModeSelectionModal } from '../components/ModeSelectionModal';
import * as api from '../api';

export function ProfilingScreen() {
  const navigate = useNavigate();
  const [mode, setMode] = useState('supervised');
  const [loading, setLoading] = useState(false);
  const [showCharts, setShowCharts] = useState(false);

  const sessionId = useStore((s) => s.sessionId);
  const profilingReport = useStore((s) => s.profilingReport);
  const qualityScoreBefore = useStore((s) => s.qualityScoreBefore);
  const summary = useStore((s) => s.summary);
  const overallConfidence = useStore((s) => s.overallConfidence);
  const recommendedPipeline = useStore((s) => s.recommendedPipeline);
  const setMode_ = useStore((s) => s.setMode);
  const setCleaningStatus = useStore((s) => s.setCleaningStatus);
  const user = useStore((s) => s.user);

  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showModeModal, setShowModeModal] = useState(false);

  // ── Parse summary — handles raw JSON strings, objects, or plain text ──
  const parsedSummary = useMemo(() => {
    let text = '';
    let conf = overallConfidence;
    let pipeline = recommendedPipeline || [];

    if (!summary) return { text: 'No AI summary available.', confidence: conf, pipeline };

    // If summary is already an object
    if (typeof summary === 'object' && summary !== null) {
      text = summary.summary || '';
      conf = summary.overall_confidence || conf;
      if (summary.recommended_pipeline) pipeline = summary.recommended_pipeline;
      if (!text) {
        const { recommended_pipeline, overall_confidence, ...rest } = summary;
        text = Object.entries(rest)
          .filter(([, v]) => typeof v === 'string')
          .map(([, v]) => v)
          .join(' ') || 'Analysis complete.';
      }
    } else if (typeof summary === 'string') {
      // Try to parse JSON from the string (handles various malformed cases)
      let parsed = null;
      try {
        parsed = JSON.parse(summary);
      } catch {
        // Try extracting JSON from the string (might have surrounding text)
        const jsonMatch = summary.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          try { parsed = JSON.parse(jsonMatch[0]); } catch { /* ignore */ }
        }
      }

      if (parsed && typeof parsed === 'object') {
        text = parsed.summary || '';
        conf = parsed.overall_confidence || conf;
        if (parsed.recommended_pipeline) pipeline = parsed.recommended_pipeline;
        if (!text) text = 'Analysis complete. See recommended steps below.';
      } else {
        // Plain text — use as-is but strip any JSON-looking cruft
        text = summary.replace(/^\s*\{[\s\S]*\}\s*$/, '').trim() || summary;
      }
    }

    // Clean up the text
    if (text && typeof text === 'string') {
      text = text.replace(/Overall Confidence:\s*\d+%?\s*[-:]?\s*/i, '');
      text = text.replace(/(Recommended Actions:)/i, '\n\n$1\n');
      text = text.replace(/-\s/g, '\n• ');
    }

    return { text, confidence: conf, pipeline };
  }, [summary, overallConfidence, recommendedPipeline]);

  const handleStartCleaningFlow = () => {
    setShowModeModal(true);
  };

  const handleAuthSuccess = () => {
    setShowAuthModal(false);
    setShowModeModal(true);
  };

  const [cleaningError, setCleaningError] = useState(null);

  const executeStartCleaning = async () => {
    if (!sessionId || !mode) return;
    try {
      setLoading(true);
      setCleaningError(null);
      setShowModeModal(false);
      setMode_(mode);

      const pipeline = recommendedPipeline || parsedSummary.pipeline || [];
      useStore.getState().setStepsRemaining(pipeline);
      useStore.getState().setStepsCompleted([]);

      await api.startCleaning(sessionId, mode);
      setCleaningStatus('running');
      navigate('/cleaning');
    } catch (error) {
      console.error('Failed to start cleaning:', error);
      const msg = error?.response?.data?.message || error?.message || 'Failed to start cleaning. Please check the backend.';
      setCleaningError(msg);
    } finally {
      setLoading(false);
    }
  };

  const score = Math.round(qualityScoreBefore || 0);
  const scoreColor = score >= 80 ? 'text-emerald-400' : score >= 60 ? 'text-yellow-400' : 'text-red-400';
  const scoreStroke = score >= 80 ? '#34d399' : score >= 60 ? '#fbbf24' : '#f87171';
  const confRaw = parsedSummary.confidence;
  const confStr = (() => {
    if (typeof confRaw === 'number') return `${confRaw}%`;
    if (typeof confRaw === 'string') {
      if (confRaw === 'Unknown' || confRaw === 'N/A') {
        // Try to extract from quality score
        return score >= 80 ? `${score}%` : 'N/A';
      }
      // Handle "97 percent" or "97%"
      const match = confRaw.match(/(\d+)/);
      return match ? `${match[1]}%` : confRaw;
    }
    return 'N/A';
  })();

  const displayPipeline = recommendedPipeline?.length > 0 ? recommendedPipeline : parsedSummary.pipeline;

  return (
    <div className="min-h-screen">
      <Navbar />
      <div className="max-w-7xl mx-auto px-6 py-8">
        {/* Header */}
        <motion.div className="mb-8" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          <div className="flex items-center gap-3 mb-2 text-cyber-accent">
            <Sparkles className="w-5 h-5" />
            <span className="font-semibold tracking-wider text-sm">Step 2 — Analysis Complete</span>
          </div>
          <h1 className="text-3xl md:text-4xl font-display font-bold text-cyber-text">
            Data Quality & <span className="text-transparent bg-clip-text bg-gradient-to-r from-rose-400 to-indigo-400">Profiling Dashboard</span>
          </h1>
          <p className="text-cyber-text-dim mt-2">
            Your data has been analyzed by 11 profiling tools. Review the findings below.
          </p>
        </motion.div>

        {/* Cleaning Error Banner */}
        {cleaningError && (
          <motion.div className="mb-6 p-4 bg-red-900/20 border border-red-500/30 rounded-xl flex items-center gap-3"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <AlertTriangle className="w-5 h-5 text-red-400 flex-shrink-0" />
            <p className="text-red-300 text-sm">{cleaningError}</p>
          </motion.div>
        )}

        {/* ═══ Top Row: Score + Stats + AI Summary ═══ */}
        <motion.div className="grid grid-cols-1 lg:grid-cols-3 gap-5 mb-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.1 }}>
          {/* Left: Score Ring + Quick Stats */}
          <div className="space-y-4">
            <div className="rounded-2xl border border-cyber-border bg-cyber-card/60 backdrop-blur-md p-5 flex items-center gap-5">
              <div className="relative w-20 h-20 flex-shrink-0">
                <svg className="w-full h-full transform -rotate-90" viewBox="0 0 120 120">
                  <circle cx="60" cy="60" r="50" fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="10" />
                  <motion.circle cx="60" cy="60" r="50" fill="none" stroke={scoreStroke} strokeWidth="10" strokeLinecap="round"
                    strokeDasharray={`${Math.PI * 100} ${Math.PI * 100}`}
                    initial={{ strokeDashoffset: Math.PI * 100 }}
                    animate={{ strokeDashoffset: Math.PI * 100 * (1 - score / 100) }}
                    transition={{ duration: 1.2, ease: 'easeOut' }}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className={`text-xl font-display font-bold ${scoreColor}`}>{score}</span>
                  <span className="text-[9px] text-cyber-text-dim">/ 100</span>
                </div>
              </div>
              <div>
                <h3 className="text-xs font-medium text-cyber-text-dim uppercase tracking-wide mb-1">Quality Score</h3>
                <p className="text-sm text-cyber-text">
                  {score >= 80 ? 'Good quality data with minor issues' : score >= 60 ? 'Moderate issues detected' : 'Significant issues detected'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              {[
                { label: 'Confidence', value: confStr, color: 'text-purple-400' },
                { label: 'Rows', value: profilingReport?.basic_info?.rows?.toLocaleString() || '—', color: 'text-cyan-400' },
                { label: 'Columns', value: profilingReport?.basic_info?.columns?.toLocaleString() || '—', color: 'text-emerald-400' },
              ].map((s, i) => (
                <div key={i} className="rounded-xl border border-cyber-border bg-cyber-card/60 backdrop-blur-md p-3 text-center">
                  <span className={`text-lg font-display font-bold ${s.color}`}>{s.value}</span>
                  <p className="text-[10px] text-cyber-text-dim uppercase tracking-wide mt-0.5">{s.label}</p>
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-cyber-border bg-cyber-card/60 backdrop-blur-md p-4">
              <p className="text-xs text-cyber-text-dim uppercase tracking-wide mb-2">Columns</p>
              <div className="flex flex-wrap gap-1.5">
                {(profilingReport?.basic_info?.column_names || []).map((col, idx) => (
                  <span key={idx} className="text-xs text-cyber-accent bg-cyber-accent/10 px-2 py-1 rounded-md border border-cyber-accent/20">
                    {col}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Right: AI Summary + Recommended Pipeline */}
          <div className="lg:col-span-2 space-y-4">
            <div className="rounded-2xl border border-cyber-border bg-cyber-card/60 backdrop-blur-md p-5">
              <div className="flex items-center gap-2 mb-3">
                <Brain className="w-5 h-5 text-purple-400" />
                <h3 className="text-sm font-display font-bold uppercase tracking-wide">AI Analysis Summary</h3>
              </div>
              <p className="text-cyber-text leading-relaxed text-sm whitespace-pre-line">
                {/* Never show raw JSON to user — if text looks like JSON, show a fallback */}
                {parsedSummary.text.startsWith('{') || parsedSummary.text.startsWith('[')
                  ? (() => {
                      try {
                        const obj = JSON.parse(parsedSummary.text);
                        return obj.summary || 'Analysis complete. See recommended steps below.';
                      } catch {
                        return 'Analysis complete. Review the recommended pipeline steps below.';
                      }
                    })()
                  : parsedSummary.text
                }
              </p>
            </div>

            {displayPipeline && displayPipeline.length > 0 && (
              <div className="rounded-2xl border border-cyber-border bg-cyber-card/60 backdrop-blur-md p-5">
                <div className="flex items-center gap-2 mb-4">
                  <Layers className="w-5 h-5 text-amber-400" />
                  <h3 className="text-sm font-display font-bold uppercase tracking-wide">Recommended Pipeline</h3>
                  <span className="ml-auto text-xs text-cyber-text-dim bg-cyber-border/30 px-2 py-0.5 rounded-full">
                    {displayPipeline.length} steps
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-[280px] overflow-y-auto pr-1 custom-scrollbar">
                  {displayPipeline.map((step, idx) => (
                    <div key={idx} className="flex items-start gap-3 p-3 rounded-xl bg-cyber-darker/50 border border-cyber-border/30">
                      <div className="w-6 h-6 rounded-md bg-gradient-to-br from-cyan-500/20 to-emerald-500/20 flex items-center justify-center text-xs font-bold text-cyber-accent flex-shrink-0">
                        {idx + 1}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-medium text-cyber-text text-xs capitalize">
                            {(step.tool_name || '').replace(/_/g, ' ')}
                          </span>
                          {step.confidence != null && (
                            <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 text-[10px] font-medium">
                              {step.confidence}%
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-cyber-text-dim mt-0.5 truncate">{step.reason}</p>
                        {step.parameters && Object.keys(step.parameters).length > 0 && (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {Object.entries(step.parameters).map(([k, v]) => (
                              <span key={k} className="text-[9px] text-cyber-text-dim/70 bg-cyber-border/20 px-1.5 py-0.5 rounded font-mono">
                                {k}: {String(v)}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </motion.div>

        {/* ═══ Detailed Charts (Collapsible) ═══ */}
        <motion.div className="mb-8" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.15 }}>
          <button
            onClick={() => setShowCharts(!showCharts)}
            className="w-full flex items-center justify-between p-4 rounded-2xl border border-cyber-border bg-cyber-card/60 backdrop-blur-md hover:border-cyber-accent/30 transition-all"
          >
            <div className="flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-cyber-accent" />
              <span className="text-sm font-display font-bold">Detailed Profiling Charts</span>
              <span className="text-xs text-cyber-text-dim">(11 tools visualized)</span>
            </div>
            {showCharts ? <ChevronUp className="w-5 h-5 text-cyber-text-dim" /> : <ChevronDown className="w-5 h-5 text-cyber-text-dim" />}
          </button>
          <AnimatePresence>
            {showCharts && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.3 }}
                className="overflow-hidden"
              >
                <div className="mt-4">
                  <StatsOverview report={profilingReport} />
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>

        {/* Start Cleaning CTA */}
        <motion.div className="flex justify-center mb-8" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.25 }}>
          <motion.button onClick={handleStartCleaningFlow}
            className="px-10 py-4 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 text-white font-semibold shadow-[0_0_20px_rgba(0,212,255,0.3)] hover:shadow-[0_0_40px_rgba(0,212,255,0.5)] transition-all flex items-center gap-3 text-lg"
            whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
            <Play className="w-6 h-6" /><span>Continue to Cleaning</span>
          </motion.button>
        </motion.div>
      </div>

      <AuthModal
        isOpen={showAuthModal}
        onClose={() => setShowAuthModal(false)}
        onSuccess={handleAuthSuccess}
      />

      <ModeSelectionModal
        isOpen={showModeModal}
        onClose={() => setShowModeModal(false)}
        mode={mode}
        setMode={setMode}
        loading={loading}
        onStart={executeStartCleaning}
      />
    </div>
  );
}
