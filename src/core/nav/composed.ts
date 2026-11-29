/** Parent in the flat tree: assigned slot, then light parent, then shadow host. */
export function composedParent(node: Node): Node | null {
  if (node instanceof Element && node.assignedSlot) return node.assignedSlot;
  if (node.parentNode instanceof ShadowRoot) return node.parentNode.host;
  return node.parentNode;
}

/** `root` contains `node` in the flat tree (across shadow roots and slots). */
export function composedContains(root: Node, node: Node | null): boolean {
  for (let n = node; n; n = composedParent(n)) if (n === root) return true;
  return false;
}

/** Focused element, descending into open shadow roots. */
export function deepActive(): Element | null {
  let a = document.activeElement;
  while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement;
  return a;
}
