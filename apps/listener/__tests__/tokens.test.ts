import { tokens } from '../src/theme/tokens';

describe('listener tokens', () => {
  test('exposes the Wavelength VHS palette', () => {
    expect(tokens.colors.charcoal).toBe('#1A1A1A');
    expect(tokens.colors.magenta).toBe('#E91E8C');
    expect(tokens.colors.beige).toBe('#C4B59A');
    expect(tokens.colors.orange).toBe('#F05A28');
    expect(tokens.colors.yellow).toBe('#F5C518');
    expect(tokens.colors.red).toBe('#E31C23');
  });
});
