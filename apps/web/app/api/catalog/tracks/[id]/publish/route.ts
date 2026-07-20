import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import { publishCreatorTrack } from '@/src/lib/server-api';

type Params = { params: Promise<{ id: string }> };

export async function POST(_request: Request, { params }: Params) {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  }

  const { id } = await params;
  try {
    const track = await publishCreatorTrack(id);
    return NextResponse.json(track);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Publish failed';
    const status = /forbidden/i.test(message)
      ? 403
      : /not found/i.test(message)
        ? 404
        : /attributed|publish/i.test(message)
          ? 400
          : 502;
    return NextResponse.json({ error: message }, { status });
  }
}
