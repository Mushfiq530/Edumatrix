// EduMatrix brand, taken from the web app's "Design v2" tokens (web/src/design-overrides.css).
// Same identity, tuned for touch: pressed states replace hover, and toggles use the lime accent.
export interface Palette {
  dark: boolean;
  bg: string; surface: string; raised: string; text: string; muted: string; line: string;
  brand1: string; brand2: string; brand3: string; accent: string; accentInk: string;
  primaryBg: string; primaryFg: string; secondaryBg: string; secondaryFg: string;
  success: string; successBg: string; warning: string; warningBg: string; danger: string; dangerBg: string; info: string;
  pressed: string; selected: string; selectedFg: string; tabActiveBg: string; tabActiveFg: string;
  hero: [string, string, string]; heroText: string; heroMuted: string; shadow: string; overlay: string;
}

export const light: Palette = {
  dark: false,
  bg: '#eef3ee', surface: '#f8fbf7', raised: '#ffffff', text: '#16282e', muted: '#5d7178', line: '#dbe5dd',
  brand1: '#12333c', brand2: '#245966', brand3: '#246b7a', accent: '#c8ec58', accentInk: '#18260b',
  primaryBg: '#12333c', primaryFg: '#e9f7bf', secondaryBg: '#c8ec58', secondaryFg: '#18260b',
  success: '#1f8a64', successBg: '#e3f4ec', warning: '#a9681a', warningBg: '#f7eeda', danger: '#bb4347', dangerBg: '#f9e7e7', info: '#2f7f8a',
  pressed: '#e3edd2', selected: '#12333c', selectedFg: '#e9f7bf', tabActiveBg: '#e4f5b5', tabActiveFg: '#12333c',
  hero: ['#12333c', '#1b4b55', '#245966'], heroText: '#f3fbe4', heroMuted: '#bcd6c8', shadow: '#10303a', overlay: 'rgba(14,23,26,0.45)',
};

export const dark: Palette = {
  dark: true,
  bg: '#0e171a', surface: '#162326', raised: '#1b2c30', text: '#e7efec', muted: '#9aadaa', line: '#293c40',
  brand1: '#c8ec58', brand2: '#a9d047', brand3: '#7fb2be', accent: '#c8ec58', accentInk: '#152308',
  primaryBg: '#c8ec58', primaryFg: '#152308', secondaryBg: '#23414a', secondaryFg: '#e7f3d4',
  success: '#5cc39a', successBg: '#12332a', warning: '#e0ad63', warningBg: '#33291a', danger: '#e58a8c', dangerBg: '#381f20', info: '#74bcc4',
  pressed: '#223538', selected: '#c8ec58', selectedFg: '#152308', tabActiveBg: '#2a3d1f', tabActiveFg: '#c8ec58',
  hero: ['#12333c', '#173f48', '#1f5360'], heroText: '#f3fbe4', heroMuted: '#a9c6b9', shadow: '#000000', overlay: 'rgba(0,0,0,0.55)',
};

export const radius = { sm: 10, md: 16, lg: 22, xl: 28, pill: 999 };
export const space = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32 };
