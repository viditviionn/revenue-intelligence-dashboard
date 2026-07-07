// Auth is exposed as ambient React context. <AuthProvider> loads the current
// session once, then keeps it in sync via supabase.auth.onAuthStateChange so any
// component can read the user (and sign in/out) without prop-drilling.

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "./supabase";

/** Result shape returned by every auth action: `error` is null on success. */
export interface AuthResult {
  error: string | null;
}

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  /** True until the initial getSession() resolves — gate protected routes on this. */
  loading: boolean;
  /** Set while the user is inside a password-recovery redirect. */
  recovering: boolean;
  signUp: (email: string, password: string) => Promise<AuthResult>;
  verifySignupOtp: (email: string, token: string) => Promise<AuthResult>;
  resendSignupOtp: (email: string) => Promise<AuthResult>;
  signIn: (email: string, password: string) => Promise<AuthResult>;
  signOut: () => Promise<void>;
  requestPasswordReset: (email: string) => Promise<AuthResult>;
  updatePassword: (password: string) => Promise<AuthResult>;
}

const AuthCtx = createContext<AuthContextValue | null>(null);

/** Normalise Supabase / network errors into a user-facing string. */
function toMessage(error: unknown): string | null {
  if (!error) return null;
  if (error instanceof Error) return error.message;
  return "Something went wrong. Please try again.";
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [recovering, setRecovering] = useState(false);

  useEffect(() => {
    // 1. Hydrate from whatever is already persisted (localStorage).
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });

    // 2. React to every subsequent auth transition (login, logout, token
    //    refresh, and the PASSWORD_RECOVERY event fired after a reset link).
    const { data: sub } = supabase.auth.onAuthStateChange((event, next) => {
      setSession(next);
      if (event === "PASSWORD_RECOVERY") setRecovering(true);
      if (event === "SIGNED_OUT") setRecovering(false);
    });

    return () => sub.subscription.unsubscribe();
  }, []);

  const value = useMemo<AuthContextValue>(() => {
    // Where Supabase should send the link in the recovery email.
    const redirectTo = `${window.location.origin}/reset-password`;

    return {
      session,
      user: session?.user ?? null,
      loading,
      recovering,

      async signUp(email, password) {
        const { error } = await supabase.auth.signUp({ email, password });
        return { error: toMessage(error) };
      },

      // Confirms the 6-digit code emailed after sign-up and, on success,
      // establishes a session (onAuthStateChange then flips us to signed-in).
      async verifySignupOtp(email, token) {
        const { error } = await supabase.auth.verifyOtp({
          email,
          token,
          type: "signup",
        });
        return { error: toMessage(error) };
      },

      async resendSignupOtp(email) {
        const { error } = await supabase.auth.resend({ type: "signup", email });
        return { error: toMessage(error) };
      },

      async signIn(email, password) {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        return { error: toMessage(error) };
      },

      async signOut() {
        await supabase.auth.signOut();
      },

      async requestPasswordReset(email) {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo,
        });
        return { error: toMessage(error) };
      },

      async updatePassword(password) {
        const { error } = await supabase.auth.updateUser({ password });
        if (!error) setRecovering(false);
        return { error: toMessage(error) };
      },
    };
  }, [session, loading, recovering]);

  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

/** Read auth state + actions. Must be used under <AuthProvider>. */
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthCtx);
  if (!ctx) throw new Error("useAuth must be used within <AuthProvider>");
  return ctx;
}
