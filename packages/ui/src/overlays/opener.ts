const focusable =
  'button, a[href], input, select, textarea, summary, [tabindex]:not([tabindex="-1"])';

let pressed: Element | null = null;

function onPress(event: Event) {
  pressed = event.target instanceof Element ? event.target.closest(focusable) : null;
}

function onKey() {
  pressed = null;
}

function onFocus(event: FocusEvent) {
  // Focus that moved elsewhere makes the press outdated. Safari focuses an ancestor on press.
  if (pressed && event.target instanceof Node && !event.target.contains(pressed)) pressed = null;
}

// Safari does not focus a button when it is clicked, so the last press is remembered. Listening
// starts on import, because a press can come before React has finished hydrating.
if (typeof document !== "undefined") {
  document.addEventListener("pointerdown", onPress, true);
  document.addEventListener("keydown", onKey, true);
  document.addEventListener("focusin", onFocus, true);
}

export function currentOpener(): Element | null {
  return pressed?.isConnected ? pressed : document.activeElement;
}
