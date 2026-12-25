// The vendored schema renderer resolves `{ $ref, properties }` by letting the
// sibling `properties` replace the definition's, which hides every setting the
// definition has. This merges the two first, and drops the settings the sibling
// forbids with `false`.
function mergeProperties(base = {}, siblings) {
  const merged = { ...base }
  for (const [name, schema] of Object.entries(siblings)) {
    if (schema === false) delete merged[name]
    else if (schema !== true) merged[name] = { ...base[name], ...schema }
  }
  return merged
}

function mergeRefSiblings(root) {
  const visit = (node) => {
    if (Array.isArray(node)) return node.map(visit)
    if (!node || typeof node !== 'object') return node
    const out = Object.fromEntries(Object.entries(node).map(([k, v]) => [k, visit(v)]))
    const name = /^#\/definitions\/([^/]+)$/.exec(node.$ref ?? '')?.[1]
    const definition = root.definitions?.[name]
    if (!definition || !node.properties) return out
    const { $ref, ...siblings } = out
    return {
      ...definition,
      ...siblings,
      properties: mergeProperties(definition.properties, out.properties),
    }
  }
  return visit(root)
}

module.exports = { mergeRefSiblings }
