import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { MessageSquare, LogOut, Wifi, WifiOff, User } from 'lucide-react';
import { useStore } from '../store';
import { Logo } from './Logo';
import * as api from '../api';

export function Navbar() {
  const navigate = useNavigate();
  const user = useStore((s) => s.user);
  const currentFile = useStore((s) => s.currentFile);
  const cleaningStatus = useStore((s) => s.cleaningStatus);
  const wsConnected = useStore((s) => s.wsConnected);
  const sessionId = useStore((s) => s.sessionId);
  const showChat = useStore((s) => s.showChat);
  const setShowChat = useStore((s) => s.setShowChat);
  const logout = useStore((s) => s.logout);
  const [showMenu, setShowMenu] = useState(false);

  const handleLogout = async () => {
    try {
      await api.logoutUser();
    } catch (e) {}
    logout();
    navigate('/');
  };

  return (
    <motion.nav
      className="sticky top-0 z-50 backdrop-blur-xl bg-cyber-dark/80 border-b border-white/5"
      initial={{ y: -100 }}
      animate={{ y: 0 }}
      transition={{ duration: 0.3 }}
    >
      <div className="max-w-7xl mx-auto px-6 py-3 flex items-center justify-between">
        {/* Left: Logo */}
        <Logo size="sm" />

        {/* Center: File & Status */}
        <div className="hidden md:flex items-center gap-4">
          {currentFile && (
            <div className="flex items-center gap-3 px-4 py-1.5 rounded-full bg-cyber-border/30 border border-cyber-border/50">
              <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-sm text-cyber-text font-medium">{currentFile}</span>
              {cleaningStatus && (
                <>
                  <div className="w-px h-4 bg-cyber-border" />
                  <span className="text-xs text-cyber-accent capitalize">{cleaningStatus}</span>
                </>
              )}
            </div>
          )}
        </div>

        {/* Right: Actions */}
        <div className="flex items-center gap-3">
          {/* WebSocket indicator - only show when cleaning is active */}
          {sessionId && cleaningStatus && ['running', 'waiting_for_human', 'complete'].includes(cleaningStatus) && (
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-cyber-border/20">
              {wsConnected ? (
                <>
                  <Wifi className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-[10px] text-emerald-400 font-medium">Live</span>
                </>
              ) : (
                <>
                  <WifiOff className="w-3.5 h-3.5 text-red-400" />
                  <span className="text-[10px] text-red-400 font-medium">Offline</span>
                </>
              )}
            </div>
          )}

          {/* Chat toggle */}
          {sessionId && (
            <button
              onClick={() => setShowChat(!showChat)}
              className={`p-2 rounded-lg transition-all ${showChat ? 'bg-cyber-accent text-cyber-dark' : 'hover:bg-cyber-border text-cyber-text-dim hover:text-cyber-accent'}`}
              title="AI Assistant"
            >
              <MessageSquare className="w-4.5 h-4.5" />
            </button>
          )}

          {/* User Menu */}
          <div className="relative">
            <button
              onClick={() => setShowMenu(!showMenu)}
              className="flex items-center gap-2 p-1.5 rounded-lg hover:bg-cyber-border/50 transition-colors"
            >
              {user?.photo ? (
                <img src={user.photo} alt="" className="w-8 h-8 rounded-full border-2 border-cyber-accent/30" />
              ) : (
                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-cyan-500 to-emerald-500 flex items-center justify-center text-white font-bold text-sm">
                  {(user?.displayName || 'G')[0].toUpperCase()}
                </div>
              )}
            </button>

            {showMenu && (
              <motion.div
                className="absolute right-0 top-12 w-56 rounded-xl border border-cyber-border bg-cyber-card/95 backdrop-blur-xl shadow-2xl p-2 z-50"
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                onClick={() => setShowMenu(false)}
              >
                <div className="px-3 py-2 mb-1 border-b border-cyber-border/50">
                  <p className="text-sm font-medium text-cyber-text truncate">{user?.displayName || 'Guest'}</p>
                  <p className="text-xs text-cyber-text-dim truncate">{user?.email}</p>
                </div>
                <button
                  onClick={() => { navigate('/upload'); setShowMenu(false); }}
                  className="w-full text-left px-3 py-2 text-sm text-cyber-text-dim hover:text-cyber-text hover:bg-cyber-border/30 rounded-lg transition-colors"
                >
                  New Upload
                </button>
                <button
                  onClick={handleLogout}
                  className="w-full text-left px-3 py-2 text-sm text-red-400 hover:bg-red-500/10 rounded-lg transition-colors flex items-center gap-2"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign out
                </button>
              </motion.div>
            )}
          </div>
        </div>
      </div>
    </motion.nav>
  );
}
