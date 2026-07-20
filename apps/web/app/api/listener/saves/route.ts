import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import { listSaves, toggleSave } from '@/src/lib/server-api';

export async function GET() {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  }

  try {
    const saves = await listSaves();
    return NextResponse.json(saves);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to list saves';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}

export async function POST(request: Request) {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: 'Sign in required to save tracks' }, { status: 401 });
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
    const result = await toggleSave(trackId);
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Save failed';
    const status = /not found/i.test(message) ? 404 : 502;
    return NextResponse.json({ error: message }, { status });
  }
}
