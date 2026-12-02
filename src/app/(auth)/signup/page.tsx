"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { CheckCircle, Eye, EyeOff, Loader2 } from "lucide-react";
import { getClientAuth, getClientDb } from "@/lib/firebase/client";
import { createUserWithEmailAndPassword, updateProfile } from "firebase/auth";
import { doc, setDoc, serverTimestamp } from "firebase/firestore";
import { Input } from "@/components/ui/input";
import {
  AuthSplitShell,
  establishClientSession,
} from "@/components/auth/auth-split-shell";

export default function SignupPage() {
  return (
    <Suspense fallback={null}>
      <SignupPageInner />
    </Suspense>
  );
}

function formatSignupError(err: unknown): string {
  const msg = err instanceof Error ? err.message : "Signup failed";
  if (msg.includes("auth/email-already-in-use")) {
    return "An account with this email already exists.";
  }
  if (msg.includes("auth/invalid-email")) {
    return "Invalid email address.";
  }
  if (msg.includes("auth/weak-password")) {
    return "Password is too weak. Use at least 6 characters.";
  }
  return msg;
}

function SignupPageInner() {
  const searchParams = useSearchParams();
  const inviteToken = searchParams.get("invite");

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);

  const destination = inviteToken
    ? `/join/${encodeURIComponent(inviteToken)}`
    : "/dashboard";

  const syncUserProfileDoc = async (uid: string, name: string, mail: string | null) => {
    try {
      const db = getClientDb();
      await setDoc(
        doc(db, "users", uid),
        {
          uid,
          fullName: name,
          email: mail,
          accountRole: "owner",
          role: "user",
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    } catch {
      // Safe to ignore because Admin SDK session endpoint initializes user and account documents.
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    setLoading(true);

    try {
      const auth = getClientAuth();
      const userCredential = await createUserWithEmailAndPassword(auth, email, password);
      const user = userCredential.user;
      await updateProfile(user, { displayName: fullName });
      await establishClientSession(user, { fullName });
      await syncUserProfileDoc(user.uid, fullName, user.email);

      setSuccess(true);
      setLoading(false);
      window.location.href = destination;
    } catch (err: unknown) {
      setError(formatSignupError(err));
      setLoading(false);
    }
  };

  if (success) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#EAF4F2] px-4 font-sans">
        <Link href="/" className="mb-8 flex items-center justify-center">
          <Image
            src="/techmine-logo.png"
            alt="Techmine CRM"
            width={220}
            height={60}
            priority
            className="h-14 w-auto object-contain"
          />
        </Link>
        <div className="w-full max-w-[400px] rounded-2xl border border-emerald-100 bg-white p-8 shadow-lg text-center">
          <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#E3F6E9] border border-[#03CF65]/25">
            <CheckCircle className="h-7 w-7 text-[#03CF65]" />
          </div>
          <h1 className="mb-2 text-xl font-extrabold text-[#0C1116] font-heading">
            Account created!
          </h1>
          <p className="text-sm text-slate-500">
            Redirecting you to your dashboard...
          </p>
        </div>
      </div>
    );
  }

  const loginHref = inviteToken
    ? `/login?invite=${encodeURIComponent(inviteToken)}`
    : "/login";
  const canSubmit =
    fullName.trim().length > 0 &&
    email.trim().length > 0 &&
    password.length >= 6 &&
    confirmPassword.length >= 6 &&
    !loading;

  return (
    <AuthSplitShell
      topPrompt="Already a member?"
      topLinkLabel="Log in"
      topLinkHref={loginHref}
      leftHeadline="Automate WhatsApp sales, support & broadcasts in minutes"
    >
      <div className="mb-7">
        <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-400 mb-1.5">
          GET STARTED FREE
        </p>
        <h1 className="text-[24px] sm:text-[26px] font-extrabold text-[#0C1116] font-heading tracking-tight">
          {inviteToken ? "Create account & join" : "Sign up for Techmine"}
        </h1>
      </div>

      <form onSubmit={handleSignup} className="space-y-4">
        {error && (
          <div className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-600 font-semibold">
            {error}
          </div>
        )}

        <Input
          id="fullName"
          type="text"
          aria-label="Full name"
          placeholder="Full name"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          required
          className="h-12 rounded-md border-slate-400/70 bg-white text-[#0C1116] px-3.5 text-sm font-medium placeholder:text-slate-400 focus-visible:border-[#0A474C] focus-visible:ring-1 focus-visible:ring-[#0A474C]"
        />

        <Input
          id="email"
          type="email"
          aria-label="Work or business email"
          placeholder="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          className="h-12 rounded-md border-slate-400/70 bg-white text-[#0C1116] px-3.5 text-sm font-medium placeholder:text-slate-400 focus-visible:border-[#0A474C] focus-visible:ring-1 focus-visible:ring-[#0A474C]"
        />

        <div className="relative">
          <Input
            id="password"
            type={showPassword ? "text" : "password"}
            aria-label="Password"
            placeholder="Password (min 6 characters)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            className="h-12 rounded-md border-slate-400/70 bg-white text-[#0C1116] pl-3.5 pr-11 text-sm font-medium placeholder:text-slate-400 focus-visible:border-[#0A474C] focus-visible:ring-1 focus-visible:ring-[#0A474C]"
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
          >
            {showPassword ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
          </button>
        </div>

        <div className="relative">
          <Input
            id="confirmPassword"
            type={showConfirm ? "text" : "password"}
            aria-label="Confirm password"
            placeholder="Confirm password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
            className="h-12 rounded-md border-slate-400/70 bg-white text-[#0C1116] pl-3.5 pr-11 text-sm font-medium placeholder:text-slate-400 focus-visible:border-[#0A474C] focus-visible:ring-1 focus-visible:ring-[#0A474C]"
          />
          <button
            type="button"
            onClick={() => setShowConfirm((prev) => !prev)}
            aria-label={showConfirm ? "Hide confirm password" : "Show confirm password"}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
          >
            {showConfirm ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
          </button>
        </div>

        <button
          type="submit"
          disabled={loading}
          className={`w-full h-11 rounded-md text-sm font-semibold transition-all flex items-center justify-center gap-2 cursor-pointer ${
            canSubmit
              ? "bg-[#03CF65] hover:bg-[#02B659] text-white shadow-xs"
              : "bg-slate-200 hover:bg-slate-300 text-slate-600"
          } disabled:opacity-60`}
        >
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          <span>{loading ? "Creating account..." : "Continue"}</span>
        </button>
      </form>

      <p className="mt-5 text-center text-[11px] text-slate-400 leading-relaxed">
        No credit card required • By signing up, you agree to our{" "}
        <Link href="/terms" className="text-[#0A474C] hover:underline">
          Terms
        </Link>{" "}
        &amp;{" "}
        <Link href="/privacy" className="text-[#0A474C] hover:underline">
          Privacy Policy
        </Link>
        .
      </p>
    </AuthSplitShell>
  );
}
