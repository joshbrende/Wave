import { NextResponse } from 'next/server';
import { recordTrackShare } from '@/src/lib/server-api';

export async function POST(request: Request) {
  let trackId: string | undefined;
  let channel: 'copy' | 'system' | undefined;
  try {
    const body = (await request.json()) as { trackId?: string; channel?: string };
    trackId = body.trackId?.trim();
    if (body.channel === 'copy' || body.channel === 'system') {
      channel = body.channel;
    }
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  if (!trackId || !channel) {
    return NextResponse.json(
      { error: 'trackId and a valid channel are required' },
      { status: 400 },
    );
  }

  try {
    const share = await recordTrackShare(trackId, channel);
    return NextResponse.json(share);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Share tracking failed';
    const status = /not found/i.test(message) ? 404 : /rate limit/i.test(message) ? 429 : 502;
    return NextResponse.json({ error: message }, { status });
  }
}
