import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import { submitClaim } from '@/src/lib/server-api';

export async function POST(request: Request) {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: 'Sign in required to claim tracks' }, { status: 401 });
  }

  let trackId: string | undefined;
  try {
    const body = (await request.json()) as { trackId?: string };
    trackId = body.trackId?.trim();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  if (!trackId) {
    return NextResponse.json({ error: 'trackId is required' }, { status: 400 });
  }

  try {
    const result = await submitClaim(trackId);
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Claim failed';
    const status = /not found/i.test(message) ? 404 : 502;
    return NextResponse.json({ error: message }, { status });
  }
}
