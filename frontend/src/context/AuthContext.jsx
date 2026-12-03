import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import api, { TOKEN_STORAGE_KEY, USER_STORAGE_KEY } from '../api/axios';

export const AuthContext = createContext(null);

function readStoredUser() {
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && parsed.id && parsed.role) {
      return parsed;
    }
    return null;
  } catch {
    localStorage.removeItem(USER_STORAGE_KEY);
    return null;
  }
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_STORAGE_KEY));
  const [user, setUser] = useState(() => readStoredUser());
  const [isInitializing, setIsInitializing] = useState(() => Boolean(localStorage.getItem(TOKEN_STORAGE_KEY)));

  const clearSession = useCallback(() => {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    localStorage.removeItem(USER_STORAGE_KEY);
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    const handleUnauthorized = () => {
      clearSession();
    };

    window.addEventListener('tanamin:unauthorized', handleUnauthorized);
    return () => {
      window.removeEventListener('tanamin:unauthorized', handleUnauthorized);
    };
  }, [clearSession]);

  useEffect(() => {
    let active = true;

    async function verifyStoredToken() {
      const savedToken = localStorage.getItem(TOKEN_STORAGE_KEY);
      if (!savedToken) {
        if (active) setIsInitializing(false);
        return;
      }

      try {
        const response = await api.get('/auth/me');
        const verified = response.data?.data;

        if (!active) return;

        if (verified?.userId && verified?.role) {
          setUser((prev) => {
            const merged = {
              id: verified.userId,
              name: prev?.name || 'Pengguna TANAMIN',
              email: prev?.email || '',
              role: verified.role,
            };
            localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(merged));
            return merged;
          });
          setToken(savedToken);
        }
      } catch (error) {
        if (!active) return;
        const status = error.response?.status;
        if (status === 401 || status === 403) {
          clearSession();
        }
      } finally {
        if (active) setIsInitializing(false);
      }
    }

    verifyStoredToken();

    return () => {
      active = false;
    };
  }, [clearSession]);

  const login = useCallback(async ({ email, password, expectedRole }) => {
    const requestBody = {
      email: email.trim(),
      password,
      ...(expectedRole && ['CUSTOMER', 'FARMER'].includes(expectedRole)
        ? { role: expectedRole }
        : {}),
    };

    const response = await api.post('/auth/login', requestBody);

    const payload = response.data?.data;
    if (!payload?.token) {
      throw new Error('Respons login tidak menyertakan token autentikasi.');
    }

    if (
      expectedRole &&
      ['CUSTOMER', 'FARMER'].includes(expectedRole) &&
      payload.role !== 'ADMIN' &&
      payload.role !== expectedRole
    ) {
      const mismatchError = new Error(
        expectedRole === 'CUSTOMER'
          ? 'Akun ini terdaftar sebagai Petani / Mitra. Silakan masuk melalui tab "Petani / Mitra".'
          : 'Akun ini terdaftar sebagai Pembeli. Silakan masuk melalui tab "Pembeli".',
      );
      mismatchError.code = 'ROLE_MISMATCH';
      mismatchError.actualRole = payload.role;
      throw mismatchError;
    }

    const userData = {
      id: payload.id,
      name: payload.name,
      email: payload.email,
      role: payload.role,
    };

    localStorage.setItem(TOKEN_STORAGE_KEY, payload.token);
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(userData));

    setToken(payload.token);
    setUser(userData);

    return {
      user: userData,
      token: payload.token,
      message: response.data?.message || 'Login berhasil',
    };
  }, []);

  const register = useCallback(async ({ name, email, password, role, farmName, location }) => {
    const selectedRole = role || 'CUSTOMER';
    const requestBody = {
      name: name.trim(),
      email: email.trim(),
      password,
      role: selectedRole,
      ...(selectedRole === 'FARMER'
        ? {
            farmName: farmName?.trim() || '',
            location: location?.trim() || '',
          }
        : {}),
    };

    const response = await api.post('/auth/register', requestBody);

    return {
      user: response.data?.data,
      message: response.data?.message || 'Registrasi berhasil',
    };
  }, []);

  const logout = useCallback(() => {
    clearSession();
  }, [clearSession]);

  const value = useMemo(
    () => ({
      user,
      token,
      role: user?.role || null,
      isAuthenticated: Boolean(token && user),
      isInitializing,
      login,
      register,
      logout,
    }),
    [user, token, isInitializing, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth harus digunakan di dalam AuthProvider.');
  }
  return context;
}

export default AuthContext;
