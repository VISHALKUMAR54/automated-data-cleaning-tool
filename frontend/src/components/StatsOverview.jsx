import { useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  BarChart, Bar, PieChart, Pie, Cell, RadarChart, Radar, PolarGrid,
  PolarAngleAxis, PolarRadiusAxis, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, Legend,
} from 'recharts';

const C = { cyan: '#00d4ff', emerald: '#34d399', purple: '#a855f7', amber: '#fbbf24', rose: '#fb7185', indigo: '#818cf8', teal: '#2dd4bf', orange: '#fb923c' };

const ttip = { backgroundColor: 'rgba(20,24,41,0.95)', border: '1px solid rgba(0,212,255,0.2)', borderRadius: '12px', padding: '10px 14px', boxShadow: '0 8px 32px rgba(0,0,0,0.4)', color: '#e0e7ff' };

function ChartCard({ title, children, delay = 0, span = '' }) {
  return (
    <motion.div className={`rounded-2xl border border-cyber-border bg-cyber-card/60 backdrop-blur-md p-5 ${span}`}
      initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay, duration: 0.4 }}>
      <h3 className="text-sm font-medium text-cyber-text-dim mb-4 tracking-wide">{title}</h3>
      {children}
    </motion.div>
  );
}

function StatPill({ label, value, color }) {
  return (
    <div className="flex items-center gap-2 p-2 rounded-lg bg-cyber-darker/40">
      <div className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: color }} />
      <span className="text-xs text-cyber-text-dim flex-1">{label}</span>
      <span className="text-sm font-semibold text-cyber-text">{value}</span>
    </div>
  );
}

export function StatsOverview({ report = {} }) {
  // ── 1. Quality Dimensions (Radar) ──
  const qualityData = useMemo(() => {
    const mv = report?.missing_values || {};
    const dup = report?.duplicates || {};
    const inv = report?.invalid_entries || {};
    const ti = report?.type_issues || {};
    const totalCols = Math.max(Object.keys(report?.column_classifications?.column_classifications || report?.column_classifications || {}).length, 1);
    const completeness = mv.completeness_score != null ? Math.round(mv.completeness_score) : 85;
    const invalidCols = Object.keys(inv.invalid_entries || {}).length;
    const validity = Math.max(0, Math.round(100 - (invalidCols / totalCols * 100)));
    const typeIssueCols = Object.keys(ti.type_issues || {}).length;
    const consistency = Math.max(0, Math.round(100 - (typeIssueCols / totalCols * 100)));
    const dupPct = dup.duplicate_percentage || 0;
    const uniqueness = Math.round(100 - dupPct);
    return [
      { dim: 'Completeness', score: completeness },
      { dim: 'Validity', score: validity },
      { dim: 'Consistency', score: consistency },
      { dim: 'Uniqueness', score: uniqueness },
    ];
  }, [report]);

  // ── 2. Missing Values per Column (Bar) ──
  const missingData = useMemo(() => {
    const perCol = report?.missing_values?.per_column || {};
    return Object.entries(perCol)
      .filter(([_, v]) => v.missing_count > 0)
      .map(([col, v]) => ({ name: col.length > 12 ? col.slice(0, 12) + '…' : col, pct: Math.round((v.missing_pct || 0) * 10) / 10, count: v.missing_count }))
      .sort((a, b) => b.pct - a.pct).slice(0, 10);
  }, [report]);

  // ── 3. Issues Breakdown (Donut) ──
  const issuesData = useMemo(() => {
    const mv = report?.missing_values || {};
    const dup = report?.duplicates || {};
    const outliers = report?.outliers?.outlier_analysis || {};
    const inv = report?.invalid_entries?.invalid_entries || {};
    const totalMissing = Object.values(mv.per_column || {}).reduce((s, v) => s + (v.missing_count || 0), 0);
    const totalOutliers = Object.values(outliers).reduce((s, v) => s + (v.iqr_outlier_count || 0), 0);
    const totalInvalid = Object.values(inv).reduce((s, v) => s + (v.count || 0), 0);
    return [
      { name: 'Missing', value: totalMissing || 0, fill: C.rose },
      { name: 'Duplicates', value: dup.duplicate_count || 0, fill: C.amber },
      { name: 'Outliers', value: totalOutliers || 0, fill: C.purple },
      { name: 'Invalid', value: totalInvalid || 0, fill: C.indigo },
    ].filter(d => d.value > 0);
  }, [report]);

  // ── 4. Column Classification (Donut) ──
  const columnTypes = useMemo(() => {
    const cls = report?.column_classifications?.column_classifications || report?.column_classifications || {};
    const counts = {};
    Object.values(cls).forEach(t => { counts[t] = (counts[t] || 0) + 1; });
    const colors = { Numerical: C.cyan, Categorical: C.emerald, DateTime: C.purple, Boolean: C.amber, Other: C.orange };
    return Object.entries(counts).map(([k, v]) => ({ name: k, value: v, fill: colors[k] || C.teal }));
  }, [report]);

  // ── 5. Duplicates Info ──
  const dupInfo = useMemo(() => report?.duplicates || {}, [report]);

  // ── 6. Type Issues ──
  const typeIssues = useMemo(() => {
    const ti = report?.type_issues?.type_issues || {};
    return Object.entries(ti).map(([col, info]) => {
      const message = Array.isArray(info) ? info.join(', ') : (info.suggested_type ? `${info.current_type} → ${info.suggested_type}` : String(info));
      return { col, message };
    });
  }, [report]);

  // ── 7. Outliers per Column (Bar) ──
  const outlierData = useMemo(() => {
    const oa = report?.outliers?.outlier_analysis || {};
    return Object.entries(oa)
      .filter(([_, v]) => (v.iqr_outlier_count || 0) > 0)
      .map(([col, v]) => ({ name: col.length > 12 ? col.slice(0, 12) + '…' : col, count: v.iqr_outlier_count || 0 }))
      .sort((a, b) => b.count - a.count).slice(0, 8);
  }, [report]);

  // ── 8. Invalid Entries ──
  const invalidData = useMemo(() => {
    const inv = report?.invalid_entries?.invalid_entries || {};
    return Object.entries(inv).flatMap(([col, issues]) => {
      if (Array.isArray(issues)) {
        return issues.map(i => ({ col, count: i.count || 0, condition: i.type || 'Invalid' }));
      }
      return [{ col, count: issues.count || 0, condition: issues.condition || 'Invalid' }];
    });
  }, [report]);

  // ── 9. Basic Info ──
  const basicInfo = report?.basic_info || {};

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
      {/* ── Radar: Quality Dimensions ── */}
      <ChartCard title="① Quality Dimensions" delay={0.05}>
        <ResponsiveContainer width="100%" height={280}>
          <RadarChart data={qualityData} cx="50%" cy="50%" outerRadius="65%">
            <PolarGrid stroke="rgba(255,255,255,0.08)" />
            <PolarAngleAxis dataKey="dim" tick={{ fill: '#e0e7ff', fontSize: 13, fontWeight: 600 }} />
            <PolarRadiusAxis angle={30} domain={[0, 100]} tick={{ fill: '#9ca3af', fontSize: 10 }} axisLine={false} />
            <Radar dataKey="score" stroke={C.cyan} fill={C.cyan} fillOpacity={0.2} strokeWidth={2.5} dot={{ r: 5, fill: C.cyan, stroke: '#0a0e27', strokeWidth: 2 }} />
            <Tooltip contentStyle={ttip} formatter={(v) => `${v}%`} />
          </RadarChart>
        </ResponsiveContainer>
        <div className="grid grid-cols-2 gap-2 mt-2">
          {qualityData.map((d, i) => <StatPill key={i} label={d.dim} value={`${d.score}%`} color={[C.cyan, C.emerald, C.purple, C.amber][i]} />)}
        </div>
      </ChartCard>

      {/* ── Bar: Missing Values ── */}
      <ChartCard title="② Missing Values by Column" delay={0.1}>
        {missingData.length > 0 ? (
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={missingData} layout="vertical" margin={{ left: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" horizontal={false} />
              <XAxis type="number" tick={{ fill: '#9ca3af', fontSize: 11 }} unit="%" />
              <YAxis type="category" dataKey="name" tick={{ fill: '#e0e7ff', fontSize: 11 }} width={90} />
              <Tooltip contentStyle={ttip} formatter={(v, _, p) => [`${v}% (${p.payload.count} values)`, 'Missing']} />
              <Bar dataKey="pct" radius={[0, 6, 6, 0]} maxBarSize={18} fill={C.rose} />
            </BarChart>
          </ResponsiveContainer>
        ) : <div className="h-[280px] flex items-center justify-center text-cyber-text-dim text-sm">✓ No missing values detected</div>}
      </ChartCard>

      {/* ── Donut: Issues Breakdown ── */}
      <ChartCard title="③ Issues Breakdown" delay={0.15}>
        {issuesData.length > 0 ? (
          <div className="flex items-center">
            <ResponsiveContainer width="55%" height={260}>
              <PieChart><Pie data={issuesData} cx="50%" cy="50%" innerRadius={50} outerRadius={80} paddingAngle={4} dataKey="value" strokeWidth={0}>
                {issuesData.map((e, i) => <Cell key={i} fill={e.fill} />)}
              </Pie><Tooltip contentStyle={ttip} itemStyle={{ color: '#e0e7ff' }} labelStyle={{ color: '#9ca3af' }} /></PieChart>
            </ResponsiveContainer>
            <div className="flex-1 space-y-2">
              {issuesData.map((d, i) => <StatPill key={i} label={d.name} value={d.value.toLocaleString()} color={d.fill} />)}
            </div>
          </div>
        ) : <div className="h-[260px] flex items-center justify-center text-cyber-text-dim text-sm">✓ No issues detected</div>}
      </ChartCard>

      {/* ── Donut: Column Types ── */}
      <ChartCard title="④ Column Classification" delay={0.2}>
        {columnTypes.length > 0 ? (
          <div className="flex items-center">
            <ResponsiveContainer width="55%" height={260}>
              <PieChart><Pie data={columnTypes} cx="50%" cy="50%" innerRadius={50} outerRadius={80} paddingAngle={4} dataKey="value" strokeWidth={0}>
                {columnTypes.map((e, i) => <Cell key={i} fill={e.fill} />)}
              </Pie><Tooltip contentStyle={ttip} itemStyle={{ color: '#e0e7ff' }} labelStyle={{ color: '#9ca3af' }} /></PieChart>
            </ResponsiveContainer>
            <div className="flex-1 space-y-2">
              {columnTypes.map((d, i) => <StatPill key={i} label={d.name} value={`${d.value} cols`} color={d.fill} />)}
            </div>
          </div>
        ) : <div className="h-[260px] flex items-center justify-center text-cyber-text-dim text-sm">No data</div>}
      </ChartCard>

      {/* ── Bar: Outliers per Column ── */}
      <ChartCard title="⑤ Outliers by Column" delay={0.25}>
        {outlierData.length > 0 ? (
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={outlierData} margin={{ bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" vertical={false} />
              <XAxis dataKey="name" tick={{ fill: '#e0e7ff', fontSize: 11 }} />
              <YAxis tick={{ fill: '#9ca3af', fontSize: 11 }} />
              <Tooltip contentStyle={ttip} />
              <Bar dataKey="count" radius={[6, 6, 0, 0]} maxBarSize={30} fill="url(#outlierGrad)" />
              <defs><linearGradient id="outlierGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={C.purple} /><stop offset="100%" stopColor={C.indigo} /></linearGradient></defs>
            </BarChart>
          </ResponsiveContainer>
        ) : <div className="h-[260px] flex items-center justify-center text-cyber-text-dim text-sm">✓ No outliers detected</div>}
      </ChartCard>

      {/* ── Duplicates Summary ── */}
      <ChartCard title="⑥ Duplicate Records" delay={0.3}>
        <div className="flex flex-col gap-4 h-[260px] justify-center">
          <div className="grid grid-cols-2 gap-3">
            <div className="p-4 rounded-xl bg-cyber-darker/50 text-center">
              <p className="text-2xl font-display font-bold text-amber-400">{dupInfo.duplicate_count || 0}</p>
              <p className="text-xs text-cyber-text-dim mt-1">Duplicate Rows</p>
            </div>
            <div className="p-4 rounded-xl bg-cyber-darker/50 text-center">
              <p className="text-2xl font-display font-bold text-cyan-400">{dupInfo.duplicate_pct != null ? `${Math.round(dupInfo.duplicate_pct * 10) / 10}%` : '0%'}</p>
              <p className="text-xs text-cyber-text-dim mt-1">Of Total Data</p>
            </div>
          </div>
          <div className="p-3 rounded-xl bg-cyber-darker/30 text-center">
            <p className="text-sm text-cyber-text-dim">Total Rows: <span className="text-cyber-text font-semibold">{basicInfo.rows?.toLocaleString() || '—'}</span></p>
          </div>
        </div>
      </ChartCard>

      {/* ── Type Issues Table ── */}
      <ChartCard title="⑦ Data Type Issues" delay={0.35}>
        {typeIssues.length > 0 ? (
          <div className="max-h-[260px] overflow-y-auto space-y-2">
            {typeIssues.map((t, i) => (
              <div key={i} className="flex items-center gap-3 p-3 rounded-lg bg-cyber-darker/40">
                <span className="text-sm text-cyber-text font-medium flex-1 truncate">{t.col}</span>
                <span className="text-xs text-amber-400 bg-amber-500/10 px-2 py-1 rounded">{t.message}</span>
              </div>
            ))}
          </div>
        ) : <div className="h-[260px] flex items-center justify-center text-cyber-text-dim text-sm">✓ No type issues detected</div>}
      </ChartCard>

      {/* ── Invalid Entries Table ── */}
      <ChartCard title="⑧ Invalid Entries" delay={0.4}>
        {invalidData.length > 0 ? (
          <div className="max-h-[260px] overflow-y-auto space-y-2">
            {invalidData.map((d, i) => (
              <div key={i} className="flex items-center gap-3 p-3 rounded-lg bg-cyber-darker/40">
                <span className="text-sm text-cyber-text font-medium flex-1 truncate">{d.col}</span>
                <span className="text-xs text-amber-400">{d.condition.replace(/_/g, ' ')}</span>
                <span className="text-sm font-semibold text-rose-400">{d.count} entries</span>
              </div>
            ))}
          </div>
        ) : <div className="h-[260px] flex items-center justify-center text-cyber-text-dim text-sm">✓ No invalid entries detected</div>}
      </ChartCard>

      {/* ── Basic Dataset Info (full-width) ── */}
      <ChartCard title="⑨ Dataset Overview" delay={0.45} span="md:col-span-2">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="p-3 rounded-xl bg-cyber-darker/40">
            <p className="text-xs text-cyber-text-dim mb-1">Rows</p>
            <p className="text-sm text-cyber-text font-medium truncate">{basicInfo.rows?.toLocaleString() || '—'}</p>
          </div>
          <div className="p-3 rounded-xl bg-cyber-darker/40">
            <p className="text-xs text-cyber-text-dim mb-1">Columns</p>
            <p className="text-sm text-cyber-text font-medium truncate">{basicInfo.columns || '—'}</p>
          </div>
          <div className="p-3 rounded-xl bg-cyber-darker/40 col-span-2">
            <p className="text-xs text-cyber-text-dim mb-1">Memory Usage</p>
            <p className="text-sm text-cyber-text font-medium truncate">{basicInfo.memory_usage_mb ? `${basicInfo.memory_usage_mb} MB` : '—'}</p>
          </div>
          <div className="p-3 rounded-xl bg-cyber-darker/40 col-span-2 md:col-span-4">
            <p className="text-xs text-cyber-text-dim mb-2">Column Names</p>
            <div className="flex flex-wrap gap-2">
              {(basicInfo.column_names || []).map((col, idx) => (
                <span key={idx} className="text-xs text-cyber-accent bg-cyber-accent/10 px-2 py-1 rounded-md border border-cyber-accent/20">
                  {col}
                </span>
              ))}
              {!(basicInfo.column_names?.length) && <span className="text-sm text-cyber-text-dim">—</span>}
            </div>
          </div>
        </div>
      </ChartCard>
    </div>
  );
}
