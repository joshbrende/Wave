import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import { rateTrack } from '@/src/lib/server-api';

export async function POST(request: Request) {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: 'Sign in required to rate tracks' }, { status: 401 });
  }

  let trackId: string | undefined;
  let score = 0;
  try {
    const body = (await request.json()) as { trackId?: string; score?: number };
    trackId = body.trackId?.trim();
    if (typeof body.score === 'number') score = body.score;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  if (!trackId) {
    return NextResponse.json({ error: 'trackId is required' }, { status: 400 });
  }
  if (!Number.isInteger(score) || score < 1 || score > 5) {
    return NextResponse.json({ error: 'score must be an integer from 1 to 5' }, { status: 400 });
  }

  try {
    const result = await rateTrack(trackId, score);
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Rating failed';
    const status = /not found/i.test(message) ? 404 : /between|1 and 5/i.test(message) ? 400 : 502;
    return NextResponse.json({ error: message }, { status });
  }
}
