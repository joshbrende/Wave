import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import { updateTrackCharacteristics } from '@/src/lib/server-api';
import type { TrackOutputClass } from '@/src/lib/api';

type Params = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Params) {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  }

  try {
    const { id } = await params;
    const body = (await request.json()) as {
      outputClass?: TrackOutputClass;
      generationPlatform?: string;
    };
    if (!body.outputClass || !body.generationPlatform) {
      return NextResponse.json({ error: 'Output class and platform are required' }, { status: 400 });
    }
    return NextResponse.json(
      await updateTrackCharacteristics(id, {
        outputClass: body.outputClass,
        generationPlatform: body.generationPlatform,
      }),
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not save release details';
    return NextResponse.json({ error: message }, { status: /not found/i.test(message) ? 404 : 502 });
  }
}
