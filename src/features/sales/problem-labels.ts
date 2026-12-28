/** Form fields (in page order) that can block an offer or a code, → their label. */
export function problemLabels(errors: object, labels: Record<string, string>, order: readonly string[]): string[] {
  const failing = new Set(Object.keys(errors))
  return order.filter((key) => failing.has(key) && labels[key] !== undefined).map((key) => labels[key] as string)
}
