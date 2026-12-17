import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import api from '../services/api';

const AuthContext = createContext(null);

function clearStoredSession() {
  localStorage.removeItem('fixmycampus_token');
  localStorage.removeItem('fixmycampus_user');
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(false);
  const [initializing, setInitializing] = useState(true);

  useEffect(() => {
    let active = true;
    const token = localStorage.getItem('fixmycampus_token');

    if (!token) {
      clearStoredSession();
      setInitializing(false);
      return () => { active = false; };
    }

    api.get('/auth/profile')
      .then(({ data }) => {
        if (!active) return;
        const currentUser = data.user;
        if (!currentUser?._id && !currentUser?.id) {
          clearStoredSession();
          setUser(null);
          return;
        }
        const normalizedUser = {
          ...currentUser,
          id: currentUser.id || currentUser._id,
        };
        localStorage.setItem('fixmycampus_user', JSON.stringify(normalizedUser));
        setUser(normalizedUser);
      })
      .catch(() => {
        if (!active) return;
        clearStoredSession();
        setUser(null);
      })
      .finally(() => {
        if (active) setInitializing(false);
      });

    return () => { active = false; };
  }, []);

  const login = async (email, password) => {
    setLoading(true);
    try {
      const { data } = await api.post('/auth/login', { email, password });
      const token = data.token || data.accessToken;
      const currentUser = data.user || data;
      if (!token) throw new Error('Login response did not include an authentication token.');
      const normalizedUser = {
        ...currentUser,
        id: currentUser.id || currentUser._id,
        mustChangePassword: Boolean(data.mustChangePassword),
      };
      localStorage.setItem('fixmycampus_token', token);
      localStorage.setItem('fixmycampus_user', JSON.stringify(normalizedUser));
      setUser(normalizedUser);
      return normalizedUser;
    } finally {
      setLoading(false);
    }
  };

  const logout = () => {
    clearStoredSession();
    setUser(null);
  };

  const value = useMemo(
    () => ({ user, loading, initializing, login, logout, setUser }),
    [user, loading, initializing]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
};
