import { tokens } from '../src/theme/tokens';

describe('tokens', () => {
  test('exposes charcoal base and magenta accent', () => {
    expect(tokens.colors.charcoal).toMatch(/^#/);
    expect(tokens.colors.magenta).toMatch(/^#/);
    expect(tokens.colors.beige).toMatch(/^#/);
  });
});
