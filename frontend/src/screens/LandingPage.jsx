import { useEffect, useRef } from 'react';
import { motion, useInView } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import {
  Sparkles, Shield, Zap, BarChart3, Database, Download,
  Upload, Search, Brain, Settings2, CheckCircle2, ArrowRight,
  Cpu, Layers, GitBranch, Lock,
} from 'lucide-react';
import { Logo } from '../components/Logo';

/* ─── Animated counter ─────────────────────────────────────────────── */
function Counter({ end, suffix = '', label }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true });
  return (
    <div ref={ref} className="text-center">
      <motion.span
        className="text-4xl md:text-5xl font-display font-bold gradient-text"
        initial={{ opacity: 0 }}
        animate={inView ? { opacity: 1 } : {}}
      >
        {inView ? end : 0}{suffix}
      </motion.span>
      <p className="text-sm text-cyber-text-dim mt-2 tracking-wide uppercase">{label}</p>
    </div>
  );
}

/* ─── Feature card ─────────────────────────────────────────────────── */
function FeatureCard({ icon: Icon, title, desc, delay, color }) {
  return (
    <motion.div
      className="group relative overflow-hidden rounded-2xl border border-cyber-border bg-cyber-card/60 backdrop-blur-lg p-7 hover:border-transparent transition-all duration-500"
      initial={{ opacity: 0, y: 30 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ delay, duration: 0.5 }}
      whileHover={{ y: -6 }}
    >
      {/* Glow ring on hover */}
      <div className={`absolute -inset-px rounded-2xl opacity-0 group-hover:opacity-100 transition-opacity duration-500 bg-gradient-to-br ${color} blur-sm`} />
      <div className="relative z-10 bg-cyber-card rounded-2xl p-7 -m-7">
        <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${color} flex items-center justify-center mb-5 shadow-lg`}>
          <Icon className="w-6 h-6 text-white" />
        </div>
        <h3 className="text-lg font-display font-bold mb-2 text-cyber-text">{title}</h3>
        <p className="text-sm text-cyber-text-dim leading-relaxed">{desc}</p>
      </div>
    </motion.div>
  );
}

/* ─── Timeline step ────────────────────────────────────────────────── */
function TimelineStep({ step, title, desc, icon: Icon, delay, isLast }) {
  return (
    <motion.div
      className="flex gap-5"
      initial={{ opacity: 0, x: -30 }}
      whileInView={{ opacity: 1, x: 0 }}
      viewport={{ once: true }}
      transition={{ delay, duration: 0.5 }}
    >
      <div className="flex flex-col items-center">
        <div className="w-12 h-12 rounded-full bg-gradient-to-br from-cyber-accent to-cyber-accent3 flex items-center justify-center text-cyber-dark font-display font-bold text-sm shadow-glow flex-shrink-0">
          {step}
        </div>
        {!isLast && (
          <div className="w-px flex-1 bg-gradient-to-b from-cyber-accent/50 to-transparent mt-2" />
        )}
      </div>
      <div className="pb-10">
        <div className="flex items-center gap-2 mb-1">
          <Icon className="w-4 h-4 text-cyber-accent" />
          <h4 className="font-display font-bold text-cyber-text">{title}</h4>
        </div>
        <p className="text-sm text-cyber-text-dim leading-relaxed">{desc}</p>
      </div>
    </motion.div>
  );
}

/* ═══════════════════════════════════════════════════════════════════ */
export function LandingPage() {
  const navigate = useNavigate();

  return (
    <div className="relative overflow-hidden">
      {/* ── Floating orbs background ────────────────────────────── */}
      <div className="fixed inset-0 pointer-events-none z-0">
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-cyan-500/5 rounded-full blur-[120px] animate-float" />
        <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-purple-500/5 rounded-full blur-[120px] animate-float" style={{ animationDelay: '1.5s' }} />
        <div className="absolute top-1/2 left-1/2 w-64 h-64 bg-emerald-500/5 rounded-full blur-[100px] animate-float" style={{ animationDelay: '3s' }} />
      </div>

      {/* ── Top nav ─────────────────────────────────────────────── */}
      <nav className="fixed top-0 left-0 right-0 z-50 backdrop-blur-xl bg-cyber-dark/70 border-b border-white/5">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <Logo size="md" clickable={false} />
          <motion.button
            onClick={() => navigate('/upload')}
            className="px-6 py-2.5 rounded-full bg-gradient-to-r from-cyan-500 to-emerald-500 text-white font-medium text-sm tracking-wide hover:shadow-[0_0_30px_rgba(0,212,255,0.4)] transition-all duration-300"
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
          >
            Get Started
          </motion.button>
        </div>
      </nav>

      {/* ═══ HERO SECTION ════════════════════════════════════════ */}
      <section className="relative min-h-screen flex items-center justify-center pt-20 px-6">
        {/* Animated grid background */}
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          <div className="absolute inset-0 bg-[linear-gradient(rgba(0,212,255,0.03)_1px,transparent_1px),linear-gradient(90deg,rgba(0,212,255,0.03)_1px,transparent_1px)] bg-[size:60px_60px]" />
        </div>

        <div className="max-w-5xl mx-auto text-center relative z-10">
          {/* Badge */}
          <motion.div
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-cyber-accent/10 border border-cyber-accent/20 mb-8"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
          >
            <Sparkles className="w-4 h-4 text-cyber-accent" />
            <span className="text-sm text-cyber-accent font-medium">AI-Powered Data Intelligence</span>
          </motion.div>

          {/* Headline */}
          <motion.h1
            className="text-5xl sm:text-6xl md:text-7xl lg:text-8xl font-display font-bold leading-[0.95] mb-6"
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3, duration: 0.7 }}
          >
            <span className="text-cyber-text">Clean Your Data.</span>
            <br />
            <span className="gradient-text">Trust Your Insights.</span>
          </motion.h1>

          {/* Sub-headline */}
          <motion.p
            className="text-lg md:text-xl text-cyber-text-dim max-w-2xl mx-auto mb-10 leading-relaxed"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.5 }}
          >
            Upload messy datasets — our AI analyzes, diagnoses, and repairs data quality issues automatically. 
            From missing values to outliers, get production-ready data in minutes.
          </motion.p>

          {/* CTA Buttons */}
          <motion.div
            className="flex flex-col sm:flex-row items-center justify-center gap-4"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.7 }}
          >
            <motion.button
              onClick={() => navigate('/upload')}
              className="group px-8 py-4 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 text-white font-semibold text-lg shadow-[0_0_30px_rgba(0,212,255,0.3)] hover:shadow-[0_0_50px_rgba(0,212,255,0.5)] transition-all duration-300 flex items-center gap-3"
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
            >
              Start Cleaning
              <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
            </motion.button>
            <button
              onClick={() => document.getElementById('features')?.scrollIntoView({ behavior: 'smooth' })}
              className="px-8 py-4 rounded-xl border border-cyber-border text-cyber-text font-medium hover:border-cyber-accent/50 hover:bg-cyber-accent/5 transition-all duration-300"
            >
              See How It Works
            </button>
          </motion.div>

          {/* Trust indicators */}
          <motion.div
            className="mt-12 flex items-center justify-center gap-6 flex-wrap"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.9 }}
          >
            {[
              { icon: Lock, text: 'Data stays local' },
              { icon: Cpu, text: 'AI-powered analysis' },
              { icon: GitBranch, text: 'Undo / Redo support' },
              { icon: Layers, text: 'Version control' },
            ].map((item, i) => (
              <div key={i} className="flex items-center gap-2 text-cyber-text-dim">
                <item.icon className="w-3.5 h-3.5 text-cyber-accent/60" />
                <span className="text-xs">{item.text}</span>
              </div>
            ))}
          </motion.div>

          {/* Hero visual */}
          <motion.div
            className="mt-16 relative"
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 1.0, duration: 0.8 }}
          >
            <div className="relative mx-auto max-w-3xl rounded-2xl border border-cyber-border/50 bg-cyber-card/40 backdrop-blur-md p-1 shadow-[0_0_60px_rgba(0,212,255,0.1)]">
              <div className="rounded-xl bg-cyber-darker/80 p-6 font-mono text-sm text-left overflow-hidden">
                <div className="flex items-center gap-2 mb-4">
                  <div className="w-3 h-3 rounded-full bg-red-500/80" />
                  <div className="w-3 h-3 rounded-full bg-yellow-500/80" />
                  <div className="w-3 h-3 rounded-full bg-green-500/80" />
                  <span className="ml-3 text-cyber-text-dim text-xs">dataforge-ai-console</span>
                </div>
                <div className="space-y-2">
                  <p><span className="text-cyber-accent">▸</span> <span className="text-emerald-400">Uploading</span> sales_data_2024.csv <span className="text-cyber-text-dim">— 1,250 rows × 7 columns</span></p>
                  <p><span className="text-cyber-accent">▸</span> <span className="text-emerald-400">Profiling</span> 11 diagnostic tools running...</p>
                  <p><span className="text-cyber-accent">▸</span> <span className="text-yellow-400">Found</span> 198 missing values · 50 duplicates · 23 outliers</p>
                  <p><span className="text-cyber-accent">▸</span> <span className="text-purple-400">AI</span> Confidence: <span className="text-emerald-400 font-bold">92%</span> — 4 cleaning steps recommended</p>
                  <p><span className="text-cyber-accent">▸</span> <span className="text-emerald-400">✓ Complete</span> Quality improved <span className="text-cyber-text-dim">65%</span> → <span className="text-emerald-400 font-bold">98%</span></p>
                </div>
              </div>
            </div>
            <div className="absolute inset-0 bg-gradient-to-t from-cyber-dark via-transparent to-transparent pointer-events-none" />
          </motion.div>
        </div>
      </section>

      {/* ═══ STATS BAR ═══════════════════════════════════════════ */}
      <section className="py-16 border-y border-cyber-border/30">
        <div className="max-w-5xl mx-auto px-6 grid grid-cols-2 md:grid-cols-4 gap-8">
          <Counter end={25} suffix="+" label="Cleaning Tools" />
          <Counter end={11} label="Profiling Tools" />
          <Counter end={99} suffix="%" label="Accuracy Rate" />
          <Counter end={2} suffix="x" label="AI Models" />
        </div>
      </section>

      {/* ═══ FEATURES ════════════════════════════════════════════ */}
      <section id="features" className="py-24 px-6">
        <div className="max-w-7xl mx-auto">
          <motion.div
            className="text-center mb-16"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
          >
            <p className="text-sm font-medium text-cyber-accent tracking-widest uppercase mb-3">Capabilities</p>
            <h2 className="text-4xl md:text-5xl font-display font-bold mb-4">
              Everything Your Data Needs
            </h2>
            <p className="text-cyber-text-dim max-w-xl mx-auto">
              Intelligent profiling, AI-driven cleaning, and detailed reporting — all in one seamless pipeline.
            </p>
          </motion.div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            <FeatureCard icon={Search}     title="Deep Profiling"        desc="11 specialized tools scan every column — missing values, type mismatches, outliers, and distributions."              delay={0.1} color="from-cyan-500/20 to-blue-600/20" />
            <FeatureCard icon={Brain}      title="AI Diagnostics"        desc="Gemini 2.5 Flash analyzes your data profile and generates a prioritized cleaning plan with confidence scores." delay={0.2} color="from-purple-500/20 to-pink-600/20" />
            <FeatureCard icon={Shield}     title="Missing Value Repair"  desc="Smart imputation using mean, median, mode, or group-based strategies depending on column distribution."       delay={0.3} color="from-emerald-500/20 to-teal-600/20" />
            <FeatureCard icon={BarChart3}  title="Outlier Detection"     desc="Both IQR and Z-score methods run in parallel. The AI picks the best approach based on your data's shape."    delay={0.4} color="from-amber-500/20 to-orange-600/20" />
            <FeatureCard icon={Database}   title="Type Correction"       desc="Automatically fixes strings stored as numbers, dates as text, and inconsistent boolean representations."     delay={0.5} color="from-rose-500/20 to-red-600/20" />
            <FeatureCard icon={Download}   title="Export Anywhere"       desc="Download cleaned data as CSV, Excel, or JSON. Export the full pipeline as a reusable template."               delay={0.6} color="from-indigo-500/20 to-violet-600/20" />
          </div>
        </div>
      </section>

      {/* ═══ HOW IT WORKS ════════════════════════════════════════ */}
      <section className="py-24 px-6 bg-gradient-to-b from-transparent via-cyber-accent/[0.02] to-transparent">
        <div className="max-w-3xl mx-auto">
          <motion.div
            className="text-center mb-16"
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
          >
            <p className="text-sm font-medium text-cyber-accent tracking-widest uppercase mb-3">Workflow</p>
            <h2 className="text-4xl md:text-5xl font-display font-bold mb-4">
              Six Steps to Clean Data
            </h2>
          </motion.div>

          <div>
            <TimelineStep step={1} icon={Upload}       title="Upload Your Dataset"         desc="Drag and drop CSV or Excel files up to 100 MB. We auto-detect encoding, delimiters, and validate structure."           delay={0.1} />
            <TimelineStep step={2} icon={Search}       title="System Analyzes Data"         desc="11 profiling tools scan every column for missing values, duplicates, outliers, type issues, and distribution patterns."   delay={0.2} />
            <TimelineStep step={3} icon={Brain}        title="AI Generates Insights"        desc="Our AI engine reads the full profile, writes a plain-language summary, and recommends a prioritized cleaning pipeline."  delay={0.3} />
            <TimelineStep step={4} icon={Settings2}    title="Choose Your Mode"             desc="Supervised mode lets you approve each step. Automated mode runs the full pipeline hands-free."                           delay={0.4} />
            <TimelineStep step={5} icon={Zap}          title="Cleaning Begins"              desc="Each tool executes in sequence — with undo/redo support and real-time progress tracking via WebSocket."                 delay={0.5} />
            <TimelineStep step={6} icon={CheckCircle2} title="Export Clean Data"            desc="Download your cleaned dataset, export the pipeline as a reusable template, and view before-and-after quality scores."   delay={0.6} isLast />
          </div>
        </div>
      </section>

      {/* ═══ CTA FOOTER ══════════════════════════════════════════ */}
      <section className="py-24 px-6">
        <motion.div
          className="max-w-3xl mx-auto text-center"
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ once: true }}
        >
          <h2 className="text-4xl md:text-5xl font-display font-bold mb-6">
            Ready to <span className="gradient-text">Transform</span> Your Data?
          </h2>
          <p className="text-cyber-text-dim mb-10 text-lg">
            Stop wasting hours on manual cleaning. Let AI do the heavy lifting.
          </p>
          <motion.button
            onClick={() => navigate('/upload')}
            className="group px-10 py-4 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 text-white font-semibold text-lg shadow-[0_0_30px_rgba(0,212,255,0.3)] hover:shadow-[0_0_50px_rgba(0,212,255,0.5)] transition-all duration-300 flex items-center gap-3 mx-auto"
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.97 }}
          >
            Get Started — It's Free
            <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
          </motion.button>
        </motion.div>
      </section>

      {/* ═══ FOOTER ══════════════════════════════════════════════ */}
      <footer className="border-t border-cyber-border/30 py-8 px-6">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
          <Logo size="sm" clickable={false} />
          <p className="text-xs text-cyber-text-dim">
            © {new Date().getFullYear()} DataForge AI. Built for data professionals.
          </p>
        </div>
      </footer>
    </div>
  );
}
