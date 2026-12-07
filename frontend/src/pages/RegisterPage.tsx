import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { BrandMark } from "@/components/BrandMark";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useAuth } from "@/features/auth/AuthContext";

export function RegisterPage() {
  const { user, signUp, resendVerificationEmail, isConfigured } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [verificationNotice, setVerificationNotice] = useState<string | null>(null);

  if (user) {
    return <Navigate to="/business-profile" replace />;
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    setError(null);
    setVerificationNotice(null);

    if (!email.trim() || !password) {
      setError("Please enter an email address and password.");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    const result = await signUp(email.trim(), password);
    setSubmitting(false);

    if (result.error) {
      setError(result.error);
      return;
    }

    if (result.requiresEmailVerification) {
      setVerificationNotice(
        "Account created. Please check your inbox to verify your email address before signing in.",
      );
      return;
    }

    navigate("/business-profile", { replace: true });
  };

  const handleResend = async () => {
    if (resending || !email.trim()) return;
    setResending(true);
    const result = await resendVerificationEmail(email.trim());
    setResending(false);
    if (result.error) {
      setError(result.error);
      return;
    }
    setVerificationNotice("Verification email resent. Please check your inbox.");
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F8F9FB] px-4 py-10">
      <main className="w-full max-w-[380px] space-y-6">
        <div className="flex flex-col items-center text-center">
          <Link to="/">
            <BrandMark />
          </Link>
          <h1 className="mt-5 text-xl font-semibold tracking-[-0.02em] text-[#171717]">
            Create your MarketMate account
          </h1>
          <p className="mt-1 text-sm text-[#737373]">
            Start with a free workspace for your business.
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
              <code className="font-mono">frontend/.env</code> to enable account registration.
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mb-4 rounded-md border border-[#FECACA] bg-[#FEE2E2] px-3.5 py-2.5 text-xs text-[#991B1B]"
            >
              {error}
            </div>
          )}

          {verificationNotice && (
            <div
              role="status"
              className="mb-4 rounded-md border border-[#C6DFCA] bg-[#EAF2EB] px-3.5 py-2.5 text-xs text-[#166534] space-y-2"
            >
              <p>{verificationNotice}</p>
              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => void handleResend()}
                  disabled={resending}
                  className="font-medium underline hover:no-underline cursor-pointer"
                >
                  {resending ? "Resending..." : "Resend email"}
                </button>
                <Link to="/login" className="font-medium underline hover:no-underline">
                  Go to sign in →
                </Link>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div className="space-y-1.5">
              <label
                htmlFor="register-email"
                className="block text-xs font-medium text-[#171717]"
              >
                Business email
              </label>
              <Input
                id="register-email"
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
                htmlFor="register-password"
                className="block text-xs font-medium text-[#171717]"
              >
                Password
              </label>
              <Input
                id="register-password"
                type="password"
                autoComplete="new-password"
                placeholder="At least 8 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="register-confirm"
                className="block text-xs font-medium text-[#171717]"
              >
                Confirm password
              </label>
              <Input
                id="register-confirm"
                type="password"
                autoComplete="new-password"
                placeholder="Re-enter your password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
            </div>

            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? "Creating account..." : "Create account"}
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
            Already registered?{" "}
            <Link to="/login" className="font-medium text-[#166534] hover:underline">
              Sign in
            </Link>
          </span>
        </div>
      </main>
    </div>
  );
}
