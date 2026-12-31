/**
 * Safety net for iOS: if the WebView ever zoomed in (e.g. an input that still renders < 16px),
 * snap back to 100 % (and to the left edge) when the keyboard closes. Re-applying the viewport meta resets the zoom.
 * The primary fix is the 16px input rule in index.css + maximum-scale=1 in index.html.
 */
const VIEWPORT = 'width=device-width, initial-scale=1.0, viewport-fit=cover, maximum-scale=1.0, user-scalable=no';

export function installIosZoomGuard(): void {
  if (typeof window === 'undefined' || !window.visualViewport) return;
  if (!/iPhone|iPad|iPod/.test(navigator.userAgent)) return;
  const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  if (!meta) return;
  const reset = () => {
    // iOS scrolls the page sideways to show a focused field; without sideways scrolling (overflow-x: clip)
    // the user could never scroll back → always return to the left edge.
    if (window.scrollX !== 0 || document.documentElement.scrollLeft !== 0) {
      window.scrollTo({ left: 0, top: window.scrollY });
      document.documentElement.scrollLeft = 0;
      document.body.scrollLeft = 0;
    }
    if ((window.visualViewport?.scale ?? 1) <= 1.01) return;
    meta.setAttribute('content', `${VIEWPORT}, minimum-scale=1.0`);
    window.setTimeout(() => meta.setAttribute('content', VIEWPORT), 50);
  };
  document.addEventListener('focusout', () => window.setTimeout(reset, 120), true);
  window.visualViewport.addEventListener('resize', () => window.setTimeout(reset, 300));
}
