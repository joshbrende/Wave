import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import { fetchMe } from '@/src/lib/server-api';

export async function GET() {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const me = await fetchMe();
    return NextResponse.json(me);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load profile';
    const status = message.toLowerCase().includes('unauthorized') ? 401 : 502;
    return NextResponse.json({ error: message }, { status });
  }
}
