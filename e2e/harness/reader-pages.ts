import type { ServerResponse } from 'node:http'

const SENTENCE =
  'The lighthouse keeper wrote a long entry about the weather, the tides and the ships that passed during the night, and then read it aloud to nobody in particular. '

function paragraphs(count: number): string {
  return Array.from({ length: count }, (_, index) => `<p>Paragraph ${index + 1}. ${SENTENCE.repeat(3)}</p>`).join('\n')
}

function articlePage(extra: string): string {
  return `<!doctype html><html lang="en"><head><title>The keeper's log</title>
    <meta name="author" content="Ada Keeper">
    <meta property="og:site_name" content="Harbour Weekly">
    <meta property="article:published_time" content="2025-03-04T10:00:00Z">
  </head><body>
    <nav id="menu"><a href="/page1">zebrafootnav</a></nav>
    <article>
      <h1>The keeper's log</h1>
      <p id="lead">quetzalword opens the story. ${SENTENCE.repeat(3)} <a id="note-link" href="#note">See the note</a> or <a id="unsafe" href="javascript:void 0">run this</a>.</p>
      <p><img id="picture" src="/missing.png" alt="A lighthouse" onerror="window.imageFailed = true"></p>
      ${paragraphs(12)}
      <p id="note">The note sits at the end. ${SENTENCE}</p>
    </article>
    ${extra}
  </body></html>`
}

const SPA_CONTROLS = `<script>
  window.goElsewhere = function () { history.pushState({}, '', '/reader/elsewhere') }
  window.rewriteSameAddress = function () { history.replaceState({ saved: true }, '', location.href) }
</script>`

export function serveReaderPage(pathname: string, res: ServerResponse): boolean {
  const headers: Record<string, string> = { 'content-type': 'text/html; charset=utf-8' }
  if (pathname === '/' || pathname === '/reader/article') {
    res.writeHead(200, headers)
    res.end(articlePage(''))
    return true
  }
  if (pathname === '/reader/spa') {
    res.writeHead(200, headers)
    res.end(articlePage(SPA_CONTROLS))
    return true
  }
  if (pathname === '/reader/strict') {
    res.writeHead(200, {
      ...headers,
      'content-security-policy': "default-src 'none'; require-trusted-types-for 'script'; trusted-types 'none'"
    })
    res.end(articlePage(''))
    return true
  }
  if (pathname === '/reader/modal') {
    res.writeHead(200, headers)
    res.end(articlePage(`<dialog id="wall">Accept cookies</dialog><script>document.getElementById('wall').showModal()</script>`))
    return true
  }
  if (pathname === '/reader/empty') {
    res.writeHead(200, headers)
    res.end('<!doctype html><html><head><title>Empty</title></head><body></body></html>')
    return true
  }
  return false
}
