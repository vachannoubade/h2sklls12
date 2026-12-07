import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import type { Session, User } from "@supabase/supabase-js";
import { isSupabaseFrontendConfigured, supabaseClient } from "@/lib/supabase";

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  accessToken: string | null;
  loading: boolean;
  isConfigured: boolean;
  sessionExpiredNotice: string | null;
  clearSessionNotice: () => void;
  notifySessionExpired: (message?: string) => Promise<void>;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signUp: (
    email: string,
    password: string,
  ) => Promise<{ error: string | null; requiresEmailVerification: boolean }>;
  resendVerificationEmail: (email: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState<boolean>(isSupabaseFrontendConfigured);
  const [sessionExpiredNotice, setSessionExpiredNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!supabaseClient) {
      setLoading(false);
      return;
    }

    let mounted = true;
    supabaseClient.auth
      .getSession()
      .then(({ data }) => {
        if (mounted) {
          setSession(data.session ?? null);
          setLoading(false);
        }
      })
      .catch(() => {
        if (mounted) {
          setSession(null);
          setLoading(false);
        }
      });

    const { data: listener } = supabaseClient.auth.onAuthStateChange((event, nextSession) => {
      setSession(nextSession);
      setLoading(false);
      if (event === "SIGNED_IN") {
        setSessionExpiredNotice(null);
      }
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const clearSessionNotice = useCallback(() => {
    setSessionExpiredNotice(null);
  }, []);

  const notifySessionExpired = useCallback(async (message?: string) => {
    setSessionExpiredNotice(
      message ?? "Your session has expired. Please sign in again to continue.",
    );
    if (supabaseClient) {
      await supabaseClient.auth.signOut();
    }
    setSession(null);
  }, []);

  const signIn = async (email: string, password: string) => {
    if (!supabaseClient) {
      return {
        error:
          "Supabase authentication is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in frontend/.env.",
      };
    }
    const { error } = await supabaseClient.auth.signInWithPassword({ email, password });
    if (!error) {
      setSessionExpiredNotice(null);
    }
    return { error: error ? error.message : null };
  };

  const signUp = async (email: string, password: string) => {
    if (!supabaseClient) {
      return {
        error:
          "Supabase authentication is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in frontend/.env.",
        requiresEmailVerification: false,
      };
    }
    const { data, error } = await supabaseClient.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: `${window.location.origin}/login` },
    });
    if (error) {
      return { error: error.message, requiresEmailVerification: false };
    }
    return {
      error: null,
      requiresEmailVerification: Boolean(data.user && !data.session),
    };
  };

  const resendVerificationEmail = async (email: string) => {
    if (!supabaseClient) {
      return { error: "Supabase authentication is not configured." };
    }
    const { error } = await supabaseClient.auth.resend({
      type: "signup",
      email,
      options: { emailRedirectTo: `${window.location.origin}/login` },
    });
    return { error: error ? error.message : null };
  };

  const signOut = async () => {
    if (!supabaseClient) {
      return;
    }
    await supabaseClient.auth.signOut();
    setSession(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user: session?.user ?? null,
        session,
        accessToken: session?.access_token ?? null,
        loading,
        isConfigured: isSupabaseFrontendConfigured,
        sessionExpiredNotice,
        clearSessionNotice,
        notifySessionExpired,
        signIn,
        signUp,
        resendVerificationEmail,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
