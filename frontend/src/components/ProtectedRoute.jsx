import { useEffect } from 'react';
import { Navigate } from 'react-router-dom';
import { useStore } from '../store';
import * as api from '../api';
import { LoadingSpinner } from './Loaders';

export function ProtectedRoute({ children }) {
  const user = useStore((s) => s.user);
  const isAuthenticated = useStore((s) => s.isAuthenticated);
  const authLoading = useStore((s) => s.authLoading);
  const setUser = useStore((s) => s.setUser);
  const setAuthLoading = useStore((s) => s.setAuthLoading);

  useEffect(() => {
    // Only check server auth if we're not already authenticated locally
    if (!isAuthenticated && authLoading) {
      api.checkAuth()
        .then((userData) => {
          // Server confirmed user is authenticated (e.g. Google OAuth session)
          setUser(userData);
        })
        .catch(() => {
          // Not authenticated server-side either
          setUser(null);
          setAuthLoading(false);
        });
    }
    // If already authenticated (e.g. guest login), skip the check
    if (isAuthenticated && authLoading) {
      setAuthLoading(false);
    }
  }, [isAuthenticated, authLoading, setUser, setAuthLoading]);

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <LoadingSpinner />
          <p className="text-sm text-cyber-text-dim">Checking authentication...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/auth" replace />;
  }

  return children;
}
