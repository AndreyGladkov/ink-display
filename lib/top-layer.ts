import { htmlName } from './dom';
import { deepestFocus } from './shadow';
import { parentOf } from './surface';

// A modal dialog makes everything outside it inert, popovers included, so the
// extension's bars are placed inside the open modal dialog that holds the
// focus, which the topmost takes when it opens; of dialogs nested one in
// another, the innermost. The focus also leads into shadow trees, where a
// search of the document does not.
export function layerParent(doc: Document, fallback: Element = doc.documentElement): Element {
  for (let node = deepestFocus(doc.activeElement); node; node = parentOf(node)) {
    if (htmlName(node) === 'dialog' && node.matches(':modal')) return node;
  }
  const modals = [...doc.querySelectorAll('dialog')].filter((dialog) => dialog.matches(':modal'));
  return modals.at(-1) ?? fallback;
}
