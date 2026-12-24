import type { AfterPackContext } from './after-pack.mjs'
import type { VmpOptions } from './vmp.mjs'

export default function afterSign(context: AfterPackContext, options?: VmpOptions): Promise<void>
