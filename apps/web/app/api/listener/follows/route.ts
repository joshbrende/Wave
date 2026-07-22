import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import { listFollows, toggleFollow } from '@/src/lib/server-api';

export async function GET() {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  }

  try {
    const follows = await listFollows();
    return NextResponse.json(follows);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to list follows';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}

export async function POST(request: Request) {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: 'Sign in required to follow creators' }, { status: 401 });
  }

  let creatorProfileId: string | undefined;
  try {
    const body = (await request.json()) as { creatorProfileId?: string };
    creatorProfileId = body.creatorProfileId?.trim();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  if (!creatorProfileId) {
    return NextResponse.json({ error: 'creatorProfileId is required' }, { status: 400 });
  }

  try {
    const result = await toggleFollow(creatorProfileId);
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Follow failed';
    const status = /not found/i.test(message) ? 404 : 502;
    return NextResponse.json({ error: message }, { status });
  }
}
