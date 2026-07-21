import { AlertCircle, CheckCircle2, Clock3 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import type { AudioProfile } from '@/src/lib/server-api';

function number(value: number | null, suffix = '', digits = 1) {
  return value === null ? '—' : `${value.toFixed(digits)}${suffix}`;
}

function statusCopy(profile: AudioProfile | null) {
  if (!profile || profile.status.toLowerCase() === 'pending') {
    return { title: 'Still analyzing', body: 'Wave is measuring your uploaded audio. You can finish release details meanwhile.', icon: Clock3 };
  }
  if (profile.status.toLowerCase() === 'failed') {
    return { title: 'Analysis unavailable', body: profile.errorMessage ?? 'We could not analyze this audio.', icon: AlertCircle };
  }
  return { title: 'Audio profile', body: 'Measured from your uploaded file.', icon: CheckCircle2 };
}

export function AudioProfilePanel({ profile }: { profile: AudioProfile | null }) {
  const state = statusCopy(profile);
  const Icon = state.icon;

  return (
    <Card className="shadow-sm">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Icon className="size-4 text-primary" />
              {state.title}
            </CardTitle>
            <CardDescription className="mt-1">{state.body}</CardDescription>
          </div>
          {profile ? (
            <Badge variant={profile.mixReadiness === 'ready' ? 'default' : 'secondary'}>
              {profile.mixReadiness.replace(/_/g, ' ')}
            </Badge>
          ) : null}
        </div>
      </CardHeader>
      {profile && profile.status.toLowerCase() !== 'pending' && profile.status.toLowerCase() !== 'failed' ? (
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Readout label="Format" value={profile.format?.toUpperCase() ?? '—'} />
          <Readout label="Duration" value={profile.durationMs ? `${Math.round(profile.durationMs / 1000)} sec` : '—'} />
          <Readout label="Sample rate" value={profile.sampleRate ? `${profile.sampleRate / 1000} kHz` : '—'} />
          <Readout label="Integrated loudness" value={number(profile.integratedLoudnessLufs, ' LUFS')} />
          <Readout label="True peak" value={number(profile.truePeakDbtp, ' dBTP')} />
          <Readout label="Dynamic range" value={number(profile.dynamicRangeDb, ' dB')} />
          <Readout label="Estimated tempo" value={number(profile.bpmEstimated, ' BPM')} />
          <Readout label="Estimated key" value={profile.keyEstimated ?? '—'} />
          <Readout
            label="Uniqueness"
            value={profile.uniquenessStatus.replace(/_/g, ' ')}
            warning={profile.uniquenessStatus === 'possible_match'}
          />
        </CardContent>
      ) : null}
    </Card>
  );
}

function Readout({ label, value, warning = false }: { label: string; value: string; warning?: boolean }) {
  return (
    <div className="rounded-lg border border-border bg-muted/20 px-3 py-2">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className={warning ? 'mt-1 text-sm font-medium text-amber-600 dark:text-amber-400' : 'mt-1 text-sm font-medium'}>
        {value}
      </p>
    </div>
  );
}
