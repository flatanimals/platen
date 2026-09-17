import "next-auth";
import "next-auth/jwt";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      email: string;
      name?: string | null;
      accountId: string;
      isOwner: boolean;
    };
  }

  interface User {
    id: string;
    email: string;
    name?: string | null;
    accountId: string;
    isOwner: boolean;
  }
}

declare module "@auth/core/jwt" {
  interface JWT {
    id: string;
    accountId: string;
    isOwner: boolean;
  }
}
