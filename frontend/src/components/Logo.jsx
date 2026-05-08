import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';

export function Logo({ size = 'md', clickable = true }) {
  const navigate = useNavigate();
  const sizes = {
    sm: { icon: 24, text: 'text-lg' },
    md: { icon: 32, text: 'text-xl' },
    lg: { icon: 48, text: 'text-3xl' },
  };
  const s = sizes[size] || sizes.md;

  return (
    <motion.div
      className={`flex items-center gap-2 ${clickable ? 'cursor-pointer' : ''} select-none`}
      onClick={() => clickable && navigate('/')}
      whileHover={clickable ? { scale: 1.03 } : {}}
      whileTap={clickable ? { scale: 0.97 } : {}}
    >
      <svg
        width={s.icon}
        height={s.icon}
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        {/* Outer hexagon */}
        <motion.path
          d="M24 2L44 14V34L24 46L4 34V14L24 2Z"
          stroke="url(#logoGrad)"
          strokeWidth="2.5"
          fill="none"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 1.5, ease: 'easeInOut' }}
        />
        {/* Inner data crystal */}
        <motion.path
          d="M24 10L36 18V30L24 38L12 30V18L24 10Z"
          fill="url(#logoFill)"
          opacity="0.15"
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ delay: 0.5, duration: 0.5 }}
        />
        {/* Center node */}
        <motion.circle
          cx="24"
          cy="24"
          r="4"
          fill="url(#logoGrad)"
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ delay: 0.8, type: 'spring' }}
        />
        {/* Data lines */}
        <motion.line x1="24" y1="20" x2="24" y2="10" stroke="#00d4ff" strokeWidth="1.5" opacity="0.6" />
        <motion.line x1="24" y1="28" x2="24" y2="38" stroke="#00f5a0" strokeWidth="1.5" opacity="0.6" />
        <motion.line x1="20" y1="22" x2="12" y2="18" stroke="#00d4ff" strokeWidth="1.5" opacity="0.4" />
        <motion.line x1="28" y1="22" x2="36" y2="18" stroke="#00f5a0" strokeWidth="1.5" opacity="0.4" />
        <motion.line x1="20" y1="26" x2="12" y2="30" stroke="#a855f7" strokeWidth="1.5" opacity="0.4" />
        <motion.line x1="28" y1="26" x2="36" y2="30" stroke="#00d4ff" strokeWidth="1.5" opacity="0.4" />
        {/* Small nodes */}
        <circle cx="24" cy="10" r="2" fill="#00d4ff" />
        <circle cx="36" cy="18" r="2" fill="#00f5a0" />
        <circle cx="36" cy="30" r="2" fill="#00d4ff" />
        <circle cx="24" cy="38" r="2" fill="#00f5a0" />
        <circle cx="12" cy="30" r="2" fill="#a855f7" />
        <circle cx="12" cy="18" r="2" fill="#00d4ff" />
        <defs>
          <linearGradient id="logoGrad" x1="4" y1="2" x2="44" y2="46">
            <stop offset="0%" stopColor="#00d4ff" />
            <stop offset="50%" stopColor="#00f5a0" />
            <stop offset="100%" stopColor="#a855f7" />
          </linearGradient>
          <linearGradient id="logoFill" x1="12" y1="10" x2="36" y2="38">
            <stop offset="0%" stopColor="#00d4ff" />
            <stop offset="100%" stopColor="#00f5a0" />
          </linearGradient>
        </defs>
      </svg>
      <div className="flex flex-col leading-none">
        <span className={`${s.text} font-display font-bold gradient-text`}>
          DataForge
        </span>
        <span className="text-[10px] font-medium tracking-[0.3em] uppercase text-cyber-accent/60">
          AI Engine
        </span>
      </div>
    </motion.div>
  );
}
