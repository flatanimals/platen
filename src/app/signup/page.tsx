import Link from "next/link";
import { isSignupEnabled } from "@/lib/signup";
import { SignUpForm } from "./SignUpForm";

// SIGNUP_ENABLED is a runtime env var: render per request, not at build time.
export const dynamic = "force-dynamic";

export default function SignUpPage() {
  if (isSignupEnabled()) {
    return <SignUpForm />;
  }

  return (
    <main className="min-h-screen flex flex-col items-center justify-center p-8">
      <div className="max-w-md w-full text-center" data-testid="signup-invite-only">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">Platen is invite-only right now</h1>
        <p className="text-gray-600 mb-8">
          We&apos;re onboarding a small group of businesses by hand. If you&apos;ve been invited,
          sign in with the login we sent you.
        </p>
        <Link
          href="/signin"
          className="inline-block py-3 px-6 bg-blue-600 text-white rounded-lg font-medium hover:bg-blue-700 transition-colors"
        >
          Sign in
        </Link>
      </div>
    </main>
  );
}
