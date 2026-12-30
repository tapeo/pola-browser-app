import { Fragment, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { isPrivateProfileId } from '@/shared/common/profiles'
import type { ViewState } from '@/shared/common/types'
import { DEFAULT_SIDEBAR_ORDER } from '@/shared/common/themeLayout'
import type { HideablePartName, SidebarBlockName } from '@/shared/common/themeLayout'
import { invoke, usePolaView, useUiEvents } from '@/shared/renderer/pola'
import { t } from '@/shared/renderer/i18n'
import { currentRendererPlatform, shortcutForCommand, withShortcutTitle } from '@/shared/renderer/platform'
import { IconButton } from '@/shared/renderer/ui/components'
import { useThemeStyles } from '@/shared/renderer/useThemeStyles'
import { NavButtons, UrlBar } from '@/features/navigation/renderer'
import { clearDraggingTabLocal, EssentialsGrid, SpaceTree, SpacesFooter } from '@/features/spaces/renderer'
import { DownloadBar, DownloadsButton } from '@/features/downloads/renderer'
import { MediaBar } from '@/features/media/renderer'
import { FindBar } from '@/features/find/renderer'
import { PanelHeader } from '@/features/side-panel/renderer'
import { ExtensionsMenu } from '@/features/extensions/renderer'
import { WebAuthnAccountChooser } from '@/features/webauthn/renderer'
import { EmptyMemoryHint } from '@/features/memory/renderer'
import { LicenseNotice } from '@/features/license/renderer'
import { UpdateNotice } from '@/features/updater/renderer'
import { PageCover } from './PageCover'
import { useLaunchGlow } from './useLaunchGlow'
import { TopBar } from './TopBar'
import { useLoadingBar } from './useLoadingBar'
import { useLayoutMotion } from './useLayoutMotion'

function startSidebarResize(event: React.MouseEvent<HTMLDivElement>, width: number, side: 'left' | 'right'): void {
  event.preventDefault()
  const startX = event.clientX
  const startWidth = width
  let frame = 0
  let pending = startWidth
  const onMove = (moveEvent: MouseEvent) => {
    const delta = moveEvent.clientX - startX
    if (side === 'right') {
      pending = startWidth - delta
    } else {
      pending = startWidth + delta
    }
    if (frame) {
      return
    }
    frame = requestAnimationFrame(() => {
      frame = 0
      void invoke('shell.setSidebarWidth', { width: pending })
    })
  }
  const onUp = () => {
    window.removeEventListener('mousemove', onMove)
    window.removeEventListener('mouseup', onUp)
    if (frame) {
      cancelAnimationFrame(frame)
    }
    void invoke('shell.setSidebarWidth', { width: pending })
  }
  window.addEventListener('mousemove', onMove)
  window.addEventListener('mouseup', onUp)
}

function SidebarScroll({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement | null>(null)
  const [visible, setVisible] = useState(false)
  const [overflowTop, setOverflowTop] = useState(false)
  const [overflowBottom, setOverflowBottom] = useState(false)
  const pointerRef = useRef(false)
  const timerRef = useRef<number | null>(null)

  useEffect(() => {
    const element = ref.current
    if (!element) {
      return
    }
    const update = () => {
      const max = element.scrollHeight - element.clientHeight
      setOverflowTop(element.scrollTop > 1)
      setOverflowBottom(element.scrollTop < max - 1)
    }
    const observer = new ResizeObserver(update)
    observer.observe(element)
    let content = element.firstElementChild
    if (content) {
      observer.observe(content)
    }
    const mutations = new MutationObserver(() => {
      const next = element.firstElementChild
      if (next === content) {
        return
      }
      if (content) {
        observer.unobserve(content)
      }
      content = next
      if (content) {
        observer.observe(content)
      }
      update()
    })
    mutations.observe(element, { childList: true })
    const onScroll = () => {
      update()
      setVisible(true)
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
      }
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null
        if (!pointerRef.current) {
          setVisible(false)
        }
      }, 700)
    }
    element.addEventListener('scroll', onScroll, { passive: true })
    update()
    return () => {
      element.removeEventListener('scroll', onScroll)
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
        timerRef.current = null
      }
      observer.disconnect()
      mutations.disconnect()
    }
  }, [])

  return (
    <div
      ref={ref}
      className={visible ? 'sidebar-scroll sidebar-scroll-visible' : 'sidebar-scroll'}
      data-overflow-top={overflowTop ? '' : undefined}
      data-overflow-bottom={overflowBottom ? '' : undefined}
      onPointerEnter={() => {
        pointerRef.current = true
        setVisible(true)
      }}
      onPointerLeave={() => {
        pointerRef.current = false
        if (timerRef.current === null) {
          setVisible(false)
        }
      }}
    >
      {children}
    </div>
  )
}

function renderSidebarBlock(
  block: SidebarBlockName,
  view: ViewState,
  sidebarButtonIcon: 'panelLeftClose' | 'panelRightClose' | 'panelLeftOpen' | 'panelRightOpen',
  sidebarButtonLabel: string,
  sidebarButtonTitle: string
): ReactNode {
  if (block === 'nav-row') {
    return (
      <div className="nav-row" data-part="nav-row">
        <NavButtons view={view} />
        <div className="nav-spacer" />
        <IconButton
          icon={sidebarButtonIcon}
          label={sidebarButtonLabel}
          title={sidebarButtonTitle}
          onClick={() => void invoke('shell.toggleSidebar')}
        />
        <ExtensionsMenu view={view} />
        <IconButton
          icon="panelRight"
          label={t('Side panel')}
          title={withShortcutTitle(t('Side panel'), shortcutForCommand(view, 'sidePanel.toggle'))}
          active={view.panel.open}
          className="nav-panel-toggle"
          onClick={() => void invoke('sidePanel.toggle')}
        />
      </div>
    )
  }
  if (block === 'url-bar') {
    return <UrlBar view={view} />
  }
  if (block === 'essentials') {
    return <EssentialsGrid view={view} />
  }
  if (block === 'tab-list') {
    return (
      <SidebarScroll>
        <SpaceTree view={view} />
      </SidebarScroll>
    )
  }
  if (block === 'media-bar') {
    return <MediaBar view={view} />
  }
  if (block === 'download-bar') {
    return <DownloadBar view={view} />
  }
  if (block === 'sidebar-footer') {
    return (
      <div className="sidebar-footer" data-part="sidebar-footer">
        <DownloadsButton view={view} />
        <SpacesFooter view={view} />
        <IconButton
          icon="settings"
          label={t('Settings')}
          title={withShortcutTitle(t('Settings'), shortcutForCommand(view, 'shell.openSettings'))}
          onClick={() => void invoke('shell.openSettings')}
        />
      </div>
    )
  }
  return null
}

function SidebarContent({ view }: { view: ViewState }) {
  useThemeStyles(view)
  useLoadingBar(view)
  const linuxPeekPresence = currentRendererPlatform() === 'linux' && view.sidebarPeek
  useEffect(() => {
    if (!linuxPeekPresence) {
      return
    }
    let lastInside: boolean | null = null
    const sendPresence = (inside: boolean): void => {
      if (lastInside === inside) {
        return
      }
      lastInside = inside
      void invoke('shell.setSidebarPeekPresence', { inside })
    }
    const onPointerInside = (): void => sendPresence(true)
    const onPointerLeave = (): void => sendPresence(false)
    const root = document.documentElement
    root.addEventListener('pointerenter', onPointerInside)
    root.addEventListener('pointermove', onPointerInside)
    root.addEventListener('pointerleave', onPointerLeave)
    sendPresence(true)
    return () => {
      root.removeEventListener('pointerenter', onPointerInside)
      root.removeEventListener('pointermove', onPointerInside)
      root.removeEventListener('pointerleave', onPointerLeave)
    }
  }, [linuxPeekPresence])
  const activeTab = view.activeTabId ? view.tabs[view.activeTabId] : null
  const privateBrowsing = Boolean(activeTab && isPrivateProfileId(activeTab.record.profileId))
  const motion = useLayoutMotion(view)
  const topTabs = view.settings.tabLayout === 'top'
  const glowEligible = !topTabs || view.activeTabId === null
  const launchGlow = useLaunchGlow(glowEligible)
  useUiEvents((event) => {
    if (event.type === 'tab-drag' && event.active === false) {
      clearDraggingTabLocal()
    }
  })
  const sidebarWidth = view.settings.sidebarWidth
  const sidebarShown = view.sidebarShown
  let sidebarSide: 'left' | 'right' = 'left'
  if (view.themes) {
    sidebarSide = view.themes.layout.sidebarPosition
  }
  const toggleSidebarShortcut = shortcutForCommand(view, 'shell.toggleSidebar')
  let sidebarButtonIcon: 'panelLeftClose' | 'panelRightClose' | 'panelLeftOpen' | 'panelRightOpen' = 'panelLeftClose'
  let sidebarButtonLabel = t('Hide sidebar')
  let sidebarButtonTitle = withShortcutTitle(t('Hide sidebar'), toggleSidebarShortcut)
  if (view.sidebarPeek) {
    sidebarButtonLabel = t('Keep sidebar open')
    sidebarButtonTitle = withShortcutTitle(t('Keep sidebar open'), toggleSidebarShortcut)
    if (sidebarSide === 'right') {
      sidebarButtonIcon = 'panelRightOpen'
    } else {
      sidebarButtonIcon = 'panelLeftOpen'
    }
  } else if (sidebarSide === 'right') {
    sidebarButtonIcon = 'panelRightClose'
  }

  if (view.htmlFullScreen) {
    return <div className="app-root fullscreen" />
  }
  const hasTopTitleBar = !topTabs && (view.windowChromeTop ?? 0) > 0
  const licenseCardActive = view.license?.status === 'trial_expired' || view.license?.status === 'revoked'

  let rootClassName = 'app-root'
  if (!motion.sidebarMounted && !topTabs) {
    rootClassName = 'app-root sidebar-hidden'
  }
  let tabLayout: 'top' | 'sidebar' = 'sidebar'
  if (topTabs) {
    tabLayout = 'top'
  }
  if (privateBrowsing) {
    rootClassName += ' private-browsing'
  }
  let windowTitle = t('Pola')
  if (privateBrowsing) {
    windowTitle = t('Pola · Private browsing')
  }
  let privateAttr: string | undefined
  if (privateBrowsing) {
    privateAttr = 'true'
  }
  const framed = view.settings.framedContent === true
  let placeholderClassName = 'content-placeholder'
  if (framed) {
    placeholderClassName = 'content-card'
  } else if (motion.panelMounted) {
    placeholderClassName = 'content-placeholder has-panel'
  }
  let sidebarAnimatingAttr: string | undefined
  if (motion.sidebarAnimating) {
    sidebarAnimatingAttr = ''
  }
  let sidebarClosingAttr: string | undefined
  if (motion.sidebarClosing) {
    sidebarClosingAttr = ''
  }
  let panelAnimatingAttr: string | undefined
  if (motion.panelAnimating) {
    panelAnimatingAttr = ''
  }
  let panelClosingAttr: string | undefined
  if (motion.panelClosing) {
    panelClosingAttr = ''
  }
  let sidebarAside: ReactNode = null
  let sidebarResizer: ReactNode = null
  if (motion.sidebarMounted && !topTabs) {
    let sidebarOrder: readonly SidebarBlockName[] = DEFAULT_SIDEBAR_ORDER
    let hiddenParts: readonly HideablePartName[] = []
    if (view.themes) {
      sidebarOrder = view.themes.layout.sidebarOrder
      hiddenParts = view.themes.layout.hiddenParts
    }
    const blocks: ReactNode[] = []
    for (const block of sidebarOrder) {
      if (block === 'sidebar-footer') {
        blocks.push(<UpdateNotice key="update-notice" suppressed={licenseCardActive} />)
        blocks.push(<LicenseNotice key="license-notice" />)
      }
      const hidden = hiddenParts.includes(block as HideablePartName)
      if (hidden && block !== 'tab-list') {
        continue
      }
      blocks.push(
        <Fragment key={block}>
          {renderSidebarBlock(block, view, sidebarButtonIcon, sidebarButtonLabel, sidebarButtonTitle)}
        </Fragment>
      )
    }
    sidebarAside = (
      <aside className="sidebar" data-region="sidebar">
        {launchGlow.playing ? <div className="launch-glow" aria-hidden="true" onAnimationEnd={launchGlow.finish} /> : null}
        <div className="sidebar-inner">
          {!hasTopTitleBar ? <div className="titlebar-drag" /> : null}
          {blocks}
        </div>
      </aside>
    )
  }
  if (sidebarShown && !motion.sidebarAnimating && !topTabs) {
    sidebarResizer = (
      <div
        className="sidebar-resizer"
        onMouseDown={(event) => startSidebarResize(event, sidebarWidth, sidebarSide)}
      />
    )
  }
  let placeholderNode: ReactNode = null
  if (view.activeTabId === null && !view.htmlFullScreen) {
    placeholderNode = <EmptyMemoryHint view={view} />
  } else if (view.activeTabId !== null) {
    placeholderNode = <PageCover view={view} />
  }
  let pageGlow: ReactNode = null
  if (topTabs && launchGlow.playing) {
    pageGlow = <div className="launch-glow page-launch-glow" aria-hidden="true" onAnimationEnd={launchGlow.finish} />
  }
  const contentPlaceholder = (
    <div className={placeholderClassName} data-region="content">
      {pageGlow}
      {placeholderNode}
    </div>
  )
  let topTitleBar: ReactNode = null
  if (hasTopTitleBar) {
    const revealIcon = sidebarSide === 'right' ? 'panelRightOpen' : 'panelLeftOpen'
    topTitleBar = (
      <header className="window-titlebar" data-region="titlebar">
        {!sidebarShown ? (
          <IconButton
            small
            icon={revealIcon}
            label={t('Show sidebar')}
            title={t('Show sidebar')}
            onClick={() => void invoke('shell.toggleSidebar')}
          />
        ) : null}
        <span className="window-titlebar-title">{windowTitle}</span>
      </header>
    )
  }
  const dragStrip = framed && (view.windowChromeTop ?? 0) === 0 ? <div className="window-drag-strip" /> : null
  return (
    <div
      className={rootClassName}
      data-tab-layout={tabLayout}
      data-sidebar-animating={sidebarAnimatingAttr}
      data-sidebar-closing={sidebarClosingAttr}
      data-panel-animating={panelAnimatingAttr}
      data-panel-closing={panelClosingAttr}
      data-private={privateAttr}
    >
      <div className="window-frame" data-region="frame" />
      {dragStrip}
      {topTitleBar}
      {topTabs ? <TopBar view={view} /> : null}
      {sidebarAside}
      {sidebarResizer}
      {contentPlaceholder}
      <FindBar view={view} />
      <WebAuthnAccountChooser view={view} />
      <PanelHeader view={view} mounted={motion.panelMounted} />
    </div>
  )
}

export function Sidebar() {
  const view = usePolaView()
  if (!view) {
    return <div className="app-root" />
  }
  return <SidebarContent view={view} />
}
