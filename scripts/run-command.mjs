export function resolveCommand(command, args, platform = process.platform) {
  if (command === 'pnpm' && platform === 'win32') {
    return { command: 'cmd.exe', args: ['/d', '/c', command, ...args] }
  }
  return { command, args }
}
