interface ExtensionDom {
  dom?: { openOrClosedShadowRoot?(element: HTMLElement): ShadowRoot | null };
}

// A closed shadow root hides from the page, where the focus is inside it and
// what it holds, yet an extension may look in: Firefox gives content scripts
// a property of the element, Chrome the dom API.
export function shadowRootOf(element: Element): ShadowRoot | null {
  if (element.shadowRoot) return element.shadowRoot;
  const { openOrClosedShadowRoot } = element as Element & { openOrClosedShadowRoot?: ShadowRoot | null };
  if (openOrClosedShadowRoot !== undefined) return openOrClosedShadowRoot;
  if (!(element instanceof HTMLElement)) return null;
  // Once the extension is reloaded or updated, the call throws in the scripts
  // it leaves behind until they notice and stop.
  try {
    return (globalThis as { chrome?: ExtensionDom }).chrome?.dom?.openOrClosedShadowRoot?.(element) ?? null;
  } catch {
    return null;
  }
}

// Closed shadow roots are looked for on custom elements only: looking costs
// a call to the browser per element, and sites build components as custom
// elements.
export function componentRootOf(el: Element): ShadowRoot | null {
  return el.shadowRoot ?? (isCustom(el) ? shadowRootOf(el) : null);
}

export function isCustom(el: Element): boolean {
  return el.localName.includes('-');
}

export function isShadowRoot(node: Node | null): node is ShadowRoot {
  return node instanceof ShadowRoot;
}

// The element a node lies in, which at the top of a shadow tree is its host.
export function parentOf(node: Node): Element | null {
  if (node.parentElement) return node.parentElement;
  const parent = node.parentNode;
  return isShadowRoot(parent) ? parent.host : null;
}

// The element a node is rendered in and inherits from: the slot it is put in,
// for a child of a component.
export function flatParentOf(node: Element | Text): Element | null {
  return node.assignedSlot ?? parentOf(node);
}

export function closestAcross(el: Element, selector: string): Element | null {
  for (let node: Element | null = el; node; ) {
    const found = node.closest(selector);
    if (found) return found;
    const root = node.getRootNode();
    node = isShadowRoot(root) ? root.host : null;
  }
  return null;
}

export function containsAcross(outer: Element, inner: Element): boolean {
  for (let node: Element | null = inner; node; ) {
    if (outer.contains(node)) return true;
    const root = node.getRootNode();
    node = isShadowRoot(root) ? root.host : null;
  }
  return false;
}

// Visits the elements of a tree and of the shadow trees in it, each host
// before what its shadow tree holds. The tree walkers decide what is skipped.
export class ComponentWalker {
  private readonly walkers: TreeWalker[];

  constructor(
    root: Element,
    private readonly walk: (root: Node) => TreeWalker,
    private readonly enter: (el: Element) => ShadowRoot | null,
  ) {
    this.walkers = [walk(root)];
    this.descend(root);
  }

  next(): Element | null {
    for (let walker = this.walkers.at(-1); walker; walker = this.walkers.at(-1)) {
      const el = walker.nextNode() as Element | null;
      if (el) {
        this.descend(el);
        return el;
      }
      this.walkers.pop();
    }
    return null;
  }

  private descend(el: Element): void {
    const shadow = this.enter(el);
    if (shadow) this.walkers.push(this.walk(shadow));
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
