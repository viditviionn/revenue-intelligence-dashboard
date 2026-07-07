import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AnimatePresence } from "framer-motion";
import { Mail, Lock } from "lucide-react";
import { useAuth } from "../../lib/auth";
import { AuthCard, AuthHeader, Banner, Field, SubmitButton } from "./fields";

const MIN_PASSWORD = 8;

export default function Signup() {
  const { signUp } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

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
    const trimmed = email.trim();
    const { error } = await signUp(trimmed, password);
    setLoading(false);
    if (error) {
      setError(error);
      return;
    }
    // Sign-up succeeded → Supabase emails a 6-digit code. Move to verification,
    // carrying the address so the next screen knows who is confirming.
    navigate("/verify", { state: { email: trimmed } });
  }

  return (
    <AuthCard>
      <AuthHeader
        title="Create your account"
        sub="Start tracking revenue signals in minutes."
      />

      <form className="auth-form" onSubmit={onSubmit}>
        <Field
          icon={Mail}
          label="Email"
          type="email"
          value={email}
          onChange={setEmail}
          placeholder="you@company.com"
          autoComplete="email"
          autoFocus
          required
        />
        <Field
          icon={Lock}
          label="Password"
          type="password"
          value={password}
          onChange={setPassword}
          placeholder="At least 8 characters"
          autoComplete="new-password"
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

        <SubmitButton loading={loading}>Create account</SubmitButton>
      </form>

      <p className="auth-foot">
        Already have an account?{" "}
        <Link className="auth-link" to="/login">
          Sign in
        </Link>
      </p>
    </AuthCard>
  );
}
