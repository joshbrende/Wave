import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import { updateTrackMetadata } from '@/src/lib/server-api';

type Params = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Params) {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  }

  try {
    const { id } = await params;
    const body = (await request.json()) as {
      title?: string;
      lyrics?: string | null;
      releaseYear?: number | null;
    };
    return NextResponse.json(
      await updateTrackMetadata(id, {
        title: body.title,
        lyrics: body.lyrics,
        releaseYear: body.releaseYear,
      }),
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not save release details';
    return NextResponse.json({ error: message }, { status: /not found/i.test(message) ? 404 : 502 });
  }
}
