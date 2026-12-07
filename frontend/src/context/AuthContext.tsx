import { createContext, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api, clearStoredSession, getStoredSession } from "@/lib/api";
import type {
  AuthSession,
  LoginRequest,
  RegisterTenantRequest,
  Tenant,
} from "@/types/api";

interface AuthContextValue {
  session: AuthSession | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (payload: LoginRequest) => Promise<AuthSession>;
  registerTenant: (payload: RegisterTenantRequest) => Promise<AuthSession>;
  updateTenantState: (tenant: Tenant) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [session, setSession] = useState<AuthSession | null>(() =>
    getStoredSession()
  );
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;

    async function hydrate() {
      const existing = getStoredSession();
      if (!existing) {
        if (active) setIsLoading(false);
        return;
      }
      try {
        const fresh = await api.auth.me();
        if (active) setSession(fresh);
      } catch {
        clearStoredSession();
        if (active) setSession(null);
      } finally {
        if (active) setIsLoading(false);
      }
    }

    void hydrate();
    return () => {
      active = false;
    };
  }, []);

  const login = async (payload: LoginRequest) => {
    const nextSession = await api.auth.login(payload);
    queryClient.clear();
    setSession(nextSession);
    return nextSession;
  };

  const registerTenant = async (payload: RegisterTenantRequest) => {
    const nextSession = await api.auth.registerTenant(payload);
    queryClient.clear();
    setSession(nextSession);
    return nextSession;
  };

  const updateTenantState = (tenant: Tenant) => {
    setSession((prev) => (prev ? { ...prev, tenant } : prev));
  };

  const logout = () => {
    clearStoredSession();
    queryClient.clear();
    setSession(null);
  };

  return (
    <AuthContext.Provider
      value={{
        session,
        isAuthenticated: Boolean(session),
        isLoading,
        login,
        registerTenant,
        updateTenantState,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
