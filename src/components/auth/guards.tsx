// Route guards built on the auth context. Both wait for the initial session
// check (`loading`) before deciding, so a logged-in user is never flashed the
// login screen on a hard refresh.

import { Navigate, useLocation, type Location } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { useAuth } from "../../lib/auth";
import type { ReactNode } from "react";

function FullscreenLoader() {
  return (
    <div className="auth-fullscreen">
      <Loader2 size={26} className="spin" style={{ color: "var(--brand)" }} />
    </div>
  );
}

/** Wrap protected content. Redirects unauthenticated users to /login. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { session, loading, recovering } = useAuth();
  const location = useLocation();

  if (loading) return <FullscreenLoader />;

  // A recovery session isn't a normal login — push the user to finish resetting.
  if (recovering) return <Navigate to="/reset-password" replace />;

  if (!session) {
    return <Navigate to="/login" replace state={{ from: pathOf(location) }} />;
  }

  return <>{children}</>;
}

/** Wrap the auth screens. Sends already-authenticated users to the dashboard. */
export function RedirectIfAuthed({ children }: { children: ReactNode }) {
  const { session, loading, recovering } = useAuth();

  if (loading) return <FullscreenLoader />;
  // Don't bounce recovery sessions away from /reset-password.
  if (session && !recovering) return <Navigate to="/" replace />;

  return <>{children}</>;
}

function pathOf(location: Location): string {
  return `${location.pathname}${location.search}`;
}
