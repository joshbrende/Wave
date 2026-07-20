import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import { listCreatorTracks } from '@/src/lib/server-api';

export async function GET() {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  }

  try {
    const tracks = await listCreatorTracks();
    return NextResponse.json(tracks);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load tracks';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
