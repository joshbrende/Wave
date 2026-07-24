import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import { confirmArtwork } from '@/src/lib/server-api';

type Params = { params: Promise<{ id: string }> };

export async function POST(_request: Request, { params }: Params) {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  }

  try {
    const { id } = await params;
    return NextResponse.json(await confirmArtwork(id));
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not confirm cover upload';
    return NextResponse.json({ error: message }, { status: /not found/i.test(message) ? 404 : 502 });
  }
}
