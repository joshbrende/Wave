import { describe, expect, it } from 'vitest';
import { publishBlockers, type ReleaseDraft } from '../src/lib/release-form';

function validDraft(overrides: Partial<ReleaseDraft> = {}): ReleaseDraft {
  return {
    title: 'Night Circuit',
    outputClass: 'FULL_SONG',
    generationPlatform: 'suno',
    categorySlugs: ['electronic'],
    releaseYear: 2024,
    lyrics: '',
    hasArtwork: true,
    hasAudio: true,
    ...overrides,
  };
}

describe('publishBlockers', () => {
  it('returns no blockers for a complete draft', () => {
    expect(publishBlockers(validDraft())).toEqual([]);
  });

  it('flags a missing audio file', () => {
    expect(publishBlockers(validDraft({ hasAudio: false }))).toContain('Audio file');
  });

  it('flags a blank or placeholder title', () => {
    expect(publishBlockers(validDraft({ title: '   ' }))).toContain('Title');
    expect(publishBlockers(validDraft({ title: 'Untitled' }))).toContain('Title');
  });

  it('flags missing cover art', () => {
    expect(publishBlockers(validDraft({ hasArtwork: false }))).toContain('Cover art');
  });

  it('flags an unset or draft platform', () => {
    expect(publishBlockers(validDraft({ generationPlatform: '' }))).toContain('Platform');
    expect(publishBlockers(validDraft({ generationPlatform: 'wave-draft' }))).toContain('Platform');
  });

  it('flags an empty genre list', () => {
    expect(publishBlockers(validDraft({ categorySlugs: [] }))).toContain('At least one genre');
  });

  it('flags a missing or out-of-range release year', () => {
    expect(publishBlockers(validDraft({ releaseYear: null }))).toContain('Release year');
    expect(publishBlockers(validDraft({ releaseYear: 999 }))).toContain('Release year');
    expect(publishBlockers(validDraft({ releaseYear: 2101 }))).toContain('Release year');
  });

  it('accumulates every blocker for an empty draft', () => {
    expect(
      publishBlockers({
        title: '',
        outputClass: 'FULL_SONG',
        generationPlatform: 'wave-draft',
        categorySlugs: [],
        releaseYear: null,
        lyrics: '',
        hasArtwork: false,
        hasAudio: false,
      }),
    ).toEqual(['Audio file', 'Title', 'Cover art', 'Platform', 'At least one genre', 'Release year']);
  });
});
