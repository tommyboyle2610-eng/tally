import '@fontsource-variable/archivo/wdth.css'
import '@fontsource-variable/fredoka'
import '@fontsource-variable/hanken-grotesk'
import '@fontsource-variable/nunito'
import '@fontsource/bangers'
import '@fontsource/comic-neue/700.css'
import { createRoot } from 'react-dom/client'
import { App, CrashGuard, restoreLook } from './App'
import { start } from './lib/cloud'
import { startNotifications } from './lib/notify'
import { native } from './lib/device'
import { setErrorHandler } from './lib/store'
import { startUpdates } from './lib/update'
import { startWidget } from './lib/widget'
import './styles.css'
import { toast } from './ui'

restoreLook()
setErrorHandler((e) => {
  console.error(e)
  toast('That change couldn’t be saved')
})
start()
void startNotifications().catch(console.error)
void startWidget().catch(console.error)
startUpdates()
if (!native && import.meta.env.PROD) void navigator.serviceWorker?.register(`${import.meta.env.BASE_URL}sw.js`).catch(console.error)
createRoot(document.getElementById('root')!).render(<CrashGuard><App /></CrashGuard>)
