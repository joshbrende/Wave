import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import { createUploadIntent } from '@/src/lib/server-api';

export async function POST(request: Request) {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  }

  try {
    const body = (await request.json()) as { contentType?: string; byteSize?: number };
    if (!body.contentType) {
      return NextResponse.json({ error: 'Audio content type is required' }, { status: 400 });
    }
    const intent = await createUploadIntent({
      contentType: body.contentType,
      byteSize: body.byteSize,
    });
    return NextResponse.json(intent);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not start upload';
    return NextResponse.json({ error: message }, { status: /creator|forbidden/i.test(message) ? 403 : 502 });
  }
}
