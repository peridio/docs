import React, { useMemo } from 'react'
import { DeckardSchema } from '../../vendor/index.esm.js'
import '../../vendor/style.css'
import { mergeRefSiblings } from './schemaRefs'

interface SchemaDocsProps {
  schema?: object
  options?: object
}

export default function SchemaDocs({ schema, options = {} }: SchemaDocsProps) {
  const defaultOptions = {
    includeHeader: false,
    includePropertiesTitle: true,
    includeExamples: true,
    searchable: true,
    collapsible: true,
    autoExpand: false,
    examplesOnFocusOnly: false,
    ...options,
  }

  const merged = useMemo(() => schema && mergeRefSiblings(schema), [schema])

  if (!merged) {
    return (
      <div
        style={{
          padding: '1rem',
          border: '1px solid var(--color-border-default)',
          borderRadius: '4px',
        }}
      >
        <p>Schema not found or failed to load.</p>
      </div>
    )
  }

  return (
    <div className="schema-docs-container">
      <DeckardSchema schema={merged} options={defaultOptions} className="schema-docs" />
    </div>
  )
}
