import { useCallback, useEffect, useMemo, useState } from "react";
import AuthContext from "./AuthContext";
import client from "../api/client";

export default function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem("token")));

  useEffect(() => {
    let active = true;
    const token = localStorage.getItem("token");

    if (!token) {
      return undefined;
    }

    client
      .get("/auth/me")
      .then(({ data }) => {
        if (active) {
          setUser(data.user);
          localStorage.setItem("user", JSON.stringify(data.user));
        }
      })
      .catch((error) => {
        if (active) {
          if (error.response?.status === 401) {
            localStorage.removeItem("token");
            localStorage.removeItem("user");
          } else {
            try {
              const cachedUser = JSON.parse(localStorage.getItem("user"));
              if (cachedUser) setUser(cachedUser);
            } catch {
              localStorage.removeItem("user");
            }
          }
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const saveSession = useCallback((data) => {
    localStorage.setItem("token", data.token);
    localStorage.setItem("user", JSON.stringify(data.user));
    setUser(data.user);
  }, []);

  const login = useCallback(async (email, password) => {
    const { data } = await client.post("/auth/login", { email, password });
    saveSession(data);
  }, [saveSession]);

  const register = useCallback(async (email, password, displayName) => {
    const { data } = await client.post("/auth/register", {
      email,
      password,
      display_name: displayName,
    });
    saveSession(data);
  }, [saveSession]);

  const logout = useCallback(async () => {
    try {
      await client.post("/auth/logout");
    } finally {
      localStorage.removeItem("token");
      localStorage.removeItem("user");
      setUser(null);
    }
  }, []);

  const value = useMemo(
    () => ({ user, loading, login, register, logout }),
    [user, loading, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
