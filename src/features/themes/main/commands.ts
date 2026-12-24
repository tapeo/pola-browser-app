import { z } from 'zod'

import type { ThemeCssRecipe, ThemeImportConflictMode, ThemeImportResult, ThemeMode, ThemeSlot } from '@/shared/common/types'
import type { FeatureContext } from '@/shared/main/feature'

export interface ThemeCommandHandlers {
  selectTheme: (id: string, targetSlot?: ThemeSlot) => string
  setThemeMode: (next: ThemeMode) => ThemeMode
  createTheme: () => string
  duplicateTheme: (id: string) => string
  removeTheme: (id: string) => Promise<boolean>
  openThemeFile: (id: string) => boolean
  openThemesFolder: () => boolean
  themeGuide: () => string
  copyThemeGuide: () => boolean
  themeRecipes: () => ThemeCssRecipe[]
  copyThemeRecipe: (index: number, format: 'css' | 'json') => boolean
  setCustomCss: (enabled: boolean) => boolean
  toggleCustomCss: () => boolean
  importTheme: (text: string, onConflict: ThemeImportConflictMode) => ThemeImportResult
  openGallery: () => boolean
  openLink: (id: string) => boolean
  applyLink: (onConflict: ThemeImportConflictMode | undefined) => ThemeImportResult
  cancelLink: () => boolean
}

export function registerThemeCommands(ctx: FeatureContext, handlers: ThemeCommandHandlers): void {
  ctx.commands.register({
    id: 'themes.select',
    title: 'Select theme',
    category: 'Themes',
    scope: 'any',
    schema: z.object({ id: z.string(), slot: z.enum(['light', 'dark']).optional() }),
    run: (args) => handlers.selectTheme(args.id, args.slot)
  })
  ctx.commands.register({
    id: 'themes.setMode',
    title: 'Set appearance mode',
    category: 'Themes',
    scope: 'any',
    schema: z.object({ mode: z.enum(['system', 'light', 'dark']) }),
    run: (args) => handlers.setThemeMode(args.mode)
  })
  ctx.commands.register({
    id: 'themes.create',
    title: 'Create theme',
    category: 'Themes',
    scope: 'any',
    schema: z.undefined(),
    run: () => handlers.createTheme()
  })
  ctx.commands.register({
    id: 'themes.duplicate',
    title: 'Duplicate theme',
    category: 'Themes',
    scope: 'any',
    schema: z.object({ id: z.string() }),
    run: (args) => handlers.duplicateTheme(args.id)
  })
  ctx.commands.register({
    id: 'themes.remove',
    title: 'Remove theme',
    category: 'Themes',
    scope: 'any',
    schema: z.object({ id: z.string() }),
    run: (args) => handlers.removeTheme(args.id)
  })
  ctx.commands.register({
    id: 'themes.openFile',
    title: 'Open theme file',
    category: 'Themes',
    scope: 'any',
    schema: z.object({ id: z.string() }),
    run: (args) => handlers.openThemeFile(args.id)
  })
  ctx.commands.register({
    id: 'themes.openGallery',
    title: 'Open theme gallery',
    category: 'Themes',
    scope: 'any',
    schema: z.undefined(),
    run: () => handlers.openGallery()
  })
  ctx.commands.register({
    id: 'themes.openFolder',
    title: 'Open themes folder',
    category: 'Themes',
    scope: 'any',
    schema: z.undefined(),
    run: () => handlers.openThemesFolder()
  })
  ctx.commands.register({
    id: 'themes.guide',
    title: 'Show theme guide',
    category: 'Themes',
    scope: 'any',
    schema: z.undefined(),
    run: () => handlers.themeGuide()
  })
  ctx.commands.register({
    id: 'themes.copyGuide',
    title: 'Copy theme guide',
    category: 'Themes',
    scope: 'any',
    schema: z.undefined(),
    run: () => handlers.copyThemeGuide()
  })
  ctx.commands.register({
    id: 'themes.recipes',
    title: 'Show CSS recipes',
    category: 'Themes',
    scope: 'any',
    schema: z.undefined(),
    run: () => handlers.themeRecipes()
  })
  ctx.commands.register({
    id: 'themes.copyRecipe',
    title: 'Copy CSS recipe',
    category: 'Themes',
    scope: 'any',
    schema: z.object({ index: z.number().int().min(0), format: z.enum(['css', 'json']) }),
    run: (args) => handlers.copyThemeRecipe(args.index, args.format)
  })
  ctx.commands.register({
    id: 'themes.setCustomCss',
    title: 'Set custom theme CSS',
    category: 'Themes',
    scope: 'any',
    schema: z.object({ enabled: z.boolean() }),
    run: (args) => handlers.setCustomCss(args.enabled)
  })
  ctx.commands.register({
    id: 'themes.toggleCustomCss',
    title: 'Toggle custom theme CSS',
    category: 'Themes',
    scope: 'any',
    schema: z.undefined(),
    run: () => handlers.toggleCustomCss()
  })
  ctx.commands.register({
    id: 'themes.import',
    title: 'Import theme from JSON',
    category: 'Themes',
    scope: 'any',
    schema: z.object({ text: z.string(), onConflict: z.enum(['ask', 'replace', 'keepBoth']).optional() }),
    run: (args) => {
      let mode: ThemeImportConflictMode = 'ask'
      if (args.onConflict) {
        mode = args.onConflict
      }
      return handlers.importTheme(args.text, mode)
    }
  })
  ctx.commands.register({
    id: 'themes.openLink',
    title: 'Open theme link',
    category: 'Themes',
    scope: 'any',
    schema: z.object({ id: z.string() }),
    run: (args) => handlers.openLink(args.id)
  })
  ctx.commands.register({
    id: 'themes.applyLink',
    title: 'Add the theme from a link',
    category: 'Themes',
    scope: 'any',
    schema: z.object({ onConflict: z.enum(['ask', 'replace', 'keepBoth']).optional() }).optional(),
    run: (args) => handlers.applyLink(args?.onConflict)
  })
  ctx.commands.register({
    id: 'themes.cancelLink',
    title: 'Dismiss the theme from a link',
    category: 'Themes',
    scope: 'any',
    schema: z.undefined(),
    run: () => handlers.cancelLink()
  })
}
