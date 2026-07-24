'use client';

import { Download } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

type Metric = 'totalStreams' | 'totalVotes' | 'monthlyListeners';
type Template = 'milestone' | 'trackSpotlight';

const CONTROL_CLASS =
  'flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm';

const METRIC_OPTIONS: Array<{ value: Metric; label: string }> = [
  { value: 'totalStreams', label: 'Total streams' },
  { value: 'totalVotes', label: 'Total votes' },
  { value: 'monthlyListeners', label: 'Monthly listeners' },
];

const TEMPLATE_OPTIONS: Array<{ value: Template; label: string }> = [
  { value: 'milestone', label: 'Milestone' },
  { value: 'trackSpotlight', label: 'Track spotlight' },
];

type Props = {
  scope: 'profile' | 'track';
  trackId?: string;
};

export function ShareStatsPanel({ scope, trackId }: Props) {
  const [metric, setMetric] = useState<Metric>('totalStreams');
  const [template, setTemplate] = useState<Template>(
    scope === 'track' ? 'trackSpotlight' : 'milestone',
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  async function generate() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/creator/share-cards', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scope, trackId, metric, template }),
      });

      if (!res.ok) {
        let message = 'Could not generate share card';
        try {
          const data = (await res.json()) as { error?: string };
          if (data.error) message = data.error;
        } catch {
          // Non-JSON error body; keep the default message.
        }
        setError(message);
        return;
      }

      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);

      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = 'wave-stats.png';
      document.body.appendChild(link);
      link.click();
      link.remove();

      setPreviewUrl((current) => {
        if (current) URL.revokeObjectURL(current);
        return objectUrl;
      });
    } catch {
      setError('Could not generate share card');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="shadow-sm">
      <CardHeader>
        <CardTitle className="text-base">Share card</CardTitle>
        <CardDescription>
          Generate a Wave-branded PNG of your real numbers to post anywhere.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <label
              htmlFor="share-metric"
              className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground"
            >
              Metric
            </label>
            <select
              id="share-metric"
              className={CONTROL_CLASS}
              value={metric}
              onChange={(event) => setMetric(event.target.value as Metric)}
            >
              {METRIC_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <label
              htmlFor="share-template"
              className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground"
            >
              Template
            </label>
            <select
              id="share-template"
              className={CONTROL_CLASS}
              value={template}
              onChange={(event) => setTemplate(event.target.value as Template)}
            >
              {TEMPLATE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <Button type="button" onClick={() => void generate()} disabled={busy}>
          <Download className="size-4" />
          {busy ? 'Rendering…' : 'Download share card'}
        </Button>

        {error ? (
          <p className="text-sm text-destructive" role="alert">
            {error}
          </p>
        ) : null}

        {previewUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={previewUrl}
            alt="Wave share card preview"
            className="w-full rounded-lg border border-border"
          />
        ) : null}
      </CardContent>
    </Card>
  );
}
