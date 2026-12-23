const LEADING_COUNT = /^\s*\((\d{1,4})\+?\)\s*\S/
const GMAIL_INBOX = /^Inbox \((\d{1,5})\)\s+-\s/
const GMAIL_HOSTS = new Set(['mail.google.com'])

// Reads the unread count a page puts in its title: "(3) Chat" anywhere, "Inbox (3) - ..." on Gmail only.
export function parseTitleCount(title: string, host: string): number | null {
  const leading = LEADING_COUNT.exec(title)
  if (leading) {
    const count = Number(leading[1])
    if (count > 0) {
      return count
    }
    return null
  }
  if (GMAIL_HOSTS.has(host.toLowerCase())) {
    const inbox = GMAIL_INBOX.exec(title)
    if (inbox) {
      const count = Number(inbox[1])
      if (count > 0) {
        return count
      }
    }
  }
  return null
}
