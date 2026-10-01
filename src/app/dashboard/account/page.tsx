import { auth } from "@/lib/auth";
import { ChangePasswordForm } from "./ChangePasswordForm";

export default async function AccountPage() {
  const session = await auth();

  return (
    <div className="max-w-2xl" data-testid="account-page">
      <h1 className="text-2xl font-bold text-gray-900 mb-2">Account</h1>
      {session?.user?.email && (
        <p className="text-sm text-gray-600 mb-6">
          Signed in as <span className="font-medium text-gray-900">{session.user.email}</span>
        </p>
      )}
      <ChangePasswordForm />
    </div>
  );
}
