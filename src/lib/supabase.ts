// Single Supabase client for the whole app. supabase-js persists the session to
// localStorage and silently refreshes the access token before it expires, so the
// rest of the app can treat auth as ambient state (see lib/auth.tsx).

import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!url || !anonKey) {
  // Fail loudly in dev rather than throwing cryptic errors deep in an auth call.
  throw new Error(
    "Missing Supabase env vars. Copy .env.example to .env.local and set " +
      "VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.",
  );
}

export const supabase = createClient(url, anonKey, {
  auth: {
    // Keep the user logged in across reloads and refresh tokens automatically.
    persistSession: true,
    autoRefreshToken: true,
    // Parse the access/refresh tokens Supabase appends to the URL after a
    // magic-link / password-recovery redirect, then strip them from the bar.
    detectSessionInUrl: true,
    flowType: "pkce",
  },
});
