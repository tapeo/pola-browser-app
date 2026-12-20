import { contextBridge } from 'electron'

// Electron exposes the core chrome.* APIs both as `chrome` and as `browser`, but
// the `browser` alias is not updated by electron-chrome-extensions when it adds
// the APIs Chromium otherwise provides (commands, action, webRequest, ...).
// Alias `browser` to `chrome` again once the APIs have been injected.

function aliasInCurrentWorld(): void {
  queueMicrotask(() => {
    const scope = globalThis as unknown as { chrome?: unknown; browser?: unknown }
    if (scope.chrome && scope.browser !== scope.chrome) {
      scope.browser = scope.chrome
    }
  })
}

if (process.contextIsolated && typeof contextBridge.executeInMainWorld === 'function') {
  contextBridge.executeInMainWorld({
    func: () => {
      queueMicrotask(() => {
        const scope = globalThis as unknown as { chrome?: unknown; browser?: unknown }
        if (scope.chrome && scope.browser !== scope.chrome) {
          scope.browser = scope.chrome
        }
      })
    }
  })
} else {
  aliasInCurrentWorld()
}
