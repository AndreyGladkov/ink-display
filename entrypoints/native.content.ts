import { type Browser, browser } from 'wxt/browser';
import { DISPLAY_MESSAGE, type DisplayMessage } from '@/lib/injection';
import { hear } from '@/lib/listening';
import { commandOf, displayOf, NATIVE_APP, NativePager } from '@/lib/native-pager';

export default defineContentScript({
  matches: ['<all_urls>'],
  runAt: 'document_start',
  main() {
    let connected: { port: Browser.runtime.Port; pager: NativePager } | null = null;
    const disconnect = (): void => {
      connected?.pager.stop();
      connected = null;
    };
    const connect = (): void => {
      if (connected) return;
      const port = browser.runtime.connectNative(NATIVE_APP);
      const pager = new NativePager(document, (place) => port.postMessage(place));
      connected = { port, pager };
      port.onMessage.addListener((message: unknown) => {
        hear(message);
        const command = commandOf(message);
        if (command) pager.run(command);
        const display = displayOf(message);
        if (display) void browser.runtime.sendMessage({ type: DISPLAY_MESSAGE, ...display } satisfies DisplayMessage);
      });
      port.onDisconnect.addListener(disconnect);
      pager.start();
    };
    // A page kept for the way back loses its port and gets no load of its own on return.
    window.addEventListener('pagehide', () => {
      connected?.port.disconnect();
      disconnect();
    });
    window.addEventListener('pageshow', connect);
    connect();
  },
});
