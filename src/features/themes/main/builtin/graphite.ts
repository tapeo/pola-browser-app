export const GRAPHITE_RAW: Record<string, unknown> = {
  version: 1,
  name: 'Graphite',
  appearance: 'system',
  vibrancy: false,
  base: { background: '#f2f2f2', foreground: '#1c1c1e', accent: '#5b6470' },
  variants: {
    light: {
      colors: {
        'label-2': '#1c1c1ea6',
        'label-3': '#1c1c1e80',
        placeholder: '#1c1c1e80',
        'focus-ring': '#5b6470cc',
        'profile-red': '#b3423a',
        'profile-orange': '#a8611f',
        'profile-yellow': '#8a6d12',
        'profile-green': '#4a7a45',
        'profile-teal': '#3a7680',
        'profile-blue': '#3f6aa8',
        'profile-purple': '#7a5a9e',
        'private': '#7a5a9e',
        'profile-pink': '#a84a6c'
      }
    },
    dark: {
      base: { background: '#1c1c1e', foreground: '#f2f2f2', accent: '#98989d' },
      colors: {
        'label-3': '#f2f2f266',
        placeholder: '#f2f2f266',
        'focus-ring': '#98989dcc',
        'profile-red': '#ff6961',
        'profile-orange': '#ffb340',
        'profile-yellow': '#ffd426',
        'profile-green': '#4cd964',
        'profile-teal': '#70d7ff',
        'profile-blue': '#409cff',
        'profile-purple': '#da8fff',
        'private': '#da8fff',
        'profile-pink': '#ff6482'
      }
    }
  }
}
