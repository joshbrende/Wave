export type ReleaseDraft = {
  title: string;
  outputClass: string;
  generationPlatform: string;
  categorySlugs: string[];
  releaseYear: number | null;
  lyrics: string;
  hasArtwork: boolean;
  hasAudio: boolean;
};

export function publishBlockers(d: ReleaseDraft): string[] {
  const blockers: string[] = [];
  if (!d.hasAudio) blockers.push('Audio file');
  if (!d.title.trim() || d.title.trim() === 'Untitled') blockers.push('Title');
  if (!d.hasArtwork) blockers.push('Cover art');
  if (!d.generationPlatform || d.generationPlatform === 'wave-draft') blockers.push('Platform');
  if (!d.categorySlugs.length) blockers.push('At least one genre');
  if (d.releaseYear == null || d.releaseYear < 1000 || d.releaseYear > 2100) blockers.push('Release year');
  return blockers;
}
