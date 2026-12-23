import type { ReactNode } from 'react'
import type { ThemeSlot, ThemeSummary, ThemePreviewPalette } from '@/shared/common/types'

import { Icon } from '@/shared/renderer/ui/Icon'

function paletteForSlot(theme: ThemeSummary, slot: ThemeSlot): ThemePreviewPalette | undefined {
  const current = theme.preview[slot]
  if (current) {
    return current
  }
  let other: ThemeSlot = 'light'
  if (slot === 'light') {
    other = 'dark'
  }
  return theme.preview[other]
}

function BrokenPreview(): ReactNode {
  return (
    <span className="theme-preview broken" aria-hidden="true">
      <Icon name="warning" />
    </span>
  )
}

export function ThemePreview({ theme, slot }: { theme: ThemeSummary; slot: ThemeSlot }): ReactNode {
  if (theme.status === 'error') {
    return <BrokenPreview />
  }
  const palette = paletteForSlot(theme, slot)
  if (!palette) {
    return <BrokenPreview />
  }
  return (
    <span
      className="theme-preview"
      aria-hidden="true"
      style={{ fontFamily: palette.fontSans, borderColor: palette.separator }}
    >
      <span className="theme-preview-sidebar" style={{ background: palette.sidebar }}>
        <span className="theme-preview-essentials">
          <span
            className="theme-preview-essential"
            style={{
              background: palette.essentialAvatarBg,
              borderColor: palette.essentialBorder,
              borderRadius: palette.essentialRadius
            }}
          />
          <span
            className="theme-preview-essential"
            style={{
              background: palette.essentialAvatarBg,
              borderColor: palette.essentialBorder,
              borderRadius: palette.essentialRadius
            }}
          />
          <span
            className="theme-preview-essential"
            style={{
              background: palette.essentialAvatarBg,
              borderColor: palette.essentialBorder,
              borderRadius: palette.essentialRadius
            }}
          />
        </span>
        <span
          className="theme-preview-url"
          style={{ background: palette.fill2, borderColor: palette.separator, borderRadius: palette.radiusSm }}
        />
        <span
          className="theme-preview-row active"
          style={{ background: palette.fill1, borderRadius: palette.radiusSm }}
        >
          <span className="theme-preview-row-dot" style={{ background: palette.accent }} />
          <span className="theme-preview-line strong" style={{ background: palette.label }} />
        </span>
        <span className="theme-preview-row">
          <span className="theme-preview-line" style={{ background: palette.label2 }} />
        </span>
        <span className="theme-preview-row">
          <span className="theme-preview-line short" style={{ background: palette.label2 }} />
        </span>
      </span>
      <span className="theme-preview-page" style={{ background: palette.page }}>
        <span
          className="theme-preview-card"
          style={{ background: palette.surface, borderColor: palette.separator, borderRadius: palette.radiusMd }}
        >
          <span className="theme-preview-sample" style={{ color: palette.label }}>
            Aa
          </span>
          <span className="theme-preview-accent" style={{ background: palette.accent, borderRadius: palette.radiusSm }} />
        </span>
      </span>
    </span>
  )
}
