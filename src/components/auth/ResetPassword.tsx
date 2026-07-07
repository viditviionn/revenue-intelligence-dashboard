import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Lock, ShieldCheck, Loader2 } from "lucide-react";
import { useAuth } from "../../lib/auth";
import { AuthCard, AuthHeader, Banner, Field, SubmitButton } from "./fields";

const MIN_PASSWORD = 8;

export default function ResetPassword() {
  const { updatePassword, session, loading: authLoading, recovering } = useAuth();
  const navigate = useNavigate();

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  // Wait for Supabase to exchange the recovery code from the URL.
  if (authLoading) {
    return (
      <AuthCard>
        <div className="auth-center-state">
          <Loader2 size={22} className="spin" style={{ color: "var(--brand)" }} />
          <p className="auth-sub">Verifying your reset link…</p>
        </div>
      </AuthCard>
    );
  }

  // No session and not in a recovery flow → the link was invalid or expired.
  if (!session && !recovering) {
    return (
      <AuthCard>
        <AuthHeader
          title="Link expired"
          sub="This password reset link is invalid or has expired. Request a new one."
        />
        <Link className="auth-submit auth-submit-link" to="/forgot-password">
          Request a new link
        </Link>
      </AuthCard>
    );
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (password.length < MIN_PASSWORD) {
      setError(`Password must be at least ${MIN_PASSWORD} characters.`);
      return;
    }
    if (password !== confirm) {
      setError("Passwords don't match.");
      return;
    }

    setLoading(true);
    const { error } = await updatePassword(password);
    setLoading(false);
    if (error) {
      setError(error);
      return;
    }
    setDone(true);
    // Brief success beat, then into the app.
    setTimeout(() => navigate("/", { replace: true }), 1200);
  }

  if (done) {
    return (
      <AuthCard>
        <motion.div
          className="auth-success-icon"
          initial={{ scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", stiffness: 300, damping: 18 }}
        >
          <ShieldCheck size={26} />
        </motion.div>
        <AuthHeader title="Password updated" sub="Taking you to your dashboard…" />
      </AuthCard>
    );
  }

  return (
    <AuthCard>
      <AuthHeader title="Set a new password" sub="Choose a strong password you'll remember." />

      <form className="auth-form" onSubmit={onSubmit}>
        <Field
          icon={Lock}
          label="New password"
          type="password"
          value={password}
          onChange={setPassword}
          placeholder="At least 8 characters"
          autoComplete="new-password"
          autoFocus
          required
        />
        <Field
          icon={Lock}
          label="Confirm password"
          type="password"
          value={confirm}
          onChange={setConfirm}
          placeholder="Re-enter your password"
          autoComplete="new-password"
          required
        />

        <AnimatePresence>
          {error && <Banner key="err">{error}</Banner>}
        </AnimatePresence>

        <SubmitButton loading={loading}>Update password</SubmitButton>
      </form>
    </AuthCard>
  );
}
