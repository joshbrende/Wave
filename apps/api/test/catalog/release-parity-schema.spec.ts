import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const schemaPath = join(__dirname, '../../prisma/schema.prisma');

describe('release parity schema contract', () => {
  it('schema defines Track lyrics/releaseYear and TrackVote unique', () => {
    const schema = readFileSync(schemaPath, 'utf8');

    expect(schema).toContain('lyrics');
    expect(schema).toContain('releaseYear');
    expect(schema).toContain('model TrackVote');
    expect(schema).toContain('@@unique([trackId, userId])');
    expect(schema).toMatch(/votes\s+TrackVote\[\]/);
    expect(schema).toMatch(/trackVotes\s+TrackVote\[\]/);
  });
});
