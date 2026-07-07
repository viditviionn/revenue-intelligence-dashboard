import { Routes, Route } from "react-router-dom";
import AuthLayout from "./components/auth/AuthLayout";
import Login from "./components/auth/Login";
import Signup from "./components/auth/Signup";
import VerifyOtp from "./components/auth/VerifyOtp";
import ForgotPassword from "./components/auth/ForgotPassword";
import ResetPassword from "./components/auth/ResetPassword";
import { RequireAuth, RedirectIfAuthed } from "./components/auth/guards";
import DashboardShell from "./DashboardShell";

export default function App() {
  return (
    <Routes>
      {/* Public auth screens share <AuthLayout> (a layout route with an
          <Outlet/>); RedirectIfAuthed bounces signed-in users to the app. */}
      <Route
        element={
          <RedirectIfAuthed>
            <AuthLayout />
          </RedirectIfAuthed>
        }
      >
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />
        <Route path="/verify" element={<VerifyOtp />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
      </Route>

      {/* Everything else is the protected dashboard. */}
      <Route
        path="/*"
        element={
          <RequireAuth>
            <DashboardShell />
          </RequireAuth>
        }
      />
    </Routes>
  );
}
