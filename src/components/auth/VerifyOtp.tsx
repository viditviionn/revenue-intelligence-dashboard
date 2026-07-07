import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence } from "framer-motion";
import { useAuth } from "../../lib/auth";
import { AuthCard, AuthHeader, Banner, SubmitButton } from "./fields";
import OtpInput from "./OtpInput";

const RESEND_COOLDOWN = 30; // seconds
// Must match Supabase → Authentication → Providers → Email → "Email OTP Length".
const OTP_LENGTH = 8;

export default function VerifyOtp() {
  const { verifySignupOtp, resendSignupOtp } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const email = (location.state as { email?: string } | null)?.email ?? "";

  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [cooldown, setCooldown] = useState(RESEND_COOLDOWN);
  const submittedFor = useRef<string | null>(null);

  // Tick the resend cooldown down to zero.
  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  // Reached without an email (e.g. hard refresh) → nothing to verify.
  if (!email) return <Navigate to="/signup" replace />;

  async function verify(value: string) {
    if (loading || submittedFor.current === value) return;
    submittedFor.current = value;
    setError(null);
    setLoading(true);
    const { error } = await verifySignupOtp(email, value);
    setLoading(false);
    if (error) {
      setError(error);
      submittedFor.current = null;
      setCode("");
      return;
    }
    // Session is now live; land on the dashboard.
    navigate("/", { replace: true });
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (code.length === OTP_LENGTH) verify(code);
  }

  async function resend() {
    if (cooldown > 0) return;
    setError(null);
    setNotice(null);
    const { error } = await resendSignupOtp(email);
    if (error) {
      setError(error);
      return;
    }
    setNotice("A new code is on its way.");
    setCooldown(RESEND_COOLDOWN);
  }

  return (
    <AuthCard>
      <AuthHeader
        title="Verify your email"
        sub={
          <>
            Enter the {OTP_LENGTH}-digit code we sent to <b>{email}</b>.
          </>
        }
      />

      <form className="auth-form" onSubmit={onSubmit}>
        <OtpInput
          value={code}
          onChange={setCode}
          onComplete={verify}
          disabled={loading}
          length={OTP_LENGTH}
        />

        <AnimatePresence>
          {error && <Banner key="err">{error}</Banner>}
          {notice && !error && (
            <Banner key="ok" kind="success">
              {notice}
            </Banner>
          )}
        </AnimatePresence>

        <SubmitButton loading={loading} disabled={code.length !== OTP_LENGTH}>
          Verify &amp; continue
        </SubmitButton>
      </form>

      <p className="auth-foot">
        Didn&apos;t get it?{" "}
        <button
          type="button"
          className="auth-link auth-link-btn"
          onClick={resend}
          disabled={cooldown > 0}
        >
          {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend code"}
        </button>
      </p>
      <p className="auth-foot">
        <Link className="auth-link" to="/signup">
          Use a different email
        </Link>
      </p>
    </AuthCard>
  );
}
