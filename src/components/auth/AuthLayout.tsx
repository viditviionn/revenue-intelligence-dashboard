// Shared chrome for every auth screen: an animated brand hero on the left and a
// centered card slot on the right. The card content itself is supplied per-screen
// and animated by <AuthCard>.

import { AnimatePresence, motion } from "framer-motion";
import { Outlet, useLocation } from "react-router-dom";
import { TrendingUp, ShieldCheck, Sparkles, LineChart } from "lucide-react";

const highlights = [
  { icon: LineChart, text: "Real-time revenue signals across every account" },
  { icon: Sparkles, text: "AI briefs that explain what changed and why" },
  { icon: ShieldCheck, text: "Enterprise-grade security, SOC 2 aligned" },
];

export default function AuthLayout() {
  const location = useLocation();
  return (
    <div className="auth-shell">
      <aside className="auth-hero">
        <motion.div
          className="auth-orb auth-orb-1"
          animate={{ x: [0, 24, 0], y: [0, -18, 0] }}
          transition={{ duration: 14, repeat: Infinity, ease: "easeInOut" }}
        />
        <motion.div
          className="auth-orb auth-orb-2"
          animate={{ x: [0, -20, 0], y: [0, 22, 0] }}
          transition={{ duration: 18, repeat: Infinity, ease: "easeInOut" }}
        />

        <div className="auth-hero-inner">
          <div className="brand">
            <div className="brand-mark">
              <TrendingUp size={18} />
            </div>
            <div>
              <div className="brand-name">Atlas</div>
              <div className="brand-sub">Revenue Intelligence</div>
            </div>
          </div>

          <motion.h1
            className="auth-hero-title"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1, duration: 0.5 }}
          >
            See revenue coming
            <br />
            before it happens.
          </motion.h1>

          <ul className="auth-hero-list">
            {highlights.map((h, i) => (
              <motion.li
                key={h.text}
                initial={{ opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.25 + i * 0.1, duration: 0.4 }}
              >
                <span className="auth-hero-icon">
                  <h.icon size={15} />
                </span>
                {h.text}
              </motion.li>
            ))}
          </ul>
        </div>
      </aside>

      <main className="auth-panel">
        {/* Keyed by path so AnimatePresence runs the active screen's card
            enter/exit animation while the hero stays put. */}
        <AnimatePresence mode="wait">
          <div className="auth-panel-inner" key={location.pathname}>
            <Outlet />
          </div>
        </AnimatePresence>
      </main>
    </div>
  );
}
