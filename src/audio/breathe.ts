/** Work this long (ms) is not noticed. The band's next notes are scheduled a quarter of a second ahead. */
const SLICE_MS = 10;

/** Hands the page back for a moment. A timer would do, but a tab in the background only gets one a second. */
const pause = () =>
  new Promise<void>((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      port2.close();
      resolve();
    };
    port2.postMessage(null);
  });

/** For long work on the page's own thread: call the result often, and it pauses as often as is needed. */
export function breather(): () => Promise<void> {
  let since = performance.now();
  return async () => {
    if (performance.now() - since < SLICE_MS) return;
    await pause();
    since = performance.now();
  };
}
