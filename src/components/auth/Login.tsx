import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence } from "framer-motion";
import { Mail, Lock } from "lucide-react";
import { useAuth } from "../../lib/auth";
import { AuthCard, AuthHeader, Banner, Field, SubmitButton } from "./fields";

export default function Login() {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  // Where to send the user after login (set by ProtectedRoute on redirect).
  const from = (location.state as { from?: string } | null)?.from ?? "/";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const { error } = await signIn(email.trim(), password);
    setLoading(false);
    if (error) {
      setError(error);
      return;
    }
    navigate(from, { replace: true });
  }

  return (
    <AuthCard>
      <AuthHeader title="Welcome back" sub="Sign in to your Atlas workspace." />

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
          placeholder="••••••••"
          autoComplete="current-password"
          required
        />

        <div className="auth-row-end">
          <Link className="auth-link" to="/forgot-password">
            Forgot password?
          </Link>
        </div>

        <AnimatePresence>
          {error && <Banner key="err">{error}</Banner>}
        </AnimatePresence>

        <SubmitButton loading={loading}>Sign in</SubmitButton>
      </form>

      <p className="auth-foot">
        Don&apos;t have an account?{" "}
        <Link className="auth-link" to="/signup">
          Create one
        </Link>
      </p>
    </AuthCard>
  );
}
