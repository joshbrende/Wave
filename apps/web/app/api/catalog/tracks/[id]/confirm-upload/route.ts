import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import { confirmUpload } from '@/src/lib/server-api';

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  }

  try {
    const { id } = await params;
    const body = (await request.json()) as { title?: string };
    if (!body.title?.trim()) {
      return NextResponse.json({ error: 'A title is required' }, { status: 400 });
    }
    const track = await confirmUpload(id, body.title.trim());
    return NextResponse.json(track);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not confirm upload';
    return NextResponse.json({ error: message }, { status: /not found/i.test(message) ? 404 : 502 });
  }
}
