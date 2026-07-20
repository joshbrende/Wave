import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import { castVote } from '@/src/lib/server-api';

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: 'Sign in required to vote' }, { status: 401 });
  }

  const { id } = await params;
  let shortlistEntryId: string | undefined;
  try {
    const body = (await request.json()) as { shortlistEntryId?: string };
    shortlistEntryId = body.shortlistEntryId?.trim();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  if (!shortlistEntryId) {
    return NextResponse.json({ error: 'shortlistEntryId is required' }, { status: 400 });
  }

  try {
    const campaign = await castVote(id, shortlistEntryId);
    return NextResponse.json(campaign);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Vote failed';
    const status = /unauthorized/i.test(message)
      ? 401
      : /not open|closed|already/i.test(message)
        ? 400
        : 502;
    return NextResponse.json({ error: message }, { status });
  }
}
