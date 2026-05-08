import { motion, AnimatePresence } from 'framer-motion';
import { Play, X } from 'lucide-react';
import { LoadingSpinner } from './Loaders';

export function ModeSelectionModal({ isOpen, onClose, onStart, loading, mode, setMode }) {
  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
        <motion.div 
          className="absolute inset-0 bg-cyber-darker/80 backdrop-blur-md"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        />
        
        <motion.div 
          className="relative z-10 w-full max-w-2xl bg-cyber-card border border-cyber-border rounded-2xl shadow-2xl p-6 md:p-8"
          initial={{ opacity: 0, scale: 0.95, y: 20 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 20 }}
        >
          <button 
            onClick={onClose}
            className="absolute top-4 right-4 p-2 rounded-lg text-cyber-text-dim hover:text-cyber-text hover:bg-cyber-border/50 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="text-center mb-8">
            <h2 className="text-2xl font-display font-bold text-cyber-text mb-2">
              Select Cleaning Mode
            </h2>
            <p className="text-sm text-cyber-text-dim">
              Choose how you want the AI to process your dataset
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
            {[
              { id: 'supervised', title: '👥 Supervised Mode', desc: 'Review and approve each cleaning step. Best for critical datasets and learning.' },
              { id: 'automated', title: '⚡ Automated Mode', desc: 'Let AI handle everything automatically. Fastest option for trusted workflows.' },
            ].map((m) => (
              <button key={m.id} onClick={() => setMode(m.id)}
                className={`p-6 rounded-2xl border text-left transition-all duration-300 ${
                  mode === m.id ? 'border-cyber-accent bg-cyber-accent/5 shadow-[0_0_20px_rgba(0,212,255,0.1)]' : 'border-cyber-border bg-cyber-card/40 hover:border-cyber-border/80'
                }`}>
                <div className="flex items-center gap-3 mb-2">
                  <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${mode === m.id ? 'border-cyber-accent' : 'border-cyber-text-dim'}`}>
                    {mode === m.id && <div className="w-2 h-2 rounded-full bg-cyber-accent" />}
                  </div>
                  <h3 className="font-display font-bold text-lg">{m.title}</h3>
                </div>
                <p className="text-sm text-cyber-text-dim ml-7">{m.desc}</p>
              </button>
            ))}
          </div>

          <div className="flex justify-end gap-3">
            <button 
              onClick={onClose}
              className="px-6 py-3.5 rounded-xl border border-cyber-border text-cyber-text hover:bg-cyber-border/50 transition-colors text-sm font-semibold"
            >
              Cancel
            </button>
            <button onClick={onStart} disabled={loading || !mode}
              className="px-8 py-3.5 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 text-white font-semibold shadow-[0_0_20px_rgba(0,212,255,0.3)] hover:shadow-[0_0_40px_rgba(0,212,255,0.5)] transition-all disabled:opacity-50 flex items-center gap-3"
            >
              {loading ? <><LoadingSpinner /><span>Starting...</span></> : <><Play className="w-5 h-5" /><span>Start Cleaning</span></>}
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
