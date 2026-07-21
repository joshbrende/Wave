import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import { setCategories } from '@/src/lib/server-api';

type Params = { params: Promise<{ id: string }> };

export async function PUT(request: Request, { params }: Params) {
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  }

  try {
    const { id } = await params;
    const body = (await request.json()) as { categorySlugs?: string[] };
    if (!Array.isArray(body.categorySlugs)) {
      return NextResponse.json({ error: 'Genres are required' }, { status: 400 });
    }
    return NextResponse.json(await setCategories(id, body.categorySlugs));
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not save genres';
    return NextResponse.json({ error: message }, { status: /not found/i.test(message) ? 404 : 502 });
  }
}
