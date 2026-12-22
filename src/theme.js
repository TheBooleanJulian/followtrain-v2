// Colours of the train page. Each preset has a light and a dark version; the page follows the dark-mode switch.
export const PRESETS = [
  { name: 'Default', light: { primary: '#8b5cf6', secondary: '#ec4899', text: '#1f2937', card: '#ffffff', accent: '#4f46e5' }, dark: { primary: '#6d28d9', secondary: '#9d174d', text: '#f9fafb', card: '#1f2937', accent: '#a5b4fc' } },
  { name: 'Ocean', light: { primary: '#3b82f6', secondary: '#06b6d4', text: '#1f2937', card: '#f0f9ff', accent: '#0369a1' }, dark: { primary: '#1e40af', secondary: '#155e75', text: '#f0f9ff', card: '#172554', accent: '#7dd3fc' } },
  { name: 'Forest', light: { primary: '#10b981', secondary: '#8b5cf6', text: '#1f2937', card: '#f0fdf4', accent: '#047857' }, dark: { primary: '#065f46', secondary: '#4c1d95', text: '#ecfdf5', card: '#022c22', accent: '#6ee7b7' } },
  { name: 'Grey', light: { primary: '#6b7280', secondary: '#9ca3af', text: '#111827', card: '#f9fafb', accent: '#374151' }, dark: { primary: '#374151', secondary: '#111827', text: '#f3f4f6', card: '#1f2937', accent: '#d1d5db' } },
  { name: 'Black', light: { primary: '#111827', secondary: '#6d28d9', text: '#111827', card: '#ffffff', accent: '#6d28d9' }, dark: { primary: '#000000', secondary: '#000000', text: '#ffffff', card: '#171717', accent: '#c4b5fd' } },
];

const KEY = 'followtrain_theme';
export const loadTheme = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (PRESETS[saved?.preset]) return { preset: saved.preset, custom: saved.custom || {} };
  } catch { /* fall through to the default */ }
  return { preset: 0, custom: {} };
};
export const saveTheme = (theme) => localStorage.setItem(KEY, JSON.stringify(theme));
export const themeColors = (theme, dark) => ({ ...PRESETS[theme.preset][dark ? 'dark' : 'light'], ...theme.custom });
