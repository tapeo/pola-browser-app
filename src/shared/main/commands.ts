import { z } from 'zod'
import type { CommandResult } from '@/shared/common/types'

export interface CommandContext {
  source: string
  windowId?: number
}

export interface CommandDef<A = unknown> {
  id: string
  title: string
  category: string
  defaultKeys?: string | string[] | null
  scope?: 'browser' | 'any'
  schema: z.ZodType<A>
  parseArgs?: (raw: unknown) => A | null
  run: (args: A, ctx: CommandContext) => unknown | Promise<unknown>
}

export class CommandRegistry {
  private defs = new Map<string, CommandDef<unknown>>()
  private windowRunner: ((windowId: number, fn: () => unknown) => unknown) | null = null

  setWindowRunner(runner: (windowId: number, fn: () => unknown) => unknown): void {
    this.windowRunner = runner
  }

  register<A>(def: CommandDef<A>): void {
    if (this.defs.has(def.id)) {
      throw new Error(`Command already registered: ${def.id}`)
    }
    this.defs.set(def.id, def as unknown as CommandDef<unknown>)
  }

  has(id: string): boolean {
    return this.defs.has(id)
  }

  get(id: string): CommandDef<unknown> | undefined {
    return this.defs.get(id)
  }

  all(): CommandDef<unknown>[] {
    return [...this.defs.values()]
  }

  async execute(id: string, rawArgs: unknown, ctx: CommandContext): Promise<CommandResult> {
    const def = this.defs.get(id)
    if (!def) {
      return { ok: false, error: `Unknown command: ${id}` }
    }
    let data: unknown
    if (def.parseArgs) {
      const fast = def.parseArgs(rawArgs)
      if (fast === null) {
        return { ok: false, error: `Invalid arguments for ${id}` }
      }
      data = fast
    } else {
      const parsed = def.schema.safeParse(rawArgs)
      if (!parsed.success) {
        return { ok: false, error: `Invalid arguments for ${id}: ${parsed.error.message}` }
      }
      data = parsed.data
    }
    try {
      const invoke = () => def.run(data as never, ctx)
      const result = await (ctx.windowId !== undefined && this.windowRunner
        ? (this.windowRunner(ctx.windowId, invoke) as Promise<unknown> | unknown)
        : invoke())
      return { ok: true, result }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      return { ok: false, error: message }
    }
  }
}
