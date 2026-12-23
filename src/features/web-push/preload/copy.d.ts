// The worker preload bundles its own copy of these modules through the `?copy` suffix.
declare module '*/push-shim?copy' {
  const shim: typeof import('./push-shim')
  export = shim
}
declare module '*/channels?copy' {
  const channels: typeof import('../shared/channels')
  export = channels
}
