import { PropsWithChildren, createContext, useContext } from 'react';

import { tokens } from './tokens';

type Theme = typeof tokens;

const ThemeContext = createContext<Theme>(tokens);

export function ThemeProvider({ children }: PropsWithChildren) {
  return <ThemeContext.Provider value={tokens}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}
