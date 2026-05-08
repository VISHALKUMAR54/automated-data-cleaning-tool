import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import {
  BarChart, Bar, PieChart, Pie, Cell, LineChart, Line,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  Legend, ScatterChart, Scatter, RadarChart, Radar,
  PolarGrid, PolarAngleAxis, PolarRadiusAxis, AreaChart, Area,
} from 'recharts';
import { BarChart3, PieChart as PieIcon, TrendingUp, Database, Loader2 } from 'lucide-react';
import * as api from '../api';

const COLORS = ['#00d4ff', '#34d399', '#a855f7', '#fbbf24', '#fb7185', '#818cf8', '#2dd4bf', '#fb923c', '#67e8f9', '#c084fc'];
const ttip = { backgroundColor: 'rgba(20,24,41,0.95)', border: '1px solid rgba(0,212,255,0.2)', borderRadius: '12px', padding: '10px 14px', boxShadow: '0 8px 32px rgba(0,0,0,0.4)', color: '#e0e7ff' };

function ChartCard({ title, children, delay = 0, span = '' }) {
  return (
    <motion.div
      className={`rounded-2xl border border-cyber-border bg-cyber-card/60 backdrop-blur-md p-5 ${span}`}
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.4 }}
    >
      <h3 className="text-sm font-medium text-cyber-text-dim mb-4 tracking-wide uppercase">{title}</h3>
      {children}
    </motion.div>
  );
}

export function PostCleaningAnalytics({ sessionId }) {
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!sessionId) return;
    setLoading(true);
    api.getAnalytics(sessionId)
      .then(data => { setAnalytics(data); setError(null); })
      .catch(err => setError(err.message || 'Failed to load analytics'))
      .finally(() => setLoading(false));
  }, [sessionId]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 text-cyber-accent animate-spin" />
        <span className="ml-3 text-cyber-text-dim">Loading analytics...</span>
      </div>
    );
  }

  if (error || !analytics) {
    return (
      <div className="text-center py-12 text-cyber-text-dim">
        <p>Unable to load analytics. {error}</p>
      </div>
    );
  }

  const { summary, numeric_distributions, categorical_distributions, correlation, column_types, missing_values, completeness_pct } = analytics;

  return (
    <div className="space-y-8">
      {/* Section Header */}
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-center">
        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-cyber-accent/10 border border-cyber-accent/20 mb-4">
          <BarChart3 className="w-4 h-4 text-cyber-accent" />
          <span className="text-sm text-cyber-accent font-medium">Dataset Analytics</span>
        </div>
        <h2 className="text-2xl font-display font-bold">Cleaned Data Insights</h2>
        <p className="text-cyber-text-dim mt-2">Explore your cleaned dataset to guide model training decisions</p>
      </motion.div>

      {/* Summary Stats */}
      <motion.div
        className="grid grid-cols-2 md:grid-cols-4 gap-4"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.1 }}
      >
        {[
          { label: 'Rows', value: summary?.total_rows?.toLocaleString(), icon: Database, color: 'text-cyan-400' },
          { label: 'Columns', value: summary?.total_columns, icon: BarChart3, color: 'text-emerald-400' },
          { label: 'Completeness', value: `${completeness_pct}%`, icon: TrendingUp, color: 'text-purple-400' },
          { label: 'Duplicates', value: summary?.duplicate_rows || 0, icon: PieIcon, color: 'text-amber-400' },
        ].map(({ label, value, icon: Icon, color }) => (
          <div key={label} className="rounded-xl border border-cyber-border bg-cyber-card/60 p-4 text-center">
            <Icon className={`w-5 h-5 mx-auto mb-2 ${color}`} />
            <p className="text-2xl font-display font-bold text-cyber-text">{value}</p>
            <p className="text-xs text-cyber-text-dim uppercase tracking-wide mt-1">{label}</p>
          </div>
        ))}
      </motion.div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

        {/* Numeric Distributions - Histograms */}
        {Object.entries(numeric_distributions || {}).map(([col, data], idx) => (
          <ChartCard key={col} title={`${col} Distribution`} delay={0.1 + idx * 0.05}>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={data.bins}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                <XAxis dataKey="range" tick={{ fill: '#94a3b8', fontSize: 10 }} angle={-20} textAnchor="end" height={50} />
                <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} />
                <Tooltip contentStyle={ttip} itemStyle={{ color: '#e0e7ff' }} labelStyle={{ color: '#e0e7ff' }} />
                <Bar dataKey="count" fill="#00d4ff" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
            <div className="flex justify-between text-xs text-cyber-text-dim mt-2 px-2">
              <span>Mean: <strong className="text-cyber-text">{data.mean}</strong></span>
              <span>Median: <strong className="text-cyber-text">{data.median}</strong></span>
              <span>Std: <strong className="text-cyber-text">{data.std}</strong></span>
            </div>
          </ChartCard>
        ))}

        {/* Categorical Distributions - Pie/Bar Charts */}
        {Object.entries(categorical_distributions || {}).map(([col, data], idx) => (
          <ChartCard key={col} title={`${col} — Value Distribution`} delay={0.2 + idx * 0.05}>
            <ResponsiveContainer width="100%" height={240}>
              {data.length <= 6 ? (
                <PieChart>
                  <Pie data={data} dataKey="count" nameKey="value" cx="50%" cy="50%" outerRadius={80} label={({ value }) => value}>
                    {data.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Tooltip contentStyle={ttip} itemStyle={{ color: '#e0e7ff' }} labelStyle={{ color: '#e0e7ff' }} />
                  <Legend wrapperStyle={{ color: '#94a3b8', fontSize: 12 }} />
                </PieChart>
              ) : (
                <BarChart data={data} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                  <XAxis type="number" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                  <YAxis dataKey="value" type="category" tick={{ fill: '#94a3b8', fontSize: 11 }} width={80} />
                  <Tooltip contentStyle={ttip} itemStyle={{ color: '#e0e7ff' }} labelStyle={{ color: '#e0e7ff' }} />
                  <Bar dataKey="count" fill="#34d399" radius={[0, 4, 4, 0]} />
                </BarChart>
              )}
            </ResponsiveContainer>
          </ChartCard>
        ))}

        {/* Column Types */}
        {column_types && column_types.length > 0 && (
          <ChartCard title="Column Data Types" delay={0.3}>
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie data={column_types} dataKey="count" nameKey="type" cx="50%" cy="50%" outerRadius={80} label={({ type, count }) => `${type} (${count})`}>
                  {column_types.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                </Pie>
                <Tooltip contentStyle={ttip} itemStyle={{ color: '#e0e7ff' }} labelStyle={{ color: '#e0e7ff' }} />
              </PieChart>
            </ResponsiveContainer>
          </ChartCard>
        )}

        {/* Missing Values (remaining) */}
        {missing_values && missing_values.length > 0 && (
          <ChartCard title="Remaining Missing Values" delay={0.35}>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={missing_values}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                <XAxis dataKey="column" tick={{ fill: '#94a3b8', fontSize: 11 }} />
                <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} />
                <Tooltip contentStyle={ttip} itemStyle={{ color: '#e0e7ff' }} labelStyle={{ color: '#e0e7ff' }} />
                <Bar dataKey="pct" name="Missing %" fill="#fb7185" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
        )}

        {/* Correlation Heatmap (simplified as a table) */}
        {correlation && (
          <ChartCard title="Correlation Matrix" delay={0.4} span="md:col-span-2">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr>
                    <th className="p-2 text-left text-cyber-text-dim"></th>
                    {correlation.columns.map(col => (
                      <th key={col} className="p-2 text-center text-cyber-text-dim font-medium truncate max-w-[80px]">{col}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {correlation.columns.map((row, i) => (
                    <tr key={row}>
                      <td className="p-2 text-cyber-text-dim font-medium truncate max-w-[80px]">{row}</td>
                      {correlation.matrix[i].map((val, j) => {
                        const absVal = Math.abs(val);
                        const bg = val > 0
                          ? `rgba(0, 212, 255, ${absVal * 0.6})`
                          : `rgba(251, 113, 133, ${absVal * 0.6})`;
                        return (
                          <td key={j} className="p-2 text-center font-mono" style={{ backgroundColor: bg, color: absVal > 0.5 ? '#fff' : '#94a3b8' }}>
                            {val}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </ChartCard>
        )}
      </div>

      {/* Model Training Recommendations */}
      <motion.div
        className="rounded-2xl border border-cyber-border bg-gradient-to-br from-cyber-card/80 to-cyber-darker/60 p-6"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.5 }}
      >
        <h3 className="text-lg font-display font-bold mb-4 flex items-center gap-2">
          <TrendingUp className="w-5 h-5 text-emerald-400" />
          Next Steps — Model Training Readiness
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
          <div className="p-4 rounded-xl bg-cyber-darker/50 border border-cyber-border">
            <h4 className="font-semibold text-cyan-400 mb-2">Features Available</h4>
            <p className="text-cyber-text-dim">
              <strong className="text-cyber-text">{summary?.numeric_columns || 0}</strong> numeric and{' '}
              <strong className="text-cyber-text">{summary?.categorical_columns || 0}</strong> categorical columns ready for feature engineering.
            </p>
          </div>
          <div className="p-4 rounded-xl bg-cyber-darker/50 border border-cyber-border">
            <h4 className="font-semibold text-emerald-400 mb-2">Data Completeness</h4>
            <p className="text-cyber-text-dim">
              {completeness_pct >= 95
                ? 'Excellent — data is nearly complete. Safe to train without additional imputation.'
                : completeness_pct >= 80
                  ? 'Good — minor missing values remain. Consider additional imputation for sensitive models.'
                  : 'Some gaps remain — consider reviewing missing data patterns before training.'}
            </p>
          </div>
          <div className="p-4 rounded-xl bg-cyber-darker/50 border border-cyber-border">
            <h4 className="font-semibold text-purple-400 mb-2">Sample Size</h4>
            <p className="text-cyber-text-dim">
              <strong className="text-cyber-text">{summary?.total_rows?.toLocaleString()}</strong> clean records.{' '}
              {summary?.total_rows >= 1000
                ? 'Sufficient for most ML algorithms.'
                : summary?.total_rows >= 100
                  ? 'Suitable for simple models. Consider data augmentation for deep learning.'
                  : 'Limited samples — best suited for simple statistical models.'}
            </p>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
