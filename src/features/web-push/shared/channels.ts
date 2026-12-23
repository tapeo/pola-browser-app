// IPC channel names; kept apart from the schemas so a preload bundle does not pull in zod.
export const PUSH_SUBSCRIBE_CHANNEL = 'pola:push:subscribe'
export const PUSH_GET_CHANNEL = 'pola:push:get'
export const PUSH_UNSUBSCRIBE_CHANNEL = 'pola:push:unsubscribe'
export const PUSH_PERMISSION_CHANNEL = 'pola:push:permission'
// Main process to service worker: a push, a notification click or a subscription change to deliver.
export const WORKER_EVENT_CHANNEL = 'pola:push:worker-event'
// Service worker to main process.
export const WORKER_DONE_CHANNEL = 'pola:push:worker-done'
export const WORKER_SHOW_CHANNEL = 'pola:push:show'
export const WORKER_NOTIFICATIONS_CHANNEL = 'pola:push:notifications'
export const WORKER_CLOSE_CHANNEL = 'pola:push:close'
export const WORKER_OPEN_WINDOW_CHANNEL = 'pola:push:open-window'
export const WORKER_FOCUS_CHANNEL = 'pola:push:focus'
export const WORKER_BADGE_CHANNEL = 'pola:push:badge'
