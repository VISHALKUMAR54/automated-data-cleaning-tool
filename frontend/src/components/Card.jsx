import { motion } from 'framer-motion';

export function Card({ children, className = '', ...props }) {
  return (
    <motion.div
      className={`bg-cyber-card border border-cyber-border rounded-xl backdrop-blur-md p-6 ${className}`}
      whileHover={{ borderColor: '#00d4ff' }}
      transition={{ duration: 0.2 }}
      {...props}
    >
      {children}
    </motion.div>
  );
}

export function GradientCard({ children, className = '', ...props }) {
  return (
    <motion.div
      className={`relative overflow-hidden rounded-xl border border-cyber-border bg-cyber-card/50 backdrop-blur-md ${className}`}
      whileHover={{
        borderColor: '#00d4ff',
      }}
      transition={{ duration: 0.2 }}
      {...props}
    >
      <div className="absolute inset-0 bg-gradient-to-br from-cyan-500/10 via-transparent to-pink-500/10 opacity-0 group-hover:opacity-100 transition-opacity" />
      <div className="relative">{children}</div>
    </motion.div>
  );
}
