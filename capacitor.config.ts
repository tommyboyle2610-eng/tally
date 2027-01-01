import { existsSync } from 'node:fs'
import type { CapacitorConfig } from '@capacitor/cli'

// The native auth plugin crashes at launch without google-services.json, so it joins once that file exists.
const connected = existsSync('android/app/google-services.json')

const config: CapacitorConfig = {
  appId: 'app.tally.habits',
  appName: 'Tally',
  webDir: 'dist',
  backgroundColor: '#1c2350',
  includePlugins: [
    '@capacitor/app',
    '@capacitor/haptics',
    '@capacitor/keyboard',
    '@capacitor/local-notifications',
    ...(connected ? ['@capacitor-firebase/authentication'] : []),
  ],
  plugins: {
    SystemBars: { initialViewportFitValueHint: 'cover' },
    LocalNotifications: { smallIcon: 'ic_stat_tally', iconColor: '#F5B83D' },
    FirebaseAuthentication: { skipNativeAuth: true, providers: ['google.com'] },
  },
}
export default config
