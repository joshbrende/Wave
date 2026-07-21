import { clerkMiddleware, createRouteMatcher } from '@clerk/nextjs/server';

const isPublicRoute = createRouteMatcher([
  '/',
  '/discover(.*)',
  '/browse(.*)',
  '/charts(.*)',
  '/commission(.*)',
  '/track(.*)',
  '/studios(.*)',
  '/boosts(.*)',
  '/sign-in(.*)',
  '/sign-up(.*)',
  '/terms',
  '/privacy',
  '/demo(.*)',
  // Return JSON 401 from handlers instead of HTML redirect when signed out
  '/api/playback(.*)',
  '/api/commission(.*)',
  '/api/listener(.*)',
  '/api/claims(.*)',
  '/api/creator(.*)',
]);

export default clerkMiddleware(async (auth, request) => {
  if (!isPublicRoute(request)) {
    await auth.protect();
  }
});

export const config = {
  matcher: [
    // Skip Next internals + common static assets (including audio)
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest|mp3|wav|ogg|m4a|aac)).*)',
    '/(api|trpc)(.*)',
    '/__clerk/(.*)',
  ],
};
