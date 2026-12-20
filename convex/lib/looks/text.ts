/** One line of text: control characters dropped, whitespace collapsed, trimmed. Pure. */
export function cleanLine(value: string): string {
  return value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
}
