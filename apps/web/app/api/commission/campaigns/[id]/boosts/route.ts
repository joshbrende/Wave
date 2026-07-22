import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import { createBoost } from '@/src/lib/server-api';

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: 'Sign in required to boost' }, { status: 401 });
  }

  const { id } = await params;
  let shortlistEntryId: string | undefined;
  let amountCents = 500;

  try {
    const body = (await request.json()) as {
      shortlistEntryId?: string;
      amountCents?: number;
    };
    shortlistEntryId = body.shortlistEntryId?.trim();
    if (typeof body.amountCents === 'number') {
      amountCents = body.amountCents;
    }
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  if (!shortlistEntryId) {
    return NextResponse.json({ error: 'shortlistEntryId is required' }, { status: 400 });
  }

  try {
    const checkout = await createBoost(id, shortlistEntryId, amountCents);
    return NextResponse.json(checkout);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Boost failed';
    const status = /unauthorized/i.test(message)
      ? 401
      : /amount|cap|not open|closed/i.test(message)
        ? 400
        : 502;
    return NextResponse.json({ error: message }, { status });
  }
}
