import Readability from '@mozilla/readability/Readability.js'
import { VIDEO_SOURCES } from '../shared/video'
import { sanitizeChildren } from './sanitize'

const MAX_ELEMENTS = 30000

export interface Article {
  title: string
  byline: string
  siteName: string
  publishedTime: string
  lang: string
  dir: string
  length: number
  content: DocumentFragment
}

export function extractArticle(): Article | null {
  if (!document.body || document.getElementsByTagName('*').length > MAX_ELEMENTS) {
    return null
  }
  const parsed = new Readability<Node>(document.cloneNode(true) as Document, {
    serializer: (node) => node,
    allowedVideoRegex: VIDEO_SOURCES
  }).parse()
  if (!parsed?.content || !parsed.textContent?.trim()) {
    return null
  }
  return {
    title: parsed.title?.trim() || document.title,
    byline: parsed.byline?.trim() ?? '',
    siteName: parsed.siteName?.trim() || location.hostname,
    publishedTime: parsed.publishedTime ?? '',
    lang: parsed.lang ?? '',
    dir: parsed.dir ?? '',
    length: parsed.textContent.trim().length,
    content: sanitizeChildren(parsed.content, VIDEO_SOURCES)
  }
}
