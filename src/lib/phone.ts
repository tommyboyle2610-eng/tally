import { registerPlugin, type PluginListenerHandle } from '@capacitor/core'

export type IconId = 'original' | 'buddy' | 'bloc' | 'comic' | 'blank'

/** The parts of the Android app that only Tally itself can reach. Call these on the phone only. */
export const Phone = registerPlugin<{
  /** Pictures come from Android, drawn in the shape the home screen uses. */
  icons(): Promise<{ current: IconId; icons: { id: IconId; image: string }[] }>
  /** Takes effect once Tally leaves the screen. */
  setIcon(o: { id: IconId }): Promise<void>
  soundSettings(o: { channel: string }): Promise<void>
  install(o: { url: string }): Promise<void>
  addListener(name: 'progress', fn: (e: { percent: number }) => void): Promise<PluginListenerHandle>
}>('Phone')
