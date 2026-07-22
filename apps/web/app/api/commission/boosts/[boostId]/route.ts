import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import { fetchBoost } from '@/src/lib/server-api';

type Params = { params: Promise<{ boostId: string }> };

export async function GET(_request: Request, { params }: Params) {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  }

  const { boostId } = await params;
  try {
    const boost = await fetchBoost(boostId);
    return NextResponse.json(boost);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Boost not found';
    const status = /forbidden/i.test(message) ? 403 : /not found/i.test(message) ? 404 : 502;
    return NextResponse.json({ error: message }, { status });
  }
}
