import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import { recordPlaybackEvent } from '@/src/lib/server-api';

export async function POST(request: Request) {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  let body: { trackId?: string; sessionId?: string; progressMs?: number };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const trackId = body.trackId?.trim();
  const sessionId = body.sessionId?.trim();
  const progressMs = Number(body.progressMs ?? 0);

  if (!trackId || !sessionId || !Number.isFinite(progressMs) || progressMs < 0) {
    return NextResponse.json({ error: 'trackId, sessionId, and progressMs are required' }, { status: 400 });
  }

  try {
    const result = await recordPlaybackEvent({ trackId, sessionId, progressMs });
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Playback event failed';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
