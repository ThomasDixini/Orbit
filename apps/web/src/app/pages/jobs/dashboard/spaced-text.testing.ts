/**
 * The text of an element with a space between neighbouring elements, which `textContent` joins
 * without one; test helper for rows made of spans and cells.
 * @example spacedText(row) // 'LinkedIn 4 25%'
 */
export function spacedText(node: Element): string {
  return node.innerHTML
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
