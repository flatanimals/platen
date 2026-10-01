import { isSignupEnabled } from "@/lib/signup";
import { SignInForm } from "./SignInForm";

// SIGNUP_ENABLED is a runtime env var: render per request, not at build time.
export const dynamic = "force-dynamic";

export default function SignInPage() {
  return <SignInForm signupEnabled={isSignupEnabled()} />;
}
