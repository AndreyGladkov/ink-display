interface ExtensionDom {
  dom?: { openOrClosedShadowRoot?(element: HTMLElement): ShadowRoot | null };
}

// A closed shadow root hides from the page, where the focus is inside it and
// what it holds, yet an extension may look in: Firefox gives content scripts
// a method on the element, Chrome the dom API.
export function shadowRootOf(element: Element): ShadowRoot | null {
  if (element.shadowRoot) return element.shadowRoot;
  const firefox = (element as Element & { openOrClosedShadowRoot?(): ShadowRoot | null }).openOrClosedShadowRoot;
  if (firefox) return firefox.call(element);
  if (!(element instanceof HTMLElement)) return null;
  // Once the extension is reloaded or updated, the call throws in the scripts
  // it leaves behind until they notice and stop.
  try {
    return (globalThis as { chrome?: ExtensionDom }).chrome?.dom?.openOrClosedShadowRoot?.(element) ?? null;
  } catch {
    return null;
  }
}

// The element the focus is in, inside the shadow trees that hold it.
export function deepestFocus(focused: Element | null): Element | null {
  for (let inner = focused && shadowRootOf(focused)?.activeElement; inner && inner !== focused; ) {
    focused = inner;
    inner = shadowRootOf(focused)?.activeElement;
  }
  return focused;
}
