const { test } = require('node:test')
const assert = require('node:assert/strict')
const { mergeRefSiblings } = require('./schemaRefs')
const avocadoSchema = require('../../schemas/avocado-config.json')

const definitions = {
  box: { type: 'object', description: 'A box.', properties: { a: { type: 'string' }, b: {} } },
}
const merge = (thing) => mergeRefSiblings({ definitions, properties: { thing } }).properties.thing

test('sibling properties add to the definition instead of replacing it', () => {
  const box = merge({ $ref: '#/definitions/box', properties: { a: { minLength: 1 }, c: {} } })
  assert.deepEqual(Object.keys(box.properties), ['a', 'b', 'c'])
  assert.deepEqual(box.properties.a, { type: 'string', minLength: 1 })
  assert.equal(box.description, 'A box.')
})

test('a property set to false is left out', () => {
  const box = merge({ $ref: '#/definitions/box', properties: { b: false } })
  assert.deepEqual(Object.keys(box.properties), ['a'])
})

test('a plain reference is left for the renderer', () => {
  const ref = { $ref: '#/definitions/box', description: 'Mine.' }
  assert.deepEqual(merge(ref), ref)
})

test('sdk.container keeps every setting except the forbidden live_devices', () => {
  const { definitions } = avocadoSchema
  const shown = mergeRefSiblings(avocadoSchema).definitions.sdkConfig.properties.container
  const all = Object.keys(definitions.containerConfig.properties)
  assert.deepEqual(
    Object.keys(shown.properties),
    all.filter((name) => name !== 'live_devices')
  )
})
