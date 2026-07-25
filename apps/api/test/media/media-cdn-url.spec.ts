import { describe, expect, it } from 'vitest';
import {
  normalizeMediaCdnBase,
  shouldUseMediaCdnBase,
} from '../../src/media/media-cdn-url';

describe('normalizeMediaCdnBase', () => {
  it('returns undefined for empty or whitespace-only input', () => {
    expect(normalizeMediaCdnBase(undefined)).toBeUndefined();
    expect(normalizeMediaCdnBase('')).toBeUndefined();
    expect(normalizeMediaCdnBase('   ')).toBeUndefined();
  });

  it('trims whitespace and strips trailing slashes', () => {
    expect(normalizeMediaCdnBase('  https://cdn.example.com/  ')).toBe(
      'https://cdn.example.com',
    );
    expect(normalizeMediaCdnBase('https://cdn.example.com///')).toBe(
      'https://cdn.example.com',
    );
  });

  it('preserves a valid base without modification', () => {
    expect(normalizeMediaCdnBase('https://cdn.example.com')).toBe(
      'https://cdn.example.com',
    );
  });
});

describe('shouldUseMediaCdnBase', () => {
  it('returns false when cdn base is missing or blank', () => {
    expect(shouldUseMediaCdnBase(undefined)).toBe(false);
    expect(shouldUseMediaCdnBase('')).toBe(false);
    expect(shouldUseMediaCdnBase('   ')).toBe(false);
  });

  it('returns false for memory: scheme URLs', () => {
    expect(
      shouldUseMediaCdnBase('https://cdn.example.com', 'memory:demo/track.mp3'),
    ).toBe(false);
  });

  it('returns true when cdn base is set and scheme is not memory:', () => {
    expect(shouldUseMediaCdnBase('https://cdn.example.com')).toBe(true);
    expect(
      shouldUseMediaCdnBase('https://cdn.example.com/', 'https://r2.example.com/obj'),
    ).toBe(true);
  });
});
