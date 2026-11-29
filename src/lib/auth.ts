import { auth } from "@clerk/nextjs/server";

export async function getCurrentUserId(): Promise<string> {
  if (!process.env.CLERK_SECRET_KEY) {
    return "local-user";
  }
  const { userId } = await auth();
  return userId || "local-user";
}
