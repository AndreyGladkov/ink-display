const HTML_NAMESPACE = 'http://www.w3.org/1999/xhtml';

// tagName is upper case only for HTML elements of HTML documents; in XHTML
// pages it keeps the lower case of the markup, and SVG elements share names
// such as a and style with HTML ones.
export function htmlName(el: Element): string {
  return el.namespaceURI === HTML_NAMESPACE ? el.localName : '';
}
