import type { ViewState } from '@/shared/common/types'
import { applyThemeView, createThemeApplyState } from '@/shared/renderer/theme'
import { ensureLoadingBarDocument } from './loadingBarDocument'

const applied = createThemeApplyState()

export function applyLoadingBarView(view: ViewState): void {
  ensureLoadingBarDocument(document)
  applyThemeView(view, applied, document)
}
