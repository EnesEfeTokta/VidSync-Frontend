import { useState, useEffect, type ReactNode } from 'react';
import type { User, LoginData, RegisterData } from '../types';
import { authService } from '../services/authService';
import { AuthContext } from './useAuth';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('authToken'));
  const [isLoading, setIsLoading] = useState(() => !!localStorage.getItem('authToken'));

  useEffect(() => {
    const storedToken = localStorage.getItem('authToken');
    if (!storedToken) return;

    let active = true;
    authService
      .me()
      .then((userData) => {
        if (active) setUser(userData);
      })
      .catch((error) => {
        console.error('Failed to restore session, token might be invalid:', error);
        localStorage.removeItem('authToken');
        if (active) {
          setToken(null);
          setUser(null);
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const login = async (data: LoginData) => {
    const response = await authService.login(data);
    localStorage.setItem('authToken', response.token);
    setUser(response.user);
    setToken(response.token);
  };

  const register = async (data: RegisterData) => {
    const response = await authService.register(data);
    localStorage.setItem('authToken', response.token);
    setUser(response.user);
    setToken(response.token);
  };

  const logout = () => {
    localStorage.removeItem('authToken');
    setUser(null);
    setToken(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        login,
        register,
        logout,
        isAuthenticated: !!token,
        isLoading,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
