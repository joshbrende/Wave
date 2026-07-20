'use client';

import { AlertCircle, RefreshCw, ServerCrash } from 'lucide-react';
import { useState } from 'react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import type { ApiErrorKind } from '@/src/lib/api-errors';
import { cn } from '@/lib/utils';

type Props = {
  title: string;
  message: string;
  kind?: ApiErrorKind;
  developerHint?: string;
  onRetry?: () => void | Promise<void>;
  retrying?: boolean;
  className?: string;
};

export function SyncStatusBanner({
  title,
  message,
  kind = 'unknown',
  developerHint,
  onRetry,
  retrying = false,
  className,
}: Props) {
  const [showDev, setShowDev] = useState(false);
  const Icon = kind === 'offline' ? ServerCrash : AlertCircle;

  return (
    <Alert variant="warning" className={cn(className)}>
      <Icon />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-2">
          <AlertTitle>{title}</AlertTitle>
          <AlertDescription>{message}</AlertDescription>
          {developerHint ? (
            <div>
              <button
                type="button"
                onClick={() => setShowDev((open) => !open)}
                className="text-xs font-medium text-foreground underline-offset-4 hover:underline"
              >
                {showDev ? 'Hide technical details' : 'Show technical details'}
              </button>
              {showDev ? (
                <p className="mt-2 rounded-md border border-border bg-background px-3 py-2 text-xs leading-relaxed text-muted-foreground">
                  {developerHint}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
        {onRetry ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void onRetry()}
            disabled={retrying}
          >
            <RefreshCw className={cn('size-4', retrying && 'animate-spin')} />
            {retrying ? 'Retrying…' : 'Retry sync'}
          </Button>
        ) : null}
      </div>
    </Alert>
  );
}
