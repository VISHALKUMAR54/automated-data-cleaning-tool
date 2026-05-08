import { motion } from 'framer-motion';

export function DataPreview({ data, className = '' }) {
  if (!data || !data.columns || !data.rows) {
    return (
      <div className={`text-center text-cyber-text-dim py-8 ${className}`}>
        No data available
      </div>
    );
  }

  const columns = data.columns.slice(0, 3);
  const rows = data.rows.slice(0, 5);

  return (
    <motion.div
      className={`overflow-x-auto ${className}`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
    >
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-cyber-border">
            {columns.map((col, idx) => (
              <th
                key={idx}
                className="px-4 py-3 text-left font-semibold text-cyber-accent"
              >
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, ridx) => (
            <motion.tr
              key={ridx}
              className="border-b border-cyber-border/50 hover:bg-cyber-border/20"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: ridx * 0.05 }}
            >
              {columns.map((col, cidx) => (
                <td key={cidx} className="px-4 py-3 text-cyber-text">
                  {String(row[col] || '-').slice(0, 50)}
                  {String(row[col] || '').length > 50 ? '...' : ''}
                </td>
              ))}
            </motion.tr>
          ))}
        </tbody>
      </table>
    </motion.div>
  );
}
