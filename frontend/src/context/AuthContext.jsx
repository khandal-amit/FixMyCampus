import { createContext, useContext, useMemo, useState } from 'react';
import api from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('fixmycampus_user')) || null; }
    catch { return null; }
  });
  const [loading, setLoading] = useState(false);

  const login = async (email, password) => {
    setLoading(true);
    try {
      const { data } = await api.post('/auth/login', { email, password });
      const token = data.token || data.accessToken;
      const currentUser = data.user || data;
      if (!token) throw new Error('Login response did not include an authentication token.');
      localStorage.setItem('fixmycampus_token', token);
      localStorage.setItem('fixmycampus_user', JSON.stringify(currentUser));
      setUser(currentUser);
      return currentUser;
    } finally { setLoading(false); }
  };

  const logout = () => {
    localStorage.removeItem('fixmycampus_token');
    localStorage.removeItem('fixmycampus_user');
    setUser(null);
  };

  const value = useMemo(() => ({ user, loading, login, logout, setUser }), [user, loading]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
};