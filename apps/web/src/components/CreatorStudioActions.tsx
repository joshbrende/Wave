import Link from 'next/link';
import { FileCheck2, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function CreatorStudioActions({ className }: { className?: string }) {
  return (
    <div className={className ?? 'flex flex-wrap gap-2'}>
      <Button asChild className="rounded-xl">
        <Link href="/creator/upload">
          <Upload className="size-4" />
          Upload a track
        </Link>
      </Button>
      <Button asChild variant="outline" className="rounded-xl">
        <Link href="/creator/claims">
          <FileCheck2 className="size-4" />
          Claim a track
        </Link>
      </Button>
    </div>
  );
}
