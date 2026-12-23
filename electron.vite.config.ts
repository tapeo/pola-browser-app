import { resolve } from 'node:path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'

const sharedAlias = { '@': resolve(__dirname, 'src') }

const googleClientId = (process.env.POLA_GOOGLE_CLIENT_ID ?? '').trim()
const googleClientSecret = (process.env.POLA_GOOGLE_CLIENT_SECRET ?? '').trim()
const updaterFeedUrl = (process.env.POLA_UPDATE_FEED_URL ?? '').trim()
const updaterPublicKey = (process.env.POLA_UPDATE_PUBLIC_KEY ?? '').trim()
const pushServerUrl = (process.env.POLA_PUSH_SERVER_URL ?? '').trim()
const buildVersion = (process.env.POLA_BUILD_VERSION ?? '').trim()

export default defineConfig({
  main: {
    resolve: { alias: sharedAlias },
    define: {
      __POLA_GOOGLE_CLIENT_ID__: JSON.stringify(googleClientId),
      __POLA_GOOGLE_CLIENT_SECRET__: JSON.stringify(googleClientSecret),
      __POLA_UPDATE_FEED_URL__: JSON.stringify(updaterFeedUrl),
      __POLA_UPDATE_PUBLIC_KEY__: JSON.stringify(updaterPublicKey),
      __POLA_PUSH_SERVER_URL__: JSON.stringify(pushServerUrl),
      __POLA_BUILD_VERSION__: JSON.stringify(buildVersion)
    },
    build: {
      minify: true,
      externalizeDeps: { exclude: ['zod', 'tldts'] },
      rollupOptions: {
        input: { index: resolve(__dirname, 'src/app/main/entry.ts') }
      }
    }
  },
  preload: {
    resolve: { alias: sharedAlias },
    build: {
      minify: true,
      externalizeDeps: false,
      isolatedEntries: true,
      rollupOptions: {
        input: {
          shell: resolve(__dirname, 'src/app/preload/shell.ts'),
          tab: resolve(__dirname, 'src/app/preload/tab.ts'),
          bare: resolve(__dirname, 'src/app/preload/bare.ts'),
          reader: resolve(__dirname, 'src/features/reader/preload/article.ts'),
          identity: resolve(__dirname, 'src/features/profiles/preload/identity.ts'),
          extensionsCompat: resolve(__dirname, 'src/features/extensions/preload/compat.ts'),
          webPushWorker: resolve(__dirname, 'src/features/web-push/preload/worker.ts')
        },
        output: { format: 'cjs', entryFileNames: '[name].js' }
      }
    }
  },
  renderer: {
    root: resolve(__dirname, 'src/app/renderer'),
    resolve: { alias: sharedAlias },
    plugins: [react()],
    build: {
      minify: true,
      rollupOptions: {
        input: {
          sidebar: resolve(__dirname, 'src/app/renderer/sidebar/index.html'),
          settings: resolve(__dirname, 'src/app/renderer/settings/index.html'),
          downloads: resolve(__dirname, 'src/app/renderer/downloads/index.html'),
          newtab: resolve(__dirname, 'src/app/renderer/newtab/index.html'),
          linkpreview: resolve(__dirname, 'src/app/renderer/linkpreview/index.html'),
          panelresizer: resolve(__dirname, 'src/app/renderer/panelresizer/index.html'),
          sidebaredge: resolve(__dirname, 'src/app/renderer/sidebaredge/index.html'),
          tabdrop: resolve(__dirname, 'src/app/renderer/tabdrop/index.html'),
          welcome: resolve(__dirname, 'src/app/renderer/welcome/index.html'),
          drm: resolve(__dirname, 'src/app/renderer/drm/index.html'),
          sitesettings: resolve(__dirname, 'src/app/renderer/sitesettings/index.html'),
          passwords: resolve(__dirname, 'src/app/renderer/passwords/index.html')
        }
      }
    }
  }
})
