/**
 * Moves focus to an element when it appears. Put it on the heading of a panel (with
 * `tabindex="-1"`) so keyboard and screen reader users land in the content that just opened.
 */
export function focusOnMount(node: HTMLElement): void {
  node.focus({ preventScroll: true });
}

/** Whether an element is in the document and can currently receive focus. */
export function isVisible(node: HTMLElement | null | undefined): node is HTMLElement {
  return Boolean(node?.isConnected && node.checkVisibility({ visibilityProperty: true }));
}
