import type http from 'node:http'

const SHADOW_FORM_PAGE = `<!doctype html><html><head><title>Shadow form</title></head><body>
  <login-form></login-form>
  <script>
    customElements.define('login-form', class extends HTMLElement {
      connectedCallback() {
        this.attachShadow({ mode: 'open' }).innerHTML =
          '<form action="/welcome" method="post">' +
          '<input id="username" name="username" autocomplete="username">' +
          '<input id="password" name="password" type="password" autocomplete="current-password">' +
          '<button id="submit" type="submit">Log in</button></form>'
      }
    })
  </script>
</body></html>`

const SHADOW_FIELDS_PAGE = `<!doctype html><html><head><title>Shadow fields</title></head><body>
  <text-input id="username-host" name="username" type="text"></text-input>
  <text-input id="password-host" name="password" type="password"></text-input>
  <button id="submit" type="button">Log in</button>
  <script>
    customElements.define('text-input', class extends HTMLElement {
      connectedCallback() {
        const input = document.createElement('input')
        input.name = this.getAttribute('name')
        input.type = this.getAttribute('type')
        this.attachShadow({ mode: 'open' }).append(input)
      }
    })
    document.getElementById('submit').addEventListener('click', () => { location.href = '/welcome' })
  </script>
</body></html>`

const PLAIN_BUTTON_PAGE = `<!doctype html><html><head><title>Plain button</title></head><body>
  <form>
    <input id="username" name="username" autocomplete="username">
    <input id="password" name="password" type="password" autocomplete="current-password">
    <button id="submit" type="button">Log in</button>
  </form>
  <script>
    document.getElementById('submit').addEventListener('click', () => { location.href = '/welcome' })
  </script>
</body></html>`

const STEPS_PAGE = `<!doctype html><html><head><title>Steps</title></head><body>
  <div id="root">
    <input id="username" name="text" autocomplete="username">
    <button id="next" type="button">Next</button>
  </div>
  <script>
    const root = document.getElementById('root')
    const finish = () => {
      setTimeout(() => {
        history.pushState({}, '', '/welcome')
        root.innerHTML = '<h1>Home</h1>'
      }, 300)
    }
    document.getElementById('next').addEventListener('click', () => {
      const username = document.getElementById('username').value
      root.innerHTML =
        '<input name="username" autocomplete="username" disabled>' +
        '<input id="password" name="password" type="password" autocomplete="current-password">' +
        '<div id="submit" role="button" tabindex="0">Log in</div>'
      root.querySelector('input').value = username
      document.getElementById('submit').addEventListener('click', finish)
      document.getElementById('password').addEventListener('keydown', (event) => {
        if (event.key === 'Enter') finish()
      })
    })
  </script>
</body></html>`

const SLOW_PAGE = `<!doctype html><html><head><title>Slow</title></head><body>
  <form id="form">
    <input id="username" name="username" autocomplete="username">
    <input id="password" name="password" type="password" autocomplete="current-password">
    <button id="submit" type="submit">Log in</button>
  </form>
  <script>
    document.getElementById('form').addEventListener('submit', (event) => {
      event.preventDefault()
      setTimeout(() => {
        history.pushState({}, '', '/welcome')
        document.body.innerHTML = '<h1>Home</h1>'
      }, 4000)
    })
  </script>
</body></html>`

const REVEAL_PAGE = `<!doctype html><html><head><title>Reveal</title></head><body>
  <form action="/welcome" method="post">
    <input id="username" name="username" autocomplete="username">
    <input id="password" name="password" type="password" autocomplete="current-password">
    <button id="eye" type="button">Show</button>
    <button id="submit" type="submit">Log in</button>
  </form>
  <script>
    document.getElementById('eye').addEventListener('click', () => {
      document.getElementById('password').type = 'text'
    })
  </script>
</body></html>`

const FORGOT_PAGE = `<!doctype html><html><head><title>Forgot</title></head><body>
  <form>
    <input id="username" name="username" autocomplete="username">
    <input id="password" name="password" type="password" autocomplete="current-password">
    <button id="forgot" type="button">Forgot password?</button>
  </form>
  <script>
    document.getElementById('forgot').addEventListener('click', () => { location.href = '/recover' })
  </script>
</body></html>`

const RECOVER_PAGE = `<!doctype html><html><head><title>Recover</title></head><body>
  <form action="/welcome" method="post">
    <input name="email" type="email">
    <button type="submit">Send link</button>
  </form>
</body></html>`

const FAILED_PAGE = `<!doctype html><html><head><title>Failed</title></head><body>
  <form id="form">
    <input id="username" name="username" autocomplete="username">
    <input id="password" name="password" type="password" autocomplete="current-password">
    <button id="submit" type="submit">Log in</button>
  </form>
  <a id="link" href="/page1">Help</a>
  <script>
    document.getElementById('form').addEventListener('submit', (event) => { event.preventDefault() })
  </script>
</body></html>`

const REJECTED_PAGE = `<!doctype html><html><head><title>Rejected</title></head><body>
  <form id="form">
    <input id="username" name="username" autocomplete="username">
    <input id="password" name="password" type="password" autocomplete="current-password">
    <button id="submit" type="submit">Log in</button>
  </form>
  <script>
    document.getElementById('form').addEventListener('submit', (event) => {
      event.preventDefault()
      setTimeout(() => { location.reload() }, 4000)
    })
  </script>
</body></html>`

const SEARCH_PAGE = `<!doctype html><html><head><title>Search</title></head><body>
  <input type="text" name="q" value="news">
  <input id="username" name="username">
  <input id="password" name="password" type="password">
  <button id="submit" type="button">Log in</button>
  <script>
    document.getElementById('submit').addEventListener('click', () => { location.href = '/welcome' })
  </script>
</body></html>`

const RELEASE_BUTTON = '<button id="submit" type="button"><p>Log in</p></button>'

const PASSWORD_FORM = `<form id="form">
    <input id="username" name="username" autocomplete="username">
    <input id="password" name="password" type="password" autocomplete="current-password">
    ${RELEASE_BUTTON}
  </form>`

function releasePage(finish: string): string {
  return `<!doctype html><html><head><title>Release</title></head><body>
  ${PASSWORD_FORM}
  <script>
    const form = document.getElementById('form')
    document.getElementById('submit').addEventListener('pointerup', (event) => {
      event.currentTarget.disabled = true
      for (const input of form.querySelectorAll('input')) input.disabled = true
      form.hidden = true
      ${finish}
    })
  </script>
</body></html>`
}

const ENTER_DISABLES_PAGE = `<!doctype html><html><head><title>Enter disables</title></head><body>
  ${PASSWORD_FORM}
  <script>
    document.getElementById('password').addEventListener('keydown', (event) => {
      if (event.key !== 'Enter') return
      event.preventDefault()
      event.target.disabled = true
      setTimeout(() => { location.href = '/welcome' }, 300)
    })
  </script>
</body></html>`

function postingPage(action: string): string {
  return `<!doctype html><html><head><title>Sign in</title></head><body>
  <form action="${action}" method="post">
    <input id="username" name="username" autocomplete="username">
    <input id="password" name="password" type="password" autocomplete="current-password">
    <button id="submit" type="submit">Log in</button>
  </form>
</body></html>`
}

function scriptPage(script: string): string {
  return `<!doctype html><html><head><title>Home</title></head><body><h1>Home</h1><script>${script}</script></body></html>`
}

function widevineAfter(milliseconds: number): string {
  return `setTimeout(() => { navigator.requestMediaKeySystemAccess('com.widevine.alpha', [{ initDataTypes: ['cenc'] }]).catch(() => {}) }, ${milliseconds})`
}

const MODAL_PAGE = `<!doctype html><html><head><title>Modal</title></head><body>
  <div id="modal">
    <input id="username" name="username" autocomplete="username">
    <input id="password" name="password" type="password" autocomplete="current-password">
    <div id="close">Close</div>
  </div>
  <script>
    document.getElementById('close').addEventListener('click', () => { document.getElementById('modal').remove() })
  </script>
</body></html>`

const DISABLED_ERROR_PAGE = `<!doctype html><html><head><title>Disabled then error</title></head><body>
  <form id="form">
    <input id="username" name="username" autocomplete="username">
    <input id="password" name="password" type="password" autocomplete="current-password">
    <button id="submit" type="submit">Log in</button>
  </form>
  <p id="error" hidden>Wrong password</p>
  <script>
    const form = document.getElementById('form')
    form.addEventListener('submit', (event) => {
      event.preventDefault()
      for (const input of form.querySelectorAll('input')) input.disabled = true
      setTimeout(() => {
        for (const input of form.querySelectorAll('input')) input.disabled = false
        document.getElementById('error').hidden = false
      }, 5000)
    })
  </script>
</body></html>`

const PAGES: Record<string, string> = {
  '/login-release': releasePage("setTimeout(() => { location.href = '/welcome' }, 300)"),
  '/login-release-spa': releasePage("fetch('/page1').then(() => { form.remove() })"),
  '/login-enter-disables': ENTER_DISABLES_PAGE,
  '/login-redirects': postingPage('/landing'),
  '/landing': scriptPage("setTimeout(() => { location.href = '/landing-2' }, 1500)"),
  '/landing-2': scriptPage("setTimeout(() => { location.replace('/landing-3') }, 500)"),
  '/landing-3': scriptPage("setTimeout(() => { history.pushState({}, '', '/landing-done') }, 500)"),
  '/login-drm': postingPage('/landing-drm'),
  '/landing-drm': scriptPage(widevineAfter(0)),
  '/login-drm-late': postingPage('/landing-drm-late'),
  '/landing-drm-late': scriptPage(widevineAfter(3000)),
  '/login-modal': MODAL_PAGE,
  '/login-disabled-error': DISABLED_ERROR_PAGE,
  '/login-error-path': postingPage('/login-error'),
  '/login-error': postingPage('/login-error'),
  '/login-reveal': REVEAL_PAGE,
  '/login-forgot': FORGOT_PAGE,
  '/recover': RECOVER_PAGE,
  '/login-failed': FAILED_PAGE,
  '/login-rejected': REJECTED_PAGE,
  '/login-search': SEARCH_PAGE,
  '/login-shadow-form': SHADOW_FORM_PAGE,
  '/login-shadow-fields': SHADOW_FIELDS_PAGE,
  '/login-plain-button': PLAIN_BUTTON_PAGE,
  '/login-steps': STEPS_PAGE,
  '/login-slow': SLOW_PAGE
}

export function serveLoginPage(pathname: string, res: http.ServerResponse): boolean {
  const page = PAGES[pathname]
  if (!page) {
    return false
  }
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
  res.end(page)
  return true
}
