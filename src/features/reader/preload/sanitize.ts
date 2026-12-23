const ALLOWED_TAGS = new Set(
  (
    'a abbr acronym address article aside audio b bdi bdo blockquote br caption cite code col colgroup data dd del ' +
    'details dfn div dl dt em figcaption figure footer h1 h2 h3 h4 h5 h6 header hr i iframe img ins kbd li main mark ' +
    'ol p picture pre q rp rt ruby s samp section small source span strong sub summary sup table tbody td tfoot th ' +
    'thead time tr track u ul var video wbr'
  ).split(' ')
)

const DROPPED_TAGS = new Set(
  'base button canvas dialog embed input link math meta noscript object script select style svg template textarea'.split(' ')
)

const GLOBAL_ATTRIBUTES = ['id', 'lang', 'dir', 'title']

const TAG_ATTRIBUTES: Record<string, string[]> = {
  a: ['href', 'name'],
  audio: ['src', 'controls'],
  data: ['value'],
  details: ['open'],
  iframe: ['src', 'width', 'height'],
  img: ['src', 'srcset', 'sizes', 'alt', 'width', 'height'],
  li: ['value'],
  ol: ['start', 'reversed', 'type'],
  source: ['src', 'srcset', 'sizes', 'type', 'media'],
  td: ['colspan', 'rowspan'],
  th: ['colspan', 'rowspan', 'scope'],
  time: ['datetime'],
  track: ['src', 'kind', 'srclang', 'label'],
  video: ['src', 'poster', 'controls', 'width', 'height']
}

function protocolOf(value: string): string {
  try {
    return new URL(value, document.baseURI).protocol
  } catch {
    return ''
  }
}

function isWebAddress(value: string): boolean {
  const protocol = protocolOf(value)
  return protocol === 'http:' || protocol === 'https:'
}

function isAllowedValue(tag: string, name: string, value: string): boolean {
  if (name === 'href') {
    return value.startsWith('#') || isWebAddress(value) || protocolOf(value) === 'mailto:'
  }
  if (name === 'src' || name === 'poster') {
    const isInlineImage = tag === 'img' && value.startsWith('data:image/')
    return isInlineImage || isWebAddress(value)
  }
  if (name === 'srcset') {
    return !/(javascript|vbscript):/i.test(value)
  }
  return true
}

function copyAttributes(from: Element, to: Element, tag: string): void {
  for (const name of [...GLOBAL_ATTRIBUTES, ...(TAG_ATTRIBUTES[tag] ?? [])]) {
    const value = from.getAttribute(name)
    if (value !== null && isAllowedValue(tag, name, value)) {
      to.setAttribute(name, value)
    }
  }
}

function sanitizeElement(element: Element, videoSources: RegExp): Node | null {
  const tag = element.localName
  if (DROPPED_TAGS.has(tag)) {
    return null
  }
  if (!ALLOWED_TAGS.has(tag)) {
    return sanitizeChildren(element, videoSources)
  }
  const source = element.getAttribute('src') ?? ''
  if (tag === 'iframe' && !(isWebAddress(source) && videoSources.test(source))) {
    return null
  }
  const clean = document.createElement(tag)
  if (tag === 'iframe') {
    clean.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-presentation allow-popups')
    clean.setAttribute('allowfullscreen', '')
  }
  copyAttributes(element, clean, tag)
  clean.append(sanitizeChildren(element, videoSources))
  return clean
}

export function sanitizeChildren(parent: Node, videoSources: RegExp): DocumentFragment {
  const fragment = document.createDocumentFragment()
  for (const child of parent.childNodes) {
    if (child.nodeType === Node.TEXT_NODE) {
      fragment.append(document.createTextNode(child.textContent ?? ''))
      continue
    }
    if (child.nodeType !== Node.ELEMENT_NODE) {
      continue
    }
    const clean = sanitizeElement(child as Element, videoSources)
    if (clean) {
      fragment.append(clean)
    }
  }
  return fragment
}
