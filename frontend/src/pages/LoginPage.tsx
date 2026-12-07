import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { BrandMark } from "@/components/BrandMark";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useAuth } from "@/features/auth/AuthContext";

export function LoginPage() {
  const {
    user,
    signIn,
    resendVerificationEmail,
    isConfigured,
    sessionExpiredNotice,
    clearSessionNotice,
  } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTarget =
    (location.state as { from?: string } | null)?.from ?? "/";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resentNotice, setResentNotice] = useState<string | null>(null);

  if (user) {
    return <Navigate to={redirectTarget} replace />;
  }

  const isUnconfirmedError =
    error !== null && /email not confirmed/i.test(error);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    setError(null);
    setResentNotice(null);
    clearSessionNotice();

    if (!email.trim() || !password) {
      setError("Please enter both your email address and password.");
      return;
    }

    setSubmitting(true);
    const result = await signIn(email.trim(), password);
    setSubmitting(false);

    if (result.error) {
      setError(result.error);
      return;
    }

    navigate(redirectTarget, { replace: true });
  };

  const handleResend = async () => {
    if (resending || !email.trim()) return;
    setResending(true);
    setResentNotice(null);
    const result = await resendVerificationEmail(email.trim());
    setResending(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    setResentNotice("Verification email sent. Check your inbox and spam folder.");
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F8F9FB] px-4 py-10">
      <div className="w-full max-w-[380px] space-y-6">
        <div className="flex flex-col items-center text-center">
          <Link to="/">
            <BrandMark />
          </Link>
          <h1 className="mt-5 text-xl font-semibold tracking-[-0.02em] text-[#171717]">
            Sign in to your workspace
          </h1>
          <p className="mt-1 text-sm text-[#737373]">
            Manage your business profile, campaigns, and offers.
          </p>
        </div>

        <div className="rounded-lg border border-[#E5E7EB] bg-white p-6">
          {!isConfigured && (
            <div
              role="status"
              className="mb-4 rounded-md border border-[#FDE68A] bg-[#FEF3C7] px-3.5 py-2.5 text-xs leading-5 text-[#92400E]"
            >
              Supabase credentials are not configured yet. Add{" "}
              <code className="font-mono">VITE_SUPABASE_URL</code> and{" "}
              <code className="font-mono">VITE_SUPABASE_PUBLISHABLE_KEY</code> in{" "}
              <code className="font-mono">frontend/.env</code> to enable live sign-in.
            </div>
          )}

          {sessionExpiredNotice && (
            <div
              role="status"
              className="mb-4 rounded-md border border-[#FDE68A] bg-[#FEF3C7] px-3.5 py-2.5 text-xs text-[#92400E]"
            >
              {sessionExpiredNotice}
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mb-4 rounded-md border border-[#FECACA] bg-[#FEE2E2] px-3.5 py-2.5 text-xs text-[#991B1B] space-y-2"
            >
              <p>{error}</p>
              {isUnconfirmedError && (
                <button
                  type="button"
                  onClick={() => void handleResend()}
                  disabled={resending}
                  className="font-medium underline hover:no-underline cursor-pointer"
                >
                  {resending ? "Sending..." : "Resend verification email"}
                </button>
              )}
            </div>
          )}

          {resentNotice && (
            <div
              role="status"
              className="mb-4 rounded-md border border-[#C6DFCA] bg-[#EAF2EB] px-3.5 py-2.5 text-xs text-[#166534]"
            >
              {resentNotice}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div className="space-y-1.5">
              <label htmlFor="login-email" className="block text-xs font-medium text-[#171717]">
                Email address
              </label>
              <Input
                id="login-email"
                type="email"
                autoComplete="email"
                placeholder="owner@yourbusiness.in"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="login-password"
                className="block text-xs font-medium text-[#171717]"
              >
                Password
              </label>
              <Input
                id="login-password"
                type="password"
                autoComplete="current-password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? "Signing in..." : "Sign in"}
            </Button>
          </form>
        </div>

        <div className="flex items-center justify-between text-xs text-[#737373]">
          {!isConfigured ? (
            <Link to="/" className="hover:text-[#171717]">
              ← Back to workspace
            </Link>
          ) : (
            <span>MarketMate AI</span>
          )}
          <span>
            New here?{" "}
            <Link to="/register" className="font-medium text-[#166534] hover:underline">
              Create account
            </Link>
          </span>
        </div>
      </div>
    </div>
  );
}
