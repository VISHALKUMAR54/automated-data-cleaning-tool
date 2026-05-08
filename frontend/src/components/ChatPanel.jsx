import { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Send, MessageSquare, Loader2, X, Sparkles, Bot, User } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useStore } from '../store';
import * as api from '../api';

// Simple markdown renderer for bold, italic, bullet points
function renderMarkdown(text) {
  if (!text) return text;
  // Split by newlines to handle multi-line
  const lines = text.split('\n');
  return lines.map((line, i) => {
    // Replace **bold** with <strong>
    let parts = line.split(/(\*\*[^*]+\*\*)/g);
    const rendered = parts.map((part, j) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return <strong key={j} className="font-semibold">{part.slice(2, -2)}</strong>;
      }
      // Replace *italic* with <em>
      const italicParts = part.split(/(\*[^*]+\*)/g);
      return italicParts.map((ip, k) => {
        if (ip.startsWith('*') && ip.endsWith('*') && !ip.startsWith('**')) {
          return <em key={`${j}-${k}`}>{ip.slice(1, -1)}</em>;
        }
        return ip;
      });
    });
    return <span key={i}>{rendered}{i < lines.length - 1 && <br />}</span>;
  });
}

// Simple client-side command detection
function detectCommand(msg) {
  const lower = msg.toLowerCase().trim();
  if (/^(go to|navigate to|open)\s+(upload|home)/.test(lower)) return { nav: '/upload' };
  if (/^(go to|navigate to|open)\s+clean/.test(lower)) return { nav: '/cleaning' };
  if (/^(go to|navigate to|open)\s+(results|completion|done)/.test(lower)) return { nav: '/completion' };
  if (/^start\s+clean.*\s+auto/.test(lower)) return { action: 'start_cleaning', mode: 'automated' };
  if (/^start\s+clean.*\s+super/.test(lower)) return { action: 'start_cleaning', mode: 'supervised' };
  if (/^(clean|start clean|clean my data|clean the data|clean dataset|clean this)/.test(lower)) return { action: 'start_cleaning', mode: 'automated' };
  if (/^(approve|yes|ok)\s*$/.test(lower)) return { action: 'approve' };
  if (/^skip\s*$/.test(lower)) return { action: 'skip' };
  return null;
}

export function ChatPanel({ isOpen, onClose }) {
  const navigate = useNavigate();
  const sessionId = useStore((s) => s.sessionId);
  const chatMessages = useStore((s) => s.chatMessages);
  const addChatMessage = useStore((s) => s.addChatMessage);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const messagesEndRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [chatMessages]);

  const handleSendMessage = async () => {
    if (!input.trim() || !sessionId) return;

    const userMessage = input;
    setInput('');
    addChatMessage({ type: 'user', content: userMessage });

    const cmd = detectCommand(userMessage);
    if (cmd) {
      if (cmd.nav) {
        addChatMessage({ type: 'system', content: `Navigating to ${cmd.nav}...` });
        navigate(cmd.nav);
        return;
      }
      if (cmd.action === 'start_cleaning') {
        addChatMessage({ type: 'system', content: `Starting cleaning in ${cmd.mode} mode...` });
        useStore.getState().setMode(cmd.mode);
        try {
          await api.startCleaning(sessionId, cmd.mode);
          navigate('/cleaning');
        } catch (e) {
          addChatMessage({ type: 'error', content: `Failed: ${e.message}` });
        }
        return;
      }
      if (cmd.action === 'approve' || cmd.action === 'skip') {
        addChatMessage({ type: 'system', content: `Sending ${cmd.action} decision...` });
        try {
          await api.resumeCleaning(sessionId, cmd.action);
        } catch (e) {
          addChatMessage({ type: 'error', content: `Failed: ${e.message}` });
        }
        return;
      }
    }

    try {
      setLoading(true);
      const response = await api.sendChatMessage(sessionId, userMessage);
      addChatMessage({ type: 'assistant', content: response.reply || response.message || 'No response.' });
    } catch (error) {
      console.error('Chat error:', error);
      addChatMessage({
        type: 'error',
        content: 'Failed to send message. Please try again.',
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div
            className="fixed inset-0 bg-black/50 z-30 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.div
            className="fixed right-0 top-0 h-full w-[400px] max-w-[90vw] z-40"
            initial={{ x: 420 }}
            animate={{ x: 0 }}
            exit={{ x: 420 }}
            transition={{ type: 'spring', stiffness: 300, damping: 30 }}
          >
            <div className="h-full flex flex-col bg-cyber-dark/95 backdrop-blur-xl border-l border-cyber-border/50 shadow-2xl">
              {/* Header */}
              <div className="flex items-center justify-between p-4 border-b border-cyber-border/30">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-purple-500/20 to-cyan-500/20 border border-cyber-border/30 flex items-center justify-center">
                    <Sparkles className="w-4 h-4 text-cyber-accent" />
                  </div>
                  <div>
                    <h2 className="text-sm font-display font-bold text-cyber-text">DataForge AI</h2>
                    <p className="text-[10px] text-emerald-400 flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      Online
                    </p>
                  </div>
                </div>
                <button
                  onClick={onClose}
                  className="p-2 rounded-lg hover:bg-cyber-border/30 text-cyber-text-dim hover:text-cyber-text transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Messages */}
              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {chatMessages.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-full text-center px-6">
                    <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-purple-500/10 to-cyan-500/10 border border-cyber-border/30 flex items-center justify-center mb-4">
                      <Bot className="w-8 h-8 text-cyber-accent/40" />
                    </div>
                    <p className="text-sm text-cyber-text font-medium mb-2">How can I help?</p>
                    <p className="text-xs text-cyber-text-dim leading-relaxed">
                      Ask about your data quality, cleaning recommendations, or use commands like "approve", "skip", "go to cleaning".
                    </p>
                    {/* Quick actions */}
                    <div className="mt-6 space-y-2 w-full">
                      {[
                        'What issues were found?',
                        'Start cleaning automated',
                        'Go to upload',
                      ].map((q, i) => (
                        <button
                          key={i}
                          onClick={() => { setInput(q); }}
                          className="w-full px-3 py-2 text-left text-xs text-cyber-text-dim bg-cyber-border/20 border border-cyber-border/30 rounded-lg hover:bg-cyber-accent/10 hover:text-cyber-accent hover:border-cyber-accent/30 transition-all"
                        >
                          {q}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  chatMessages.map((msg, idx) => (
                    <motion.div
                      key={idx}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      className={`flex gap-2.5 ${msg.type === 'user' ? 'flex-row-reverse' : 'flex-row'}`}
                    >
                      {/* Avatar */}
                      {msg.type !== 'user' && (
                        <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-purple-500/20 to-cyan-500/20 border border-cyber-border/30 flex items-center justify-center flex-shrink-0 mt-0.5">
                          <Bot className="w-3.5 h-3.5 text-cyber-accent" />
                        </div>
                      )}
                      {msg.type === 'user' && (
                        <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-cyan-500/20 to-emerald-500/20 border border-cyber-border/30 flex items-center justify-center flex-shrink-0 mt-0.5">
                          <User className="w-3.5 h-3.5 text-emerald-400" />
                        </div>
                      )}
                      {/* Message bubble */}
                      <div
                        className={`max-w-[80%] px-3.5 py-2.5 rounded-2xl text-sm leading-relaxed ${
                          msg.type === 'user'
                            ? 'bg-gradient-to-r from-cyan-500/90 to-emerald-500/90 text-white rounded-tr-md'
                            : msg.type === 'error'
                            ? 'bg-red-900/20 text-red-300 border border-red-700/30 rounded-tl-md'
                            : msg.type === 'system'
                            ? 'bg-amber-900/20 text-amber-300 border border-amber-700/20 rounded-tl-md text-xs'
                            : 'bg-cyber-card/80 text-cyber-text border border-cyber-border/30 rounded-tl-md'
                        }`}
                      >
                        {msg.type === 'assistant' ? renderMarkdown(msg.content) : msg.content}
                      </div>
                    </motion.div>
                  ))
                )}
                {loading && (
                  <div className="flex gap-2.5">
                    <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-purple-500/20 to-cyan-500/20 border border-cyber-border/30 flex items-center justify-center flex-shrink-0">
                      <Bot className="w-3.5 h-3.5 text-cyber-accent" />
                    </div>
                    <div className="bg-cyber-card/80 border border-cyber-border/30 px-4 py-3 rounded-2xl rounded-tl-md">
                      <div className="flex gap-1.5">
                        {[0,1,2].map(i => (
                          <motion.div
                            key={i}
                            className="w-2 h-2 bg-cyber-accent/60 rounded-full"
                            animate={{ y: [0, -6, 0] }}
                            transition={{ duration: 0.6, delay: i * 0.15, repeat: Infinity }}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Input */}
              <div className="p-4 border-t border-cyber-border/30 bg-cyber-dark/50">
                <div className="flex gap-2 items-end">
                  <input
                    type="text"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && handleSendMessage()}
                    placeholder="Ask about your data..."
                    className="flex-1 bg-cyber-card/60 border border-cyber-border/40 rounded-xl px-4 py-2.5 text-sm text-cyber-text placeholder-cyber-text-dim focus:outline-none focus:border-cyber-accent/50 focus:ring-1 focus:ring-cyber-accent/20 transition-all"
                    disabled={loading}
                  />
                  <motion.button
                    onClick={handleSendMessage}
                    disabled={loading || !input.trim()}
                    className="p-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 text-white disabled:opacity-30 disabled:cursor-not-allowed shadow-lg shadow-cyan-500/20 transition-all"
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                  >
                    <Send className="w-4 h-4" />
                  </motion.button>
                </div>
                <p className="text-[10px] text-cyber-text-dim/50 mt-2 text-center">
                  Try: "approve" · "skip" · "go to cleaning" · "what issues were found?"
                </p>
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
