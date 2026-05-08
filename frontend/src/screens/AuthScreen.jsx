import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Logo } from '../components/Logo';
import { useStore } from '../store';
import * as api from '../api';
import { LoadingSpinner } from '../components/Loaders';
import { Mail, Lock, User, ArrowRight, AlertCircle } from 'lucide-react';

export function AuthScreen() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const setUser = useStore((s) => s.setUser);
  
  const [isLogin, setIsLogin] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(searchParams.get('error') === 'auth_failed' ? 'Authentication failed. Please try again.' : null);
  
  const [formData, setFormData] = useState({
    email: '',
    password: '',
    displayName: ''
  });

  const handleGoogleLogin = () => {
    window.location.href = 'http://localhost:4000/auth/google';
  };

  const handleGuestLogin = () => {
    setUser({
      id: 'guest',
      displayName: 'Guest User',
      email: 'guest@dataforge.ai',
      photo: null,
      isGuest: true,
    });
    navigate('/upload');
  };

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
    setError(null);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.email || !formData.password) {
      setError('Email and password are required');
      return;
    }

    setLoading(true);
    try {
      if (isLogin) {
        const user = await api.loginUser(formData.email, formData.password);
        setUser(user);
        navigate('/upload');
      } else {
        if (!formData.displayName) {
          setError('Display name is required for signup');
          setLoading(false);
          return;
        }
        const user = await api.signupUser(formData.email, formData.password, formData.displayName);
        setUser(user);
        navigate('/upload');
      }
    } catch (err) {
      setError(err.response?.data?.error || 'An error occurred during authentication');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-6 relative">
      {/* Background effects */}
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-1/3 left-1/3 w-80 h-80 bg-cyan-500/5 rounded-full blur-[100px]" />
        <div className="absolute bottom-1/3 right-1/3 w-80 h-80 bg-purple-500/5 rounded-full blur-[100px]" />
      </div>

      <motion.div
        className="relative z-10 w-full max-w-md"
        initial={{ opacity: 0, y: 30 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
      >
        {/* Logo */}
        <div className="flex justify-center mb-8">
          <Logo size="lg" />
        </div>

        {/* Card */}
        <div className="rounded-2xl border border-cyber-border/50 bg-cyber-card/60 backdrop-blur-xl p-8 shadow-[0_0_60px_rgba(0,212,255,0.05)]">
          <div className="text-center mb-8">
            <h1 className="text-2xl font-display font-bold text-cyber-text mb-2">
              {isLogin ? 'Welcome back' : 'Create an account'}
            </h1>
            <p className="text-sm text-cyber-text-dim">
              {isLogin ? 'Sign in to continue to your dashboard' : 'Join DataForge AI to start cleaning data'}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4 mb-6">
            <AnimatePresence mode="wait">
              {!isLogin && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="relative"
                >
                  <User className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-cyber-text-dim" />
                  <input
                    type="text"
                    name="displayName"
                    placeholder="Display Name"
                    value={formData.displayName}
                    onChange={handleChange}
                    className="w-full pl-12 pr-4 py-3 rounded-xl bg-cyber-darker/50 border border-cyber-border focus:border-cyan-500/50 focus:ring-1 focus:ring-cyan-500/50 outline-none text-sm text-cyber-text transition-all"
                  />
                </motion.div>
              )}
            </AnimatePresence>

            <div className="relative">
              <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-cyber-text-dim" />
              <input
                type="email"
                name="email"
                placeholder="Email address"
                value={formData.email}
                onChange={handleChange}
                className="w-full pl-12 pr-4 py-3 rounded-xl bg-cyber-darker/50 border border-cyber-border focus:border-cyan-500/50 focus:ring-1 focus:ring-cyan-500/50 outline-none text-sm text-cyber-text transition-all"
              />
            </div>

            <div className="relative">
              <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-cyber-text-dim" />
              <input
                type="password"
                name="password"
                placeholder="Password"
                value={formData.password}
                onChange={handleChange}
                className="w-full pl-12 pr-4 py-3 rounded-xl bg-cyber-darker/50 border border-cyber-border focus:border-cyan-500/50 focus:ring-1 focus:ring-cyan-500/50 outline-none text-sm text-cyber-text transition-all"
              />
            </div>

            {error && (
              <div className="flex items-center gap-2 text-rose-400 text-sm p-3 rounded-lg bg-rose-500/10 border border-rose-500/20">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-500 text-white font-semibold text-sm hover:shadow-[0_0_20px_rgba(0,212,255,0.3)] transition-all disabled:opacity-50"
            >
              {loading ? <LoadingSpinner /> : (
                <>
                  {isLogin ? 'Sign In' : 'Sign Up'}
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          {/* Toggle Login/Signup */}
          <div className="text-center mb-6">
            <p className="text-sm text-cyber-text-dim">
              {isLogin ? "Don't have an account? " : "Already have an account? "}
              <button
                type="button"
                onClick={() => { setIsLogin(!isLogin); setError(null); }}
                className="text-cyan-400 hover:text-cyan-300 font-medium transition-colors"
              >
                {isLogin ? 'Sign Up' : 'Sign In'}
              </button>
            </p>
          </div>

          {/* Divider */}
          <div className="flex items-center gap-4 mb-6">
            <div className="flex-1 h-px bg-cyber-border" />
            <span className="text-xs text-cyber-text-dim uppercase tracking-wider">or</span>
            <div className="flex-1 h-px bg-cyber-border" />
          </div>

          {/* Google Sign In */}
          <motion.button
            onClick={handleGoogleLogin}
            className="w-full flex items-center justify-center gap-3 px-6 py-3.5 rounded-xl bg-white text-gray-800 font-semibold text-sm hover:bg-gray-50 transition-all duration-300 shadow-lg hover:shadow-xl mb-4"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
          >
            <svg width="20" height="20" viewBox="0 0 48 48">
              <path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3C33.9 33.4 29.4 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 8 3.1l5.7-5.7C34 6 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.2-2.7-.4-3.9z"/>
              <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.5 15.5 18.8 12 24 12c3.1 0 5.8 1.2 8 3.1l5.7-5.7C34 6 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/>
              <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.2 26.7 36 24 36c-5.4 0-9.9-3.6-11.3-8.5l-6.5 5C9.5 38.9 16.2 44 24 44z"/>
              <path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.3-2.2 4.2-4.1 5.6l6.2 5.2C36.7 39.6 44 34 44 24c0-1.3-.2-2.7-.4-3.9z"/>
            </svg>
            Continue with Google
          </motion.button>

          {/* Guest bypass */}
          <button
            onClick={handleGuestLogin}
            className="w-full px-6 py-3 rounded-xl border border-cyber-border text-cyber-text-dim text-sm hover:border-cyber-accent/50 hover:text-cyber-text transition-all duration-300"
          >
            Continue as Guest (Try Demo)
          </button>
        </div>

        {/* Back link */}
        <div className="text-center mt-6">
          <button
            onClick={() => navigate('/')}
            className="text-sm text-cyber-text-dim hover:text-cyber-accent transition-colors"
          >
            ← Back to home
          </button>
        </div>
      </motion.div>
    </div>
  );
}
