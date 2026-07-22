export const waveClerkAppearance = {
  variables: {
    colorPrimary: '#b026ff',
    colorText: '#0a0a0a',
    colorTextSecondary: '#71717a',
    colorBackground: '#ffffff',
    colorInputBackground: '#ffffff',
    colorInputText: '#0a0a0a',
    borderRadius: '0.5rem',
    fontFamily: 'var(--font-body-loaded), "DM Sans", ui-sans-serif, system-ui, sans-serif',
    fontFamilyButtons: 'var(--font-display-loaded), "Space Grotesk", ui-sans-serif, system-ui, sans-serif',
  },
  elements: {
    rootBox: 'w-full',
    card: 'shadow-none border border-border rounded-xl bg-card',
    headerTitle: 'font-display font-bold tracking-tight',
    headerSubtitle: 'text-muted-foreground',
    socialButtonsBlockButton:
      'border border-border bg-background text-foreground hover:bg-muted transition-colors',
    formButtonPrimary:
      'bg-primary text-primary-foreground hover:bg-primary/90 font-semibold shadow-none',
    footerActionLink: 'text-primary hover:text-primary/80',
    formFieldInput: 'border-border focus:ring-primary',
    dividerLine: 'bg-border',
    dividerText: 'text-muted-foreground',
    identityPreviewEditButton: 'text-primary',
  },
};
