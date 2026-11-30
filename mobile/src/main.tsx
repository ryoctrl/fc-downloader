import React from 'react'
import ReactDOM from 'react-dom/client'
// Same locally bundled fonts and design tokens as the desktop app.
import '@fontsource/ibm-plex-sans/latin-400.css'
import '@fontsource/ibm-plex-sans/latin-500.css'
import '@fontsource/ibm-plex-sans/latin-600.css'
import '@fontsource/ibm-plex-sans/latin-700.css'
import '@fontsource/ibm-plex-mono/latin-400.css'
import '@renderer/theme.css'
import { MobileApp } from './MobileApp'
import { initConnectionStore } from './platform'

// The saved connection comes from the Keychain (async) before the first screen.
void initConnectionStore().finally(() => {
  ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
    <React.StrictMode>
      <MobileApp />
    </React.StrictMode>
  )
})
