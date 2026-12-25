import assert from 'node:assert/strict'
import test from 'node:test'
import {
  applyInvitationTemplateLayerBindings,
  applyInvitationTemplateLayerOffsets,
  getInvitationTemplateLayerBindings,
  getInvitationTemplateTextLayers,
} from './invitationTemplateLayers.ts'

test('finds editable fields in nested template text layers', () => {
  const svg = '<svg><g data-layer-id="layer-00001" data-layer-name="Noms"><g><text>{{bride}} &amp; {{groom}}</text></g></g><g data-layer-id="layer-00002"><text>{{eventDate}}</text></g></svg>'

  assert.deepEqual(getInvitationTemplateTextLayers(svg), [
    { id: 'layer-00001', name: 'Noms', fields: ['brideName', 'groomName'] },
    { id: 'layer-00002', name: '', fields: ['dateLabel'] },
  ])
})

test('ignores decorative layers and unknown template tokens', () => {
  const svg = '<svg><g data-layer-id="layer-00001"><rect/></g><g data-layer-id="layer-00002"><text>{{unknown}}</text></g></svg>'

  assert.deepEqual(getInvitationTemplateTextLayers(svg), [])
})

test('moves only the selected text layer in the live SVG preview', () => {
  const svg = '<svg><g data-layer-id="layer-00001"><text>{{bride}}</text></g><g data-layer-id="layer-00002"><text>{{groom}}</text></g></svg>'

  assert.equal(
    applyInvitationTemplateLayerOffsets(svg, { 'layer-00001': { x: 12.5, y: -4 } }),
    '<svg><g transform="translate(12.5 -4)"><g data-layer-id="layer-00001"><text>{{bride}}</text></g></g><g data-layer-id="layer-00002"><text>{{groom}}</text></g></svg>',
  )
})

test('uses Admin layer bindings to edit static text layers safely', () => {
  const svg = '<svg><g data-layer-id="layer-00001"><text><tspan font-size="18">Nom existant</tspan></text></g></svg>'
  const bindings = getInvitationTemplateLayerBindings([
    { id: 'layer-00001', field: 'brideName' },
    { id: 'invalid-id', field: 'groomName' },
    { id: 'layer-00002', field: 'unknown' },
  ])
  const fields = {
    brideName: 'A & B',
    groomName: '',
    dateLabel: '',
    eventTime: '',
    venue: '',
    address: '',
    rsvpContact: '',
    dressCode: '',
    transport: '',
  }

  assert.deepEqual(bindings, [{ id: 'layer-00001', field: 'brideName' }])
  assert.deepEqual(getInvitationTemplateTextLayers(svg, bindings), [
    { id: 'layer-00001', name: '', fields: ['brideName'] },
  ])
  assert.equal(
    applyInvitationTemplateLayerBindings(svg, bindings, fields),
    '<svg><g data-layer-id="layer-00001"><text><tspan font-size="18">A &amp; B</tspan></text></g></svg>',
  )
})
