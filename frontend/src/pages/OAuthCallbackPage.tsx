import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Loader2, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function OAuthCallbackPage() {
  const [params] = useSearchParams();
  const { loginWithToken } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const err = params.get('error');
    const token = params.get('token');
    if (err) {
      setError(`Google OAuth failed: ${err}`);
      return;
    }
    if (!token) {
      setError('No authentication token received.');
      return;
    }
    loginWithToken(token)
      .then(() => navigate('/', { replace: true }))
      .catch((e) => setError(e?.message || 'Failed to finalize login.'));
  }, [params, loginWithToken, navigate]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] p-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-8 max-w-md w-full text-center shadow-soft">
        {error ? (
          <div className="space-y-4">
            <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
            <h2 className="font-display font-bold text-lg text-slate-900">Sign-in Issue</h2>
            <p className="text-sm text-slate-600">{error}</p>
            <button
              onClick={() => navigate('/')}
              className="px-4 py-2 rounded-xl gradient-brand text-white text-sm font-semibold"
            >
              Return to Login
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <Loader2 className="w-8 h-8 text-indigo-600 animate-spin mx-auto" />
            <p className="text-sm font-medium text-slate-700">
              Completing secure Google OAuth sign-in...
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
