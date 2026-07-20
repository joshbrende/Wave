import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import { listCreatorInbox } from '@/src/lib/server-api';

export async function GET() {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  }

  try {
    const inbox = await listCreatorInbox();
    return NextResponse.json(inbox);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load claim inbox';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
