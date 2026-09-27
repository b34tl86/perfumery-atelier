import { createAuthClient } from "@neondatabase/auth/react";

export const authClient = createAuthClient();
export const { signIn, signOut, useSession } = authClient;
