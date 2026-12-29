import { z } from 'zod'
import type { FeatureContext } from '@/shared/main/feature'
import {
  addPassword,
  copyPassword,
  exportPasswords,
  importPasswords,
  listPasswords,
  promptDismiss,
  promptNever,
  promptSave,
  removePassword,
  revealPassword,
  setEnabled,
  updatePassword
} from './settings-ops'
import { moveSelection, uiClose, uiPick } from './menu'
import { closePanel, consumeAddSite, openPanelFromShortcut, panelAdd, panelFill, panelManage } from './panel'

const promptTargetSchema = z.object({ id: z.number().int().optional() }).optional()

export function registerPasswordsCommands(ctx: FeatureContext): void {
  ctx.commands.register({
    id: 'passwords.list',
    title: 'List passwords',
    category: 'Passwords',
    scope: 'any',
    schema: z.undefined(),
    run: () => listPasswords()
  })
  ctx.commands.register({
    id: 'passwords.add',
    title: 'Add password',
    category: 'Passwords',
    scope: 'any',
    schema: z.object({
      site: z.string(),
      username: z.string(),
      password: z.string()
    }),
    run: (args) => addPassword(args)
  })
  ctx.commands.register({
    id: 'passwords.update',
    title: 'Update password',
    category: 'Passwords',
    scope: 'any',
    schema: z.object({
      id: z.string(),
      site: z.string(),
      username: z.string(),
      password: z.string()
    }),
    run: (args) => updatePassword(args)
  })
  ctx.commands.register({
    id: 'passwords.remove',
    title: 'Delete password',
    category: 'Passwords',
    scope: 'any',
    schema: z.object({ id: z.string() }),
    run: (args) => removePassword(args.id)
  })
  ctx.commands.register({
    id: 'passwords.reveal',
    title: 'Show password',
    category: 'Passwords',
    scope: 'any',
    schema: z.object({ id: z.string() }),
    run: (args) => revealPassword(args.id)
  })
  ctx.commands.register({
    id: 'passwords.copy',
    title: 'Copy password',
    category: 'Passwords',
    scope: 'any',
    schema: z.object({ id: z.string() }),
    run: (args) => copyPassword(args.id)
  })
  ctx.commands.register({
    id: 'passwords.setEnabled',
    title: 'Toggle password saving',
    category: 'Passwords',
    scope: 'any',
    schema: z.object({ enabled: z.boolean() }),
    run: async (args) => {
      await setEnabled(args.enabled)
      return true
    }
  })
  ctx.commands.register({
    id: 'passwords.exportCsv',
    title: 'Export CSV',
    category: 'Passwords',
    scope: 'any',
    schema: z.undefined(),
    run: () => exportPasswords()
  })
  ctx.commands.register({
    id: 'passwords.importCsv',
    title: 'Import CSV',
    category: 'Passwords',
    scope: 'any',
    schema: z.undefined(),
    run: () => importPasswords()
  })
  ctx.commands.register({
    id: 'passwords.search',
    title: 'Search passwords…',
    category: 'Passwords',
    defaultKeys: 'Shift+Cmd+P',
    scope: 'any',
    schema: z.undefined(),
    run: () => openPanelFromShortcut()
  })
  ctx.commands.register({
    id: 'passwords.panelFill',
    title: 'Fill password',
    category: 'Passwords',
    scope: 'any',
    schema: z.object({ id: z.string() }),
    run: (args) => panelFill(args.id)
  })
  ctx.commands.register({
    id: 'passwords.panelAdd',
    title: 'Add password from the panel',
    category: 'Passwords',
    scope: 'any',
    schema: z.undefined(),
    run: () => panelAdd()
  })
  ctx.commands.register({
    id: 'passwords.panelManage',
    title: 'Manage passwords from the panel',
    category: 'Passwords',
    scope: 'any',
    schema: z.undefined(),
    run: () => panelManage()
  })
  ctx.commands.register({
    id: 'passwords.panelClose',
    title: 'Close password panel',
    category: 'Passwords',
    scope: 'any',
    schema: z.undefined(),
    run: () => {
      closePanel(true)
      return true
    }
  })
  ctx.commands.register({
    id: 'passwords.consumeAddSite',
    title: 'Clear the pending password site',
    category: 'Passwords',
    scope: 'any',
    schema: z.undefined(),
    run: () => consumeAddSite()
  })
  ctx.commands.register({
    id: 'passwords.uiPick',
    title: 'Pick password',
    category: 'Passwords',
    scope: 'any',
    schema: z
      .object({
        index: z.number().int().optional(),
        keyboard: z.boolean().optional()
      })
      .optional(),
    run: (args) => {
      if (!args) {
        return uiPick(undefined, false)
      }
      return uiPick(args.index, args.keyboard === true)
    }
  })
  ctx.commands.register({
    id: 'passwords.uiMove',
    title: 'Move password selection',
    category: 'Passwords',
    scope: 'any',
    schema: z.object({ delta: z.number().int() }),
    run: (args) => moveSelection(args.delta)
  })
  ctx.commands.register({
    id: 'passwords.uiClose',
    title: 'Close password menu',
    category: 'Passwords',
    scope: 'any',
    schema: z.undefined(),
    run: () => uiClose()
  })
  ctx.commands.register({
    id: 'passwords.promptSave',
    title: 'Save',
    category: 'Passwords',
    scope: 'any',
    schema: z.object({ username: z.string(), id: z.number().int().optional() }),
    run: (args) => promptSave(args.username, args.id)
  })
  ctx.commands.register({
    id: 'passwords.promptDismiss',
    title: 'Not now',
    category: 'Passwords',
    scope: 'any',
    schema: promptTargetSchema,
    run: (args) => promptDismiss(args?.id)
  })
  ctx.commands.register({
    id: 'passwords.promptNever',
    title: 'Never for this site',
    category: 'Passwords',
    scope: 'any',
    schema: promptTargetSchema,
    run: (args) => promptNever(args?.id)
  })
}
