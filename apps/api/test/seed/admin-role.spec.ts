import { describe, expect, it } from 'vitest';

export function rolesWithAdmin(existing: string[]): string[] {
  const set = new Set(existing);
  set.add('ADMIN');
  set.add('LISTENER');
  return [...set];
}

describe('rolesWithAdmin', () => {
  it('adds ADMIN without dropping CREATOR', () => {
    expect(rolesWithAdmin(['CREATOR', 'LISTENER']).sort()).toEqual(
      ['ADMIN', 'CREATOR', 'LISTENER'].sort(),
    );
  });
});
