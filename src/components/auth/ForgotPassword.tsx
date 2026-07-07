import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Mail, MailCheck, ArrowLeft } from "lucide-react";
import { useAuth } from "../../lib/auth";
import { AuthCard, AuthHeader, Banner, Field, SubmitButton } from "./fields";

export default function ForgotPassword() {
  const { requestPasswordReset } = useAuth();

  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const { error } = await requestPasswordReset(email.trim());
    setLoading(false);
    if (error) {
      setError(error);
      return;
    }
    setSent(true);
  }

  if (sent) {
    return (
      <AuthCard>
        <motion.div
          className="auth-success-icon"
          initial={{ scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", stiffness: 300, damping: 18 }}
        >
          <MailCheck size={26} />
        </motion.div>
        <AuthHeader
          title="Check your inbox"
          sub={
            <>
              If an account exists for <b>{email}</b>, we&apos;ve sent a link to
              reset your password.
            </>
          }
        />
        <Link className="auth-submit auth-submit-link" to="/login">
          Back to sign in
        </Link>
      </AuthCard>
    );
  }

  return (
    <AuthCard>
      <AuthHeader
        title="Reset your password"
        sub="Enter your email and we'll send you a reset link."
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

        <AnimatePresence>
          {error && <Banner key="err">{error}</Banner>}
        </AnimatePresence>

        <SubmitButton loading={loading}>Send reset link</SubmitButton>
      </form>

      <p className="auth-foot">
        <Link className="auth-link auth-link-inline" to="/login">
          <ArrowLeft size={14} /> Back to sign in
        </Link>
      </p>
    </AuthCard>
  );
}
