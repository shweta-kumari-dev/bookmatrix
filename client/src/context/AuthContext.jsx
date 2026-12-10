import { createContext, useContext, useEffect, useState } from "react";
import API, { AUTH_TOKEN_KEY } from "../services/api";

const AUTH_USER_KEY = "libryo_user";
const AUTH_EXPIRES_KEY = "libryo_auth_expires_at";
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

const AuthContext = createContext(null);

const readStoredSession = () => {
  try {
    const expiresAt = Number(localStorage.getItem(AUTH_EXPIRES_KEY) || 0);
    if (expiresAt && Date.now() > expiresAt) {
      localStorage.removeItem(AUTH_TOKEN_KEY);
      localStorage.removeItem(AUTH_USER_KEY);
      localStorage.removeItem(AUTH_EXPIRES_KEY);
      return null;
    }

    const rawUser = localStorage.getItem(AUTH_USER_KEY);
    return rawUser ? JSON.parse(rawUser) : null;
  } catch {
    return null;
  }
};

const persistSession = (user, token) => {
  try {
    if (token) {
      localStorage.setItem(AUTH_TOKEN_KEY, token);
    }
    if (user) {
      localStorage.setItem(AUTH_USER_KEY, JSON.stringify(user));
      if (!localStorage.getItem(AUTH_EXPIRES_KEY)) {
        localStorage.setItem(
          AUTH_EXPIRES_KEY,
          String(Date.now() + SEVEN_DAYS_MS)
        );
      }
    }
  } catch {
    // Ignore storage errors
  }
};

const clearStoredSession = () => {
  try {
    localStorage.removeItem(AUTH_TOKEN_KEY);
    localStorage.removeItem(AUTH_USER_KEY);
    localStorage.removeItem(AUTH_EXPIRES_KEY);
  } catch {
    // Ignore storage errors
  }
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => readStoredSession());
  const [loading, setLoading] = useState(true);

  const checkAuth = async () => {
    try {
      const response = await API.get("/auth/me");

      if (response.data?.success && response.data.user) {
        setUser(response.data.user);
        persistSession(response.data.user);
      } else {
        clearStoredSession();
        setUser(null);
      }
    } catch (error) {
      if (error.response?.status === 401 || error.response?.status === 404) {
        clearStoredSession();
        setUser(null);
      } else {
        // Keep valid cached session during transient network/server restarts
        const cachedUser = readStoredSession();
        if (!cachedUser) {
          setUser(null);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  const login = async (credentials) => {
    const response = await API.post("/auth/login", credentials);

    if (response.data?.success && response.data.user) {
      try {
        localStorage.setItem(
          AUTH_EXPIRES_KEY,
          String(Date.now() + SEVEN_DAYS_MS)
        );
      } catch {
        // Ignore storage errors
      }
      persistSession(response.data.user, response.data.token);
      setUser(response.data.user);
    }

    return response.data;
  };

  const logout = async () => {
    try {
      await API.post("/auth/logout");
    } finally {
      clearStoredSession();
      setUser(null);
    }
  };

  useEffect(() => {
    let active = true;

    const verifySession = async () => {
      try {
        const response = await API.get("/auth/me");
        if (!active) return;

        if (response.data?.success && response.data.user) {
          setUser(response.data.user);
          persistSession(response.data.user);
        } else {
          clearStoredSession();
          setUser(null);
        }
      } catch (error) {
        if (!active) return;

        if (error.response?.status === 401 || error.response?.status === 404) {
          clearStoredSession();
          setUser(null);
        } else {
          const cachedUser = readStoredSession();
          if (!cachedUser) {
            setUser(null);
          }
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    verifySession();

    return () => {
      active = false;
    };
  }, []);

  const value = {
    user,
    loading,
    login,
    logout,
    checkAuth,
    isAuthenticated: Boolean(user),
  };

  return (
    <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used inside an AuthProvider");
  }

  return context;
};

export default AuthContext;
