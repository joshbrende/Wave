import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import { createServerApiClient } from '@/src/lib/server-api';

type CreatorProfileBody = {
  bio?: string | null;
  dayJob?: string | null;
};

async function forwardCreatorProfile(method: 'POST' | 'PATCH', body: CreatorProfileBody) {
  const api = await createServerApiClient();
  return api<unknown>('/v1/me/creator-profile', {
    method,
    body: JSON.stringify(body),
  });
}

export async function POST(request: Request) {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = (await request.json()) as CreatorProfileBody;
    const result = await forwardCreatorProfile('POST', body);
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to create creator profile';
    const status = message.toLowerCase().includes('unauthorized') ? 401 : 502;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function PATCH(request: Request) {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = (await request.json()) as CreatorProfileBody;
    const result = await forwardCreatorProfile('PATCH', body);
    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to update creator profile';
    const status = message.toLowerCase().includes('unauthorized') ? 401 : 502;
    return NextResponse.json({ error: message }, { status });
  }
}
