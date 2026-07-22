import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import { getCreatorStats } from '@/src/lib/server-api';

export async function GET() {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  }

  try {
    const stats = await getCreatorStats();
    return NextResponse.json(stats);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load stats';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
