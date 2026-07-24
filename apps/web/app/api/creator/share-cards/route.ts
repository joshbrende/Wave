import { auth } from '@clerk/nextjs/server';
import { NextResponse } from 'next/server';
import { getApiBaseUrl } from '@/src/lib/server-api';

type ShareCardBody = {
  scope?: 'profile' | 'track';
  trackId?: string;
  metric?: 'totalStreams' | 'totalVotes' | 'monthlyListeners';
  template?: 'milestone' | 'trackSpotlight';
};

const METRICS = new Set(['totalStreams', 'totalVotes', 'monthlyListeners']);
const TEMPLATES = new Set(['milestone', 'trackSpotlight']);

export async function POST(request: Request) {
  const { userId, getToken } = await auth();
  if (!userId) {
    return NextResponse.json({ error: 'Sign in required' }, { status: 401 });
  }

  let body: ShareCardBody;
  try {
    body = (await request.json()) as ShareCardBody;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const scope = body.scope === 'track' ? 'track' : 'profile';
  if (!body.metric || !METRICS.has(body.metric)) {
    return NextResponse.json({ error: 'A valid metric is required' }, { status: 400 });
  }
  if (!body.template || !TEMPLATES.has(body.template)) {
    return NextResponse.json({ error: 'A valid template is required' }, { status: 400 });
  }
  if (scope === 'track' && !body.trackId) {
    return NextResponse.json({ error: 'trackId is required for track cards' }, { status: 400 });
  }

  const token = await getToken();
  const baseUrl = getApiBaseUrl().replace(/\/$/, '');

  let upstream: Response;
  try {
    upstream = await fetch(`${baseUrl}/v1/creator/share-cards`, {
      method: 'POST',
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({
        scope,
        trackId: scope === 'track' ? body.trackId : undefined,
        metric: body.metric,
        template: body.template,
      }),
    });
  } catch {
    return NextResponse.json({ error: 'Could not reach Wave API' }, { status: 502 });
  }

  if (!upstream.ok) {
    const message = await upstream.text();
    return NextResponse.json(
      { error: message || 'Share card generation failed' },
      { status: upstream.status },
    );
  }

  const png = await upstream.arrayBuffer();
  return new NextResponse(png, {
    status: 200,
    headers: {
      'Content-Type': 'image/png',
      'Content-Disposition': 'attachment; filename="wave-stats.png"',
      'Cache-Control': 'no-store',
    },
  });
}
