import type { EvsRunOptions, VmpHookContext } from './vmp-sign.mjs'

export default function afterSign(context: VmpHookContext, options?: EvsRunOptions): Promise<void>
