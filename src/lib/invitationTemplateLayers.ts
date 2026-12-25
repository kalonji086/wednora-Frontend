export type InvitationEditableField =
  | 'brideName'
  | 'groomName'
  | 'dateLabel'
  | 'eventTime'
  | 'venue'
  | 'address'
  | 'rsvpContact'
  | 'dressCode'
  | 'transport'

export type InvitationTemplateTextLayer = {
  id: string
  name: string
  fields: InvitationEditableField[]
}

export type InvitationTemplateLayerBinding = {
  id: string
  field: InvitationEditableField
}

export type InvitationTemplateLayerOffset = {
  x: number
  y: number
}

const fieldByToken: Record<string, InvitationEditableField> = {
  bride: 'brideName',
  groom: 'groomName',
  eventDate: 'dateLabel',
  eventTime: 'eventTime',
  venue: 'venue',
  address: 'address',
  rsvpContact: 'rsvpContact',
  weekday: 'dateLabel',
  day: 'dateLabel',
  month: 'dateLabel',
  year: 'dateLabel',
  dressCode: 'dressCode',
  transport: 'transport',
}
const editableFields = new Set<string>(Object.values(fieldByToken))

function isInvitationEditableField(value: string): value is InvitationEditableField {
  return editableFields.has(value)
}

type SvgGroup = {
  id: string | null
  name: string
  openStart: number
  contentStart: number
}

type SvgLayerRange = Omit<SvgGroup, 'id'> & {
  id: string
  closeStart: number
  closeEnd: number
}

export function getInvitationTemplateLayerBindings(value: unknown): InvitationTemplateLayerBinding[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((item) => {
    if (typeof item !== 'object' || item === null || Array.isArray(item)) return []
    const record = item as Record<string, unknown>
    const id = record.id
    const field = record.field
    return typeof id === 'string'
      && /^layer-\d{5}$/.test(id)
      && typeof field === 'string'
      && isInvitationEditableField(field)
      ? [{ id, field }]
      : []
  })
}

export function getInvitationTemplateTextLayers(
  svg: string,
  bindings: InvitationTemplateLayerBinding[] = [],
): InvitationTemplateTextLayer[] {
  const bindingById = new Map(bindings.map((binding) => [binding.id, binding.field]))
  return getSvgLayerRanges(svg).flatMap((group) => {
    const content = svg.slice(group.contentStart, group.closeStart)
    if (!/<text\b/i.test(content)) return []
    const tokenFields = [...content.matchAll(/\{\{([a-zA-Z]+)\}\}/g)]
      .map((token) => fieldByToken[token[1]])
      .filter((field): field is InvitationEditableField => Boolean(field))
    const binding = bindingById.get(group.id)
    const fields = binding ? [binding] : tokenFields
    return fields.length
      ? [{
          id: group.id,
          name: group.name,
          fields: [...new Set(fields)],
        }]
      : []
  })
}

export function applyInvitationTemplateLayerBindings(
  svg: string,
  bindings: InvitationTemplateLayerBinding[],
  values: Record<InvitationEditableField, string>,
): string {
  const ranges = new Map(getSvgLayerRanges(svg).map((group) => [group.id, group]))
  const replacements = bindings.flatMap((binding) => {
    const group = ranges.get(binding.id)
    if (!group) return []
    const content = svg.slice(group.contentStart, group.closeStart)
    const text = /<text\b[^>]*>([\s\S]*?)<\/text>/i.exec(content)
    if (!text) return []
    const openingTagEnd = text[0].indexOf('>')
    const textContentStart = openingTagEnd >= 0 ? text.index + openingTagEnd + 1 : -1
    const textContentEnd = textContentStart + text[1].length
    if (textContentStart < 0) return []
    return [{
      start: group.contentStart + textContentStart,
      end: group.contentStart + textContentEnd,
      value: replaceTextLayerContent(text[1], values[binding.field] ?? ''),
    }]
  }).sort((left, right) => left.start - right.start)

  if (!replacements.length) return svg
  let output = ''
  let cursor = 0
  for (const replacement of replacements) {
    if (replacement.start < cursor) continue
    output += svg.slice(cursor, replacement.start) + replacement.value
    cursor = replacement.end
  }
  return output + svg.slice(cursor)
}

export function applyInvitationTemplateLayerOffsets(
  svg: string,
  offsets: Record<string, InvitationTemplateLayerOffset> | undefined,
): string {
  if (!offsets || !Object.keys(offsets).length) return svg

  const insertions: Array<{ index: number; value: string; order: number }> = []
  for (const group of getSvgLayerRanges(svg)) {
    const offset = offsets[group.id ?? '']
    if (
      !offset
      || !Number.isFinite(offset.x)
      || !Number.isFinite(offset.y)
      || Math.abs(offset.x) > 20_000_000
      || Math.abs(offset.y) > 20_000_000
      || (offset.x === 0 && offset.y === 0)
    ) continue

    const transform = `translate(${formatNumber(offset.x)} ${formatNumber(offset.y)})`
    insertions.push({ index: group.openStart, value: `<g transform="${transform}">`, order: 1 })
    insertions.push({ index: group.closeEnd, value: '</g>', order: 0 })
  }

  if (!insertions.length) return svg
  insertions.sort((left, right) => left.index - right.index || left.order - right.order)
  let output = ''
  let cursor = 0
  for (const insertion of insertions) {
    output += svg.slice(cursor, insertion.index) + insertion.value
    cursor = insertion.index
  }
  return output + svg.slice(cursor)
}

function getSvgLayerRanges(svg: string): SvgLayerRange[] {
  const groups: SvgLayerRange[] = []
  const stack: SvgGroup[] = []
  const groupTag = /<\/?g\b[^>]*>/gi
  let match: RegExpExecArray | null

  while ((match = groupTag.exec(svg)) !== null) {
    const tag = match[0]
    if (/^<\//.test(tag)) {
      const group = stack.pop()
      if (group && group.id) {
        groups.push({
          ...group,
          id: group.id,
          closeStart: match.index,
          closeEnd: groupTag.lastIndex,
        })
      }
    } else if (!/\/\s*>$/.test(tag)) {
      const id = /\bdata-layer-id=["'](layer-\d{5})["']/i.exec(tag)?.[1] ?? null
      const name = /\bdata-layer-name=["']([^"']+)["']/i.exec(tag)?.[1] ?? ''
      stack.push({ id, name, openStart: match.index, contentStart: groupTag.lastIndex })
    }
  }

  return groups
}

function formatNumber(value: number): string {
  return String(Number(value.toFixed(3)))
}

function replaceTextLayerContent(content: string, value: string): string {
  let replaced = false
  const updated = content.replace(/<tspan\b([^>]*)>[\s\S]*?<\/tspan>/gi, (_tspan, attributes: string) => {
    if (replaced) return ''
    replaced = true
    return `<tspan${attributes}>${escapeXml(value)}</tspan>`
  })
  return replaced ? updated : escapeXml(value)
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}
