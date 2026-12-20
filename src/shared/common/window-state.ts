import { z } from 'zod'

export const windowBoundsSchema = z.object({
  x: z.number(),
  y: z.number(),
  width: z.number().positive(),
  height: z.number().positive()
})

export const windowStateSchema = z.object({
  bounds: windowBoundsSchema.nullable(),
  maximized: z.boolean(),
  fullScreen: z.boolean()
})

export type WindowBounds = z.infer<typeof windowBoundsSchema>
export type WindowState = z.infer<typeof windowStateSchema>

export function createDefaultWindowState(): WindowState {
  return {
    bounds: null,
    maximized: false,
    fullScreen: false
  }
}
