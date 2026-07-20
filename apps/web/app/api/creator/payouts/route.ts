import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import { getCreatorPayouts } from '@/src/lib/server-api';

export async function GET() {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  }

  try {
    const payouts = await getCreatorPayouts();
    return NextResponse.json(payouts);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load payouts';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
