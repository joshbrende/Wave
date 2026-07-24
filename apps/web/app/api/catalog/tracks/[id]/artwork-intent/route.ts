import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import { createArtworkIntent } from '@/src/lib/server-api';

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  }

  try {
    const { id } = await params;
    const body = (await request.json()) as { contentType?: string; byteSize?: number };
    if (!body.contentType) {
      return NextResponse.json({ error: 'Cover content type is required' }, { status: 400 });
    }
    const intent = await createArtworkIntent(id, {
      contentType: body.contentType,
      byteSize: body.byteSize,
    });
    return NextResponse.json(intent);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not start cover upload';
    return NextResponse.json({ error: message }, { status: /not found/i.test(message) ? 404 : 502 });
  }
}
