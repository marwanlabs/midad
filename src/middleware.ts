import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";

const isPublicRoute = createRouteMatcher([
  "/welcome(.*)",
  "/sign-in(.*)",
  "/sign-up(.*)",
  "/manifest.json(.*)",
  "/sw.js",
  "/icon.svg",
  "/icon-192.png",
  "/icon-512.png",
]);

export default clerkMiddleware(async (auth, request) => {
  if (!isPublicRoute(request)) {
    await auth.protect();
  }
});

export const config = {
  matcher: [
    "/((?!_next|manifest\\.json|manifest\\.webmanifest|sw\\.js|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
