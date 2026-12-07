import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { api, clearToken, getToken, setToken, ApiError } from '../lib/api';
import { getInitData, initTelegram, isTelegramEnvironment } from '../lib/telegram';
import type { User } from '../types';

type AuthStatus = 'loading' | 'authenticated' | 'guest' | 'error';

interface AuthContextValue {
  status: AuthStatus;
  user: User | null;
  error: string | null;
  isTelegram: boolean;
  refreshUser: () => Promise<void>;
  retry: () => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

interface AuthResult {
  status: Exclude<AuthStatus, 'loading'>;
  user: User | null;
  error: string | null;
}

async function resolveAuth(): Promise<AuthResult> {
  const initData = getInitData();

  if (initData) {
    try {
      const result = await api.authTelegram(initData);
      setToken(result.token);
      return { status: 'authenticated', user: result.user, error: null };
    } catch (error) {
      return {
        status: 'error',
        user: null,
        error:
          error instanceof ApiError
            ? error.message
            : 'تعذّر التحقق من حساب تلغرام. أعد فتح التطبيق.',
      };
    }
  }

  if (getToken()) {
    try {
      const result = await api.getMe();
      return { status: 'authenticated', user: result.user, error: null };
    } catch {
      clearToken();
    }
  }

  return { status: 'guest', user: null, error: null };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<User | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [isTelegram, setIsTelegram] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const startedAt = Date.now();

    const boot = async () => {
      initTelegram();
      setIsTelegram(isTelegramEnvironment());

      const result = await resolveAuth();
      const remaining = Math.max(0, 700 - (Date.now() - startedAt));
      if (remaining > 0) await delay(remaining);
      if (cancelled) return;

      setUser(result.user);
      setError(result.error);
      setStatus(result.status);
    };

    void boot();
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  useEffect(() => {
    const handler = () => {
      setUser(null);
      setStatus('guest');
    };
    window.addEventListener('mizaj:unauthorized', handler);
    return () => window.removeEventListener('mizaj:unauthorized', handler);
  }, []);

  const refreshUser = useCallback(async () => {
    if (!getToken()) return;
    try {
      const result = await api.getMe();
      setUser(result.user);
      setStatus('authenticated');
    } catch {
      // Keep the current session if a transient refresh fails.
    }
  }, []);

  const retry = useCallback(() => {
    setError(null);
    setStatus('loading');
    setAttempt((value) => value + 1);
  }, []);

  const logout = useCallback(() => {
    clearToken();
    setUser(null);
    setError(null);
    setStatus('guest');
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ status, user, error, isTelegram, refreshUser, retry, logout }),
    [status, user, error, isTelegram, refreshUser, retry, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
