/**
 * The text of an element with a space between neighbouring elements, which `textContent` joins
 * without one; test helper for rows made of spans and cells.
 * @example spacedText(row) // 'LinkedIn 4 25%'
 */
export function spacedText(node: Element): string {
  const walker = node.ownerDocument.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  const parts: string[] = [];
  for (let text = walker.nextNode(); text !== null; text = walker.nextNode()) {
    parts.push(...(text.textContent ?? '').split(/\s+/).filter((word) => word !== ''));
  }
  return parts.join(' ');
}
