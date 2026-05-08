import { useState } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { Download, RotateCcw, FileJson, FileText, Sparkles, CheckCircle2 } from 'lucide-react';
import { useStore } from '../store';
import { Navbar } from '../components/Navbar';
import { StatsOverview } from '../components/StatsOverview';
import { PostCleaningAnalytics } from '../components/PostCleaningAnalytics';
import * as api from '../api';

export function CompletionScreen() {
  const navigate = useNavigate();
  const [exporting, setExporting] = useState(null);
  const sessionId = useStore((s) => s.sessionId);
  const qualityScoreBefore = useStore((s) => s.qualityScoreBefore);
  const qualityScoreAfter = useStore((s) => s.qualityScoreAfter);
  const profilingReport = useStore((s) => s.profilingReport);
  const reset = useStore((s) => s.reset);

  const improvement = qualityScoreAfter && qualityScoreBefore
    ? Math.round(qualityScoreAfter - qualityScoreBefore)
    : 0;

  const handleExport = async (format) => {
    if (!sessionId) return;
    try {
      setExporting(format);
      const blob = await api.exportDataset(sessionId, format);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `cleaned_dataset.${format}`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (error) {
      console.error('Export error:', error);
    } finally {
      setExporting(null);
    }
  };

  const handleReset = () => {
    reset();
    navigate('/upload');
  };

  return (
    <div className="min-h-screen">
      <Navbar />

      <div className="max-w-7xl mx-auto px-6 py-12">
        {/* Success Header */}
        <motion.div
          className="text-center mb-12"
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
        >
          <motion.div
            className="inline-flex items-center justify-center w-20 h-20 rounded-full bg-gradient-to-br from-emerald-500/20 to-cyan-500/20 border border-emerald-500/30 mb-6"
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', delay: 0.2 }}
          >
            <CheckCircle2 className="w-10 h-10 text-emerald-400" />
          </motion.div>
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-emerald-500/10 border border-emerald-500/20 mb-4">
            <Sparkles className="w-4 h-4 text-emerald-400" />
            <span className="text-sm text-emerald-400 font-medium">Step 6 — Complete</span>
          </div>
          <h1 className="text-4xl md:text-5xl font-display font-bold mb-3">
            Cleaning <span className="gradient-text">Complete!</span>
          </h1>
          <p className="text-lg text-cyber-text-dim">Your dataset has been successfully processed and is ready to export.</p>
        </motion.div>

        {/* Quality Improvement */}
        <motion.div
          className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-12 max-w-2xl mx-auto"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
        >
          <div className="rounded-2xl border border-cyber-border bg-cyber-card/60 p-6 text-center">
            <h3 className="text-xs font-medium text-cyber-text-dim mb-2 uppercase tracking-wide">Before</h3>
            <p className="text-4xl font-display font-bold text-cyber-text-dim">{qualityScoreBefore || 0}%</p>
          </div>
          <div className="flex items-center justify-center">
            <motion.div className="text-3xl text-cyber-accent" animate={{ x: [0, 8, 0] }} transition={{ duration: 1.5, repeat: Infinity }}>→</motion.div>
          </div>
          <div className="rounded-2xl border border-emerald-500/30 bg-emerald-900/10 p-6 text-center">
            <h3 className="text-xs font-medium text-emerald-400 mb-2 uppercase tracking-wide">After</h3>
            <p className="text-4xl font-display font-bold text-emerald-400">{qualityScoreAfter || 0}%</p>
            {improvement > 0 && <p className="text-sm text-emerald-300 mt-1">+{improvement}%</p>}
          </div>
        </motion.div>

        {/* Post-Cleaning Analytics & Visualizations */}
        <motion.div className="mb-12" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }}>
          <PostCleaningAnalytics sessionId={sessionId} />
        </motion.div>

        {/* Export Options */}
        <motion.div className="mb-12" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}>
          <h2 className="text-2xl font-display font-bold mb-6 text-center">Export Your Data</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 max-w-3xl mx-auto">
            {[
              { format: 'csv', label: 'CSV', icon: FileText, color: 'from-cyan-500 to-blue-500' },
              { format: 'xlsx', label: 'Excel', icon: FileText, color: 'from-emerald-500 to-teal-500' },
              { format: 'json', label: 'Pipeline JSON', icon: FileJson, color: 'from-purple-500 to-indigo-500' },
            ].map(({ format, label, icon: Icon, color }) => (
              <motion.button
                key={format}
                onClick={() => handleExport(format)}
                disabled={exporting === format}
                className="p-6 rounded-2xl border border-cyber-border bg-cyber-card/60 hover:border-cyber-accent/50 transition-all text-center group"
                whileHover={{ y: -4 }}
              >
                <div className={`w-14 h-14 rounded-xl bg-gradient-to-br ${color} bg-opacity-20 flex items-center justify-center mx-auto mb-4`}>
                  <Icon className="w-6 h-6 text-white" />
                </div>
                <h3 className="font-display font-bold mb-3">{label}</h3>
                <span className="px-5 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 text-white text-sm font-medium inline-block">
                  {exporting === format ? 'Exporting...' : 'Download'}
                </span>
              </motion.button>
            ))}
          </div>
        </motion.div>

        {/* Reset */}
        <motion.div className="flex justify-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4 }}>
          <motion.button
            onClick={handleReset}
            className="px-8 py-3.5 rounded-xl border border-cyber-border text-cyber-text font-medium hover:border-cyber-accent/50 hover:bg-cyber-accent/5 transition-all flex items-center gap-3"
            whileHover={{ scale: 1.02 }}
          >
            <RotateCcw className="w-5 h-5" />
            Process Another File
          </motion.button>
        </motion.div>
      </div>
    </div>
  );
}
