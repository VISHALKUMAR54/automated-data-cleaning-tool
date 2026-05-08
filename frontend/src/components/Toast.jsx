import { useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  CheckCircle,
  AlertCircle,
  Info,
  X,
  CheckSquare,
} from 'lucide-react';
import { useStore } from '../store';

function Toast({ id, type, message, onClose }) {
  useEffect(() => {
    const timer = setTimeout(onClose, 3000);
    return () => clearTimeout(timer);
  }, [onClose]);

  const icons = {
    success: <CheckCircle className="w-5 h-5 text-green-400" />,
    error: <AlertCircle className="w-5 h-5 text-red-400" />,
    info: <Info className="w-5 h-5 text-blue-400" />,
    warning: <AlertCircle className="w-5 h-5 text-yellow-400" />,
  };

  const bgColors = {
    success: 'bg-green-900/30 border-green-700/50',
    error: 'bg-red-900/30 border-red-700/50',
    info: 'bg-blue-900/30 border-blue-700/50',
    warning: 'bg-yellow-900/30 border-yellow-700/50',
  };

  return (
    <motion.div
      initial={{ x: 400, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: 400, opacity: 0 }}
      className={`flex items-center gap-3 px-4 py-3 rounded-lg border ${bgColors[type]} backdrop-blur-md`}
    >
      {icons[type]}
      <span className="text-sm text-cyber-text flex-1">{message}</span>
      <button onClick={onClose} className="p-1 hover:bg-white/10 rounded transition-colors">
        <X className="w-4 h-4" />
      </button>
    </motion.div>
  );
}

export function ToastContainer() {
  const toasts = useStore((s) => s.toasts || []);
  const removeToast = useStore((s) => s.removeToast || (() => {}));

  return (
    <AnimatePresence>
      <div className="fixed bottom-4 right-4 z-40 space-y-2 max-w-md">
        {toasts.map((toast) => (
          <Toast
            key={toast.id}
            {...toast}
            onClose={() => removeToast(toast.id)}
          />
        ))}
      </div>
    </AnimatePresence>
  );
}
