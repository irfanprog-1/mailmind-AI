import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, getStoredToken, setStoredToken } from '../services/api';
import type { GmailStatus, SystemConfigStatus, UserProfile } from '../types';

interface AuthContextValue {
  user: UserProfile | null;
  gmailStatus: GmailStatus | null;
  configStatus: SystemConfigStatus | null;
  loading: boolean;
  loginDemo: () => Promise<void>;
  loginWithToken: (token: string) => Promise<void>;
  connectGoogle: () => Promise<void>;
  disconnectGoogle: () => Promise<void>;
  refreshSession: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [gmailStatus, setGmailStatus] = useState<GmailStatus | null>(null);
  const [configStatus, setConfigStatus] = useState<SystemConfigStatus | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshSession = useCallback(async () => {
    try {
      const cfg = await api.getConfigStatus();
      setConfigStatus(cfg);
    } catch {
      // backend might be starting
    }

    const token = getStoredToken();
    if (!token) {
      setUser(null);
      setGmailStatus(null);
      setLoading(false);
      return;
    }

    try {
      const session = await api.getMe();
      setStoredToken(session.access_token);
      setUser(session.user);
      setGmailStatus(session.gmail_status);
    } catch {
      setStoredToken(null);
      setUser(null);
      setGmailStatus(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  const loginDemo = async () => {
    const session = await api.demoLogin();
    setStoredToken(session.access_token);
    setUser(session.user);
    setGmailStatus(session.gmail_status);
  };

  const loginWithToken = async (token: string) => {
    setStoredToken(token);
    const session = await api.getMe();
    setUser(session.user);
    setGmailStatus(session.gmail_status);
  };

  const connectGoogle = async () => {
    const { auth_url } = await api.getGoogleAuthUrl(
      user ? 'connect' : 'login',
      user?.id
    );
    window.location.href = auth_url;
  };

  const disconnectGoogle = async () => {
    const status = await api.disconnectGmail();
    setGmailStatus(status);
  };

  const logout = async () => {
    try {
      await api.logout();
    } catch {
      // ignore
    }
    setStoredToken(null);
    setUser(null);
    setGmailStatus(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        gmailStatus,
        configStatus,
        loading,
        loginDemo,
        loginWithToken,
        connectGoogle,
        disconnectGoogle,
        refreshSession,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
