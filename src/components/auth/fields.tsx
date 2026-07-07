// Small presentational primitives shared by the auth screens so each form stays
// focused on its own logic. Nothing here talks to Supabase.

import { useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  type LucideIcon,
} from "lucide-react";

/** Card wrapper that springs in — used as the animated container for each screen. */
export function AuthCard({ children }: { children: ReactNode }) {
  return (
    <motion.div
      className="auth-card"
      initial={{ opacity: 0, y: 18, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -12, scale: 0.98 }}
      transition={{ type: "spring", stiffness: 260, damping: 26 }}
    >
      {children}
    </motion.div>
  );
}

export function AuthHeader({ title, sub }: { title: string; sub: ReactNode }) {
  return (
    <div className="auth-head">
      <h2 className="auth-title">{title}</h2>
      <p className="auth-sub">{sub}</p>
    </div>
  );
}

interface FieldProps {
  icon: LucideIcon;
  label: string;
  type?: "text" | "email" | "password";
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  autoComplete?: string;
  autoFocus?: boolean;
  required?: boolean;
}

/** Labeled input with a leading icon; password fields get a show/hide toggle. */
export function Field({
  icon: Icon,
  label,
  type = "text",
  value,
  onChange,
  placeholder,
  autoComplete,
  autoFocus,
  required,
}: FieldProps) {
  const [reveal, setReveal] = useState(false);
  const isPassword = type === "password";
  const inputType = isPassword && reveal ? "text" : type;

  return (
    <label className="auth-field">
      <span className="auth-label">{label}</span>
      <span className="auth-input-wrap">
        <span className="auth-input-icon">
          <Icon size={16} />
        </span>
        <input
          className="auth-input"
          type={inputType}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          autoFocus={autoFocus}
          required={required}
        />
        {isPassword && (
          <button
            type="button"
            className="auth-eye"
            onClick={() => setReveal((r) => !r)}
            aria-label={reveal ? "Hide password" : "Show password"}
          >
            {reveal ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        )}
      </span>
    </label>
  );
}

/** Animated inline banner for errors (default) or success messages. */
export function Banner({
  kind = "error",
  children,
}: {
  kind?: "error" | "success";
  children: ReactNode;
}) {
  return (
    <motion.div
      className={`auth-banner ${kind}`}
      initial={{ opacity: 0, height: 0, marginTop: 0 }}
      animate={{ opacity: 1, height: "auto", marginTop: 4 }}
      exit={{ opacity: 0, height: 0, marginTop: 0 }}
    >
      {kind === "error" ? <AlertCircle size={15} /> : <CheckCircle2 size={15} />}
      <span>{children}</span>
    </motion.div>
  );
}

/** Full-width primary submit button with a built-in loading spinner. */
export function SubmitButton({
  loading,
  children,
  disabled,
}: {
  loading: boolean;
  children: ReactNode;
  disabled?: boolean;
}) {
  return (
    <motion.button
      type="submit"
      className="auth-submit"
      disabled={loading || disabled}
      whileHover={{ scale: loading || disabled ? 1 : 1.015 }}
      whileTap={{ scale: loading || disabled ? 1 : 0.985 }}
    >
      {loading ? <Loader2 size={16} className="spin" /> : children}
    </motion.button>
  );
}
