import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Keyboard,
  Image,
  useWindowDimensions,
  Pressable,
  PanResponder,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native'
import { LocalizedText as Text, LocalizedTextInput as TextInput } from '../components/LocalizedText'
import * as DocumentPicker from 'expo-document-picker'
import { File as ExpoFile } from 'expo-file-system'
import { SvgXml } from 'react-native-svg'
import { apiRequest, apiUpload } from '../lib/api'
import { getRuntimeLocale } from '../i18n'
import { DatePickerField, TimePickerField } from '../components/DateTimeFields'
import { invitationTemplates, type InvitationTemplateAsset } from '../generated/invitationTemplates'
import {
  applyInvitationTemplateLayerBindings,
  applyInvitationTemplateLayerOffsets,
  getInvitationTemplateLayerBindings,
  getInvitationTemplateTextLayers,
  type InvitationEditableField,
  type InvitationTemplateLayerBinding,
} from '../lib/invitationTemplateLayers'
import type {
  GuestListEntry,
  InvitationProject,
  InvitationProjectDocument,
  StudioTemplate,
  WeddingSummary,
  WeddingTable,
} from '../lib/types'
import { colors, createThemedStyles } from '../theme'

type GuestDraft = {
  id: string | null
  fullName: string
  email: string
  tableName: string
  tableId: string | null
}

type CatalogTemplate = InvitationTemplateAsset & {
  isActive: boolean
  isNew: boolean
  hasAsset: boolean
  updatedAt: string
  assetUpdatedAt: string
  layerBindings: InvitationTemplateLayerBinding[]
}

type InvitationMode = 'choice' | 'template' | 'upload' | 'request'

type WeddingInvitationRequest = {
  id: string
  source: 'upload' | 'admin_request' | 'template'
  selectedTemplateSlug: string | null
  details: Record<string, unknown>
  status: 'pending' | 'in_progress' | 'delivered' | 'cancelled'
  uploadedUrl: string | null
  deliveredUrl: string | null
  adminMessage: string
  createdAt: string
  updatedAt: string
}

const stepTitles = ['Modèle', 'Photo', 'Informations', 'Invités', 'Tables', 'Aperçu']
const invitationFieldLabels: Record<InvitationEditableField, string> = {
  brideName: 'Prénom de la mariée',
  groomName: 'Prénom du marié',
  dateLabel: 'Date affichée',
  eventTime: 'Heure',
  venue: 'Lieu',
  address: 'Adresse',
  rsvpContact: 'Contact RSVP',
  dressCode: 'Code vestimentaire',
  transport: 'Transport',
}
const bundledTemplates: CatalogTemplate[] = invitationTemplates.map((template) => ({
  ...template,
  isActive: true,
  isNew: false,
  hasAsset: false,
  updatedAt: '',
  assetUpdatedAt: '',
  layerBindings: [],
}))
const emptyDocument: InvitationProjectDocument = {
  brideName: '',
  groomName: '',
  eventDate: '',
  dateLabel: '',
  eventTime: '',
  venue: '',
  address: '',
  rsvpContact: '',
  dressCode: '',
  transport: '',
  venueLatitude: null,
  venueLongitude: null,
  photoPath: '',
  photoUrl: '',
  layerOffsets: {},
}

export default function InvitationBuilderScreen({
  wedding,
  accessToken,
  onBack,
  onManageInvitations,
}: {
  wedding: WeddingSummary
  accessToken: string
  onBack: () => void
  onManageInvitations: () => void
}) {
  const { width } = useWindowDimensions()
  const compactLayout = width < 380
  const [templateSlug, setTemplateSlug] = useState('14-modele-vierge-rouge')
  const [activeInvitationField, setActiveInvitationField] = useState<InvitationEditableField | null>(null)
  const [activeInvitationLayerId, setActiveInvitationLayerId] = useState('')
  const posterSizeRef = useRef({ width: 0, height: 0 })
  const layerDragContextRef = useRef({
    layerId: '',
    viewWidth: 0,
    viewHeight: 0,
    posterWidth: 0,
    posterHeight: 0,
    x: 0,
    y: 0,
  })
  const layerDragOriginRef = useRef({ layerId: '', x: 0, y: 0 })
  const [templatePage, setTemplatePage] = useState(() => {
    const defaultIndex = invitationTemplates.findIndex((template) => template.slug === '14-modele-vierge-rouge')
    return Math.max(0, Math.floor(defaultIndex / 6))
  })
  const [templates, setTemplates] = useState<CatalogTemplate[]>(bundledTemplates)
  const templatesRef = useRef<CatalogTemplate[]>(bundledTemplates)
  const catalogLoadedRef = useRef(false)
  const [document, setDocument] = useState<InvitationProjectDocument>({
    ...emptyDocument,
    eventDate: wedding.event_date ?? '',
  })
  const layerPanResponder = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_event, gesture) =>
      Boolean(layerDragContextRef.current.layerId)
      && (Math.abs(gesture.dx) > 3 || Math.abs(gesture.dy) > 3),
    onPanResponderGrant: () => {
      const context = layerDragContextRef.current
      layerDragOriginRef.current = { layerId: context.layerId, x: context.x, y: context.y }
    },
    onPanResponderMove: (_event, gesture) => {
      const context = layerDragContextRef.current
      const origin = layerDragOriginRef.current
      if (!origin.layerId || !context.posterWidth || !context.posterHeight) return
      const x = Math.max(
        -20_000_000,
        Math.min(20_000_000, origin.x + gesture.dx * context.viewWidth / context.posterWidth),
      )
      const y = Math.max(
        -20_000_000,
        Math.min(20_000_000, origin.y + gesture.dy * context.viewHeight / context.posterHeight),
      )
      setDocument((current) => ({
        ...current,
        layerOffsets: {
          ...current.layerOffsets,
          [origin.layerId]: { x, y },
        },
      }))
    },
  }), [])
  const [step, setStep] = useState(0)
  const [guests, setGuests] = useState<GuestDraft[]>([])
  const [tables, setTables] = useState<WeddingTable[]>([])
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [tableName, setTableName] = useState('')
  const [tableCapacity, setTableCapacity] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [invitationMode, setInvitationMode] = useState<InvitationMode>('choice')
  const [requestDetails, setRequestDetails] = useState({
    brideName: '',
    groomName: '',
    eventDate: '',
    eventTime: '',
    venue: '',
    address: '',
    colors: '',
    style: '',
    message: '',
  })
  const [uploadedInvitationUrl, setUploadedInvitationUrl] = useState('')
  const [invitationRequests, setInvitationRequests] = useState<WeddingInvitationRequest[]>([])

  const currentTemplate = useMemo(
    () => templates.find((template) => template.slug === templateSlug),
    [templateSlug, templates],
  )

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [projectResult, guestResult, tableResult, requestResult] = await Promise.all([
        apiRequest<{ project: InvitationProject }>(
          `/api/weddings/${wedding.id}/invitation-project`,
          { token: accessToken },
        ),
        apiRequest<{ guests: GuestListEntry[] }>(`/api/weddings/${wedding.id}/guests`, {
          token: accessToken,
        }),
        apiRequest<{ tables: WeddingTable[] }>(`/api/weddings/${wedding.id}/tables`, {
          token: accessToken,
        }),
        apiRequest<{ requests: WeddingInvitationRequest[] }>(
          `/api/weddings/${wedding.id}/invitation-requests`,
          { token: accessToken },
        ).catch(() => ({ requests: [] as WeddingInvitationRequest[] })),
      ])
      const project = projectResult.project
      setTemplateSlug(project.templateSlug)
      setInvitationMode(project.completedStep > 0 || project.isFinalized ? 'template' : 'choice')
      const templateIndex = invitationTemplates.findIndex((template) => template.slug === project.templateSlug)
      if (templateIndex >= 0) setTemplatePage(Math.floor(templateIndex / 6))
      const eventDate = project.document.eventDate || wedding.event_date || ''
      const nameParts = wedding.name
        .split(/\s*[&+]\s*|\s+et\s+/i)
        .map((part) => part.trim())
        .filter(Boolean)
      const isNewDocument = !project.document.brideName && !project.document.groomName
      setDocument({
        ...emptyDocument,
        ...project.document,
        brideName: isNewDocument ? (nameParts[0] ?? '') : project.document.brideName,
        groomName: isNewDocument ? (nameParts[1] ?? '') : project.document.groomName,
        eventDate,
        dateLabel: project.document.dateLabel || (isIsoDate(eventDate) ? formatDateLabel(eventDate) : ''),
        photoUrl: withCacheBust(project.document.photoUrl, project.document.photoPath),
      })
      setStep(project.isFinalized ? 5 : Math.min(project.completedStep, 5))
      setGuests(guestResult.guests.map(toGuestDraft))
      setTables(tableResult.tables)
      setInvitationRequests(requestResult.requests)
      setRequestDetails((current) => ({
        ...current,
        brideName: project.document.brideName,
        groomName: project.document.groomName,
        eventDate: eventDate,
        eventTime: project.document.eventTime,
        venue: project.document.venue,
        address: project.document.address,
      }))
    } catch (requestError) {
      setError(errorMessage(requestError))
    } finally {
      setLoading(false)
    }
  }, [accessToken, wedding.event_date, wedding.id])

  useEffect(() => {
    void load()
  }, [load])

  const refreshTemplateCatalog = useCallback(async () => {
    const result = await apiRequest<{ templates: StudioTemplate[] }>('/api/studio/templates', {
      token: accessToken,
    })
    if (!Array.isArray(result.templates)) {
      throw new Error('La liste des modèles renvoyée par le serveur est invalide.')
    }

    const oldTemplates = templatesRef.current
    const nextTemplates = result.templates
      .map((remote) => {
        const old = oldTemplates.find((template) => template.slug === remote.slug)
        const bundled = invitationTemplates.find((template) => template.slug === remote.slug)
        const definition = remote.definition
        const layerBindings = getInvitationTemplateLayerBindings(definition.layerEdits)
        const newUntil = typeof definition.newUntil === 'string' ? Date.parse(definition.newUntil) : Number.NaN
        const width = typeof definition.width === 'number' && definition.width > 0
          ? definition.width
          : bundled?.width ?? 914400
        const height = typeof definition.height === 'number' && definition.height > 0
          ? definition.height
          : bundled?.height ?? 914400
        return {
          slug: remote.slug,
          name: remote.name,
          sourceFile: typeof definition.sourceFile === 'string' ? definition.sourceFile : bundled?.sourceFile ?? `${remote.slug}.pptx`,
          width,
          height,
          selectable: definition.weddingSelectable !== false && bundled?.selectable !== false,
          svg: old?.svg || bundled?.svg || '',
          isActive: remote.isActive,
          isNew: remote.isNew === true || (Number.isFinite(newUntil) && newUntil > Date.now()),
          hasAsset: remote.hasAsset === true,
          updatedAt: remote.updatedAt ?? '',
          assetUpdatedAt: old?.assetUpdatedAt ?? '',
          layerBindings,
        }
      })
      .filter((template) =>
        (template.isActive || template.slug === templateSlug)
        && (template.svg.length > 0 || template.hasAsset),
      )
      .sort((left, right) => Number(right.isNew) - Number(left.isNew) || left.name.localeCompare(right.name))

    templatesRef.current = nextTemplates
    setTemplates(nextTemplates)

    const activeTemplates = nextTemplates.filter((template) => template.isActive || template.slug === templateSlug)
    const newTemplates = activeTemplates.filter((template) => template.isActive && template.isNew)
    const regularTemplates = activeTemplates.filter((template) => !template.isNew || !template.isActive)
    const regularIndex = regularTemplates.findIndex((template) => template.slug === templateSlug)
    const page = !catalogLoadedRef.current && regularIndex >= 0
      ? Math.min(Math.floor(regularIndex / 6), Math.max(0, Math.ceil(regularTemplates.length / 6) - 1))
      : Math.min(templatePage, Math.max(0, Math.ceil(regularTemplates.length / 6) - 1))
    catalogLoadedRef.current = true
    if (page !== templatePage) setTemplatePage(page)
    const visibleTemplates = regularTemplates.slice(page * 6, page * 6 + 6)
    const selected = activeTemplates.find((template) => template.slug === templateSlug)
    const assetCandidates = [...newTemplates, ...visibleTemplates, ...(selected ? [selected] : [])]
    const assetSlugs = [...new Set(assetCandidates
      .filter((template) => template.hasAsset && template.assetUpdatedAt !== template.updatedAt)
      .map((template) => template.slug))]
    for (let index = 0; index < assetSlugs.length; index += 8) {
      const batch = assetSlugs.slice(index, index + 8)
      const assetResult = await apiRequest<{ assets: Array<{ slug: string; svg: string }> }>(
        `/api/studio/templates/assets?slugs=${encodeURIComponent(batch.join(','))}`,
        { token: accessToken },
      )
      const assets = new Map(assetResult.assets.map((asset) => [asset.slug, asset.svg]))
      const updatedTemplates = templatesRef.current.map((template) => {
        const svg = assets.get(template.slug)
        return svg
          ? { ...template, svg, assetUpdatedAt: template.updatedAt }
          : template
      })
      templatesRef.current = updatedTemplates
      setTemplates(updatedTemplates)
    }
  }, [accessToken, templatePage, templateSlug])

  useEffect(() => {
    if (loading) return
    let active = true
    const refresh = async () => {
      try {
        await refreshTemplateCatalog()
      } catch (requestError) {
        if (active) setError(errorMessage(requestError))
      }
    }
    void refresh()
    const interval = setInterval(() => void refresh(), 20_000)
    return () => {
      active = false
      clearInterval(interval)
    }
  }, [loading, refreshTemplateCatalog])

  const updateDocument = (
    key: Exclude<keyof InvitationProjectDocument, 'venueLatitude' | 'venueLongitude'>,
    value: string,
  ) => {
    setDocument((current) => ({ ...current, [key]: value }))
  }

  const saveProject = async (completedStep: number, isFinalized = false) => {
    const result = await apiRequest<{ project: InvitationProject; locationWarning?: string }>(
      `/api/weddings/${wedding.id}/invitation-project`,
      {
        method: 'PUT',
        token: accessToken,
        body: { templateSlug, document, completedStep, isFinalized },
      },
    )
    setDocument((current) => ({
      ...current,
      ...result.project.document,
      photoUrl: current.photoUrl,
    }))
    setNotice(result.locationWarning ?? '')
  }

  const pickPhoto = async () => {
    setError('')
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['image/jpeg', 'image/png', 'image/webp'],
        copyToCacheDirectory: true,
        multiple: false,
      })
      if (result.canceled) return
      const asset = result.assets[0]
      if (asset.size !== undefined && asset.size > 8 * 1024 * 1024) {
        throw new Error('La photo doit faire 8 Mo maximum.')
      }
      const contentType = asset.mimeType ?? 'image/jpeg'
      const imageFile = asset.file ?? new ExpoFile(asset.uri)
      setSaving(true)
      const uploaded = await apiUpload<{ photoPath: string; photoUrl: string }>(
        `/api/weddings/${wedding.id}/invitation-photo`,
        imageFile,
        contentType,
        accessToken,
      )
      setDocument((current) => ({
        ...current,
        photoPath: uploaded.photoPath,
        photoUrl: withCacheBust(uploaded.photoUrl, uploaded.photoPath),
      }))
      setNotice('Ancienne photo supprimée. La nouvelle photo réelle est maintenant affichée.')
    } catch (requestError) {
      setError(errorMessage(requestError))
    } finally {
      setSaving(false)
    }
  }

  const removePhoto = async () => {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const documentWithoutPhoto = { ...document, photoPath: '', photoUrl: '' }
      await apiRequest<{ project: InvitationProject }>(
        `/api/weddings/${wedding.id}/invitation-project`,
        {
          method: 'PUT',
          token: accessToken,
          body: { templateSlug, document: documentWithoutPhoto, completedStep: step, isFinalized: false },
        },
      )
      setDocument((current) => ({
        ...current,
        photoPath: '',
        photoUrl: '',
      }))
      setNotice('La photo a été supprimée du faire-part.')
    } catch (requestError) {
      setError(errorMessage(requestError))
    } finally {
      setSaving(false)
    }
  }

  const uploadOwnInvitation = async () => {
    setError('')
    setNotice('')
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'],
        copyToCacheDirectory: true,
        multiple: false,
      })
      if (result.canceled) return
      const asset = result.assets[0]
      if (asset.size !== undefined && asset.size > 12 * 1024 * 1024) {
        throw new Error('Le faire-part doit faire 12 Mo maximum.')
      }
      const contentType = asset.mimeType
        ?? (asset.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg')
      setSaving(true)
      const uploaded = await apiUpload<{ request: WeddingInvitationRequest }>(
        `/api/weddings/${wedding.id}/invitation-request-upload`,
        asset.file ?? new ExpoFile(asset.uri),
        contentType,
        accessToken,
      )
      setUploadedInvitationUrl(uploaded.request.uploadedUrl ?? '')
      setInvitationRequests((current) => [uploaded.request, ...current])
      setNotice('Votre faire-part a été téléversé et est prêt à être envoyé aux invités.')
    } catch (requestError) {
      setError(errorMessage(requestError))
    } finally {
      setSaving(false)
    }
  }

  const sendAdminRequest = async () => {
    if (
      !requestDetails.brideName.trim()
      || !requestDetails.groomName.trim()
      || !requestDetails.eventDate
      || !requestDetails.venue.trim()
    ) {
      setError('Renseignez les noms des mariés, la date et le lieu de la cérémonie.')
      return
    }
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const result = await apiRequest<{ request: WeddingInvitationRequest }>(
        `/api/weddings/${wedding.id}/invitation-requests`,
        {
          method: 'POST',
          token: accessToken,
          body: {
            source: 'admin_request',
            selectedTemplateSlug: templateSlug,
            details: requestDetails,
          },
        },
      )
      setInvitationRequests((current) => [result.request, ...current])
      setNotice('Votre demande a été envoyée à l’Admin. Vous recevrez l’invitation conçue ici.')
    } catch (requestError) {
      setError(errorMessage(requestError))
    } finally {
      setSaving(false)
    }
  }

  const importPdf = async () => {
    setError('')
    setNotice('')
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: 'application/pdf',
        copyToCacheDirectory: true,
        multiple: false,
      })
      if (result.canceled) return
      const asset = result.assets[0]
      if (asset.size !== undefined && asset.size > 8 * 1024 * 1024) {
        throw new Error('Le PDF doit faire 8 Mo maximum.')
      }
      const pdfFile = asset.file ?? new ExpoFile(asset.uri)
      setSaving(true)
      const imported = await apiUpload<{ guests: Array<{ fullName: string; email: string; tableName: string }> }>(
        `/api/weddings/${wedding.id}/guests/import-pdf`,
        pdfFile,
        'application/pdf',
        accessToken,
      )
      setGuests((current) => [
        ...current,
        ...imported.guests.map((guest) => ({ id: null, ...guest, tableId: null })),
      ])
      setNotice(`${imported.guests.length} invité(s) extrait(s). Vérifiez la liste avant de continuer.`)
    } catch (requestError) {
      setError(errorMessage(requestError))
    } finally {
      setSaving(false)
    }
  }

  const persistNewGuests = async (): Promise<GuestDraft[]> => {
    const newGuests = guests.filter((guest) => !guest.id)
    if (!newGuests.length) return guests
    const result = await apiRequest<{ guests: GuestListEntry[] }>(
      `/api/weddings/${wedding.id}/guest-list`,
      {
        method: 'POST',
        token: accessToken,
        body: {
          guests: newGuests.map((guest) => ({
            fullName: guest.fullName.trim(),
            email: guest.email.trim(),
            tableName: guest.tableName.trim(),
          })),
        },
      },
    )
    let responseIndex = 0
    const updated = guests.map((guest) => {
      if (guest.id) return guest
      const saved = result.guests[responseIndex++]
      return {
        ...guest,
        id: saved.id,
        tableId: saved.table_id,
        tableName: guest.tableName || saved.table_name,
      }
    })
    setGuests(updated)
    return updated
  }

  const addGuest = () => {
    if (!fullName.trim()) {
      setError('Saisissez le nom de l’invité.')
      return
    }
    setGuests((current) => [
      ...current,
      { id: null, fullName: fullName.trim(), email: email.trim(), tableName: '', tableId: null },
    ])
    setFullName('')
    setEmail('')
    setError('')
  }

  const updateGuest = (index: number, key: 'fullName' | 'email', value: string) => {
    setGuests((current) => current.map((guest, itemIndex) =>
      itemIndex === index ? { ...guest, [key]: value } : guest,
    ))
  }

  const removeGuest = (index: number) => {
    setGuests((current) => current.filter((_guest, itemIndex) => itemIndex !== index))
  }

  const createTable = async () => {
    const name = tableName.trim()
    const capacity = tableCapacity.trim() ? Number(tableCapacity) : null
    if (!name) {
      setError('Saisissez le nom de la table.')
      return
    }
    if (capacity !== null && (!Number.isSafeInteger(capacity) || capacity < 1)) {
      setError('La capacité doit être un nombre positif.')
      return
    }
    setSaving(true)
    setError('')
    try {
      const result = await apiRequest<{ table: WeddingTable }>(
        `/api/weddings/${wedding.id}/tables`,
        { method: 'POST', token: accessToken, body: { name, capacity } },
      )
      setTables((current) => [...current, result.table])
      setTableName('')
      setTableCapacity('')
    } catch (requestError) {
      setError(errorMessage(requestError))
    } finally {
      setSaving(false)
    }
  }

  const assignTable = async (guest: GuestDraft, table: WeddingTable | null) => {
    if (!guest.id) return
    setSaving(true)
    setError('')
    try {
      await apiRequest(`/api/weddings/${wedding.id}/guests/${guest.id}/table`, {
        method: 'PUT',
        token: accessToken,
        body: { tableId: table?.id ?? null },
      })
      setGuests((current) => current.map((item) =>
        item.id === guest.id
          ? { ...item, tableId: table?.id ?? null, tableName: table?.name ?? '' }
          : item,
      ))
    } catch (requestError) {
      setError(errorMessage(requestError))
    } finally {
      setSaving(false)
    }
  }

  const advance = async () => {
    Keyboard.dismiss()
    setSaving(true)
    setError('')
    setNotice('')
    try {
      if (step === 0) {
        if (invitationMode === 'choice') {
          throw new Error('Choisissez comment préparer votre faire-part.')
        }
        if (invitationMode === 'upload') {
          setStep(1)
          setSaving(false)
          return
        }
        if (invitationMode === 'request') {
          setStep(1)
          setSaving(false)
          return
        }
      }
      if (step === 1 && invitationMode === 'upload' && !uploadedInvitationUrl) {
        throw new Error('Téléversez votre invitation avant de continuer.')
      }
      if (step === 1 && invitationMode === 'upload') {
        onManageInvitations()
        setSaving(false)
        return
      }
      if (step === 1 && invitationMode === 'request') {
        throw new Error('Envoyez la demande à l’Admin avec le bouton dédié.')
      }
      if (step === 1 && !document.photoPath) {
        throw new Error('Ajoutez la photo réelle des mariés avant de continuer.')
      }
      if (step === 2) {
        if (!document.brideName.trim() || !document.groomName.trim()) {
          throw new Error('Saisissez les prénoms exacts de la mariée et du marié.')
        }
        if (!document.eventDate) {
          throw new Error('Sélectionnez la date exacte du mariage.')
        }
      }
      if (step === 3) {
        await persistNewGuests()
        const tableResult = await apiRequest<{ tables: WeddingTable[] }>(
          `/api/weddings/${wedding.id}/tables`,
          { token: accessToken },
        )
        setTables(tableResult.tables)
      }
      if (step === 5) {
        await saveProject(5, true)
        onManageInvitations()
        return
      }
      await saveProject(step + 1)
      setStep((current) => current + 1)
    } catch (requestError) {
      setError(errorMessage(requestError))
    } finally {
      setSaving(false)
    }
  }

  const goBack = () => {
    Keyboard.dismiss()
    if (step === 0) onBack()
    else if (step === 1 && invitationMode !== 'template') {
      setInvitationMode('choice')
      setStep(0)
    }
    else setStep((current) => Math.max(0, current - 1))
  }

  const changeDate = (value: string) => {
    setDocument((current) => ({
      ...current,
      eventDate: value,
      dateLabel: isIsoDate(value) ? formatDateLabel(value) : current.dateLabel,
    }))
  }

  const previewDocument = useDeferredValue(document)
  const templateTextLayers = useMemo(
    () => getInvitationTemplateTextLayers(currentTemplate?.svg ?? '', currentTemplate?.layerBindings),
    [currentTemplate],
  )
  const editableFields = useMemo(
    () => [...new Set(templateTextLayers.flatMap((layer) => layer.fields))],
    [templateTextLayers],
  )
  const activeField = editableFields.find((field) => field === activeInvitationField) ?? editableFields[0]
  const activeLayer = templateTextLayers.find((layer) => layer.id === activeInvitationLayerId)
    ?? templateTextLayers.find((layer) => layer.fields.includes(activeField))
    ?? templateTextLayers[0]
  useEffect(() => {
    const offset = activeLayer ? document.layerOffsets[activeLayer.id] : null
    layerDragContextRef.current = {
      layerId: activeLayer?.id ?? '',
      viewWidth: currentTemplate?.width ?? 0,
      viewHeight: currentTemplate?.height ?? 0,
      posterWidth: posterSizeRef.current.width,
      posterHeight: posterSizeRef.current.height,
      x: offset?.x ?? 0,
      y: offset?.y ?? 0,
    }
  }, [activeLayer, currentTemplate, document.layerOffsets])
  const previewSvg = useMemo(
    () => renderTemplate(currentTemplate, previewDocument),
    [currentTemplate, previewDocument],
  )
  const selectableTemplates = templates.filter((template) => template.isActive || template.slug === templateSlug)
  const newTemplates = selectableTemplates.filter((template) => template.isActive && template.isNew)
  const regularTemplates = selectableTemplates.filter((template) => !template.isNew || !template.isActive)
  const templatePageCount = Math.max(1, Math.ceil(regularTemplates.length / 6))

  const renderTemplateCard = (item: CatalogTemplate) => {
    const selected = item.slug === templateSlug
    const disabled = !item.selectable || !item.isActive
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ selected, disabled }}
        disabled={disabled}
        onPress={() => {
          if (item.slug !== templateSlug) {
            setDocument((current) => ({ ...current, layerOffsets: {} }))
            setActiveInvitationField(null)
            setActiveInvitationLayerId('')
          }
          setTemplateSlug(item.slug)
          const regularIndex = regularTemplates.findIndex((template) => template.slug === item.slug)
          if (regularIndex >= 0) setTemplatePage(Math.floor(regularIndex / 6))
        }}
        style={[styles.templateCard, selected && styles.selectedTemplate, disabled && styles.unavailableTemplate]}
      >
        <View style={[styles.templatePreview, { aspectRatio: item.width / item.height }]}>
          {item.svg ? <SvgXml xml={item.svg} width="100%" height="100%" /> : <Text style={styles.helper}>Chargement de l’aperçu…</Text>}
          {item.isActive && item.isNew ? <Text style={styles.newBadge}>NOUVEAU</Text> : null}
        </View>
        <Text numberOfLines={2} style={styles.templateName}>{item.name}</Text>
        {!item.selectable ? <Text style={styles.unavailableText}>Flyer promotionnel, non adapté au mariage</Text> : null}
        {!item.isActive ? <Text style={styles.unavailableText}>Modèle archivé</Text> : null}
      </Pressable>
    )
  }

  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={colors.primary} />
        <Text style={styles.helper}>Chargement du projet d’invitation…</Text>
      </View>
    )
  }

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" onPress={goBack} style={styles.backButton}>
          <Text style={styles.backText}>‹  Retour</Text>
        </Pressable>
        <View style={styles.headerCopy}>
          <Text style={styles.eyebrow}>FAIRE-PART DU MARIAGE</Text>
          <Text numberOfLines={1} style={styles.headerTitle}>{wedding.name}</Text>
        </View>
      </View>
      <View style={styles.progressRow}>
        {stepTitles.map((title, index) => (
          <Pressable
            key={title}
            accessibilityRole="button"
            accessibilityState={{ selected: index === step, disabled: index >= step || saving }}
            disabled={index >= step || saving}
            onPress={() => {
              Keyboard.dismiss()
              setError('')
              setNotice('')
              setStep(index)
            }}
            style={styles.progressItem}
          >
            <View style={[styles.progressDot, index <= step && styles.progressDotActive]} />
            <Text numberOfLines={1} style={[styles.progressLabel, index === step && styles.progressLabelActive]}>
              {compactLayout && index !== step ? '' : title}
            </Text>
          </Pressable>
        ))}
      </View>
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      {notice ? <Text style={styles.notice}>{notice}</Text> : null}

      {step === 0 ? (
        <ScrollView contentContainerStyle={styles.templateList} keyboardShouldPersistTaps="handled">
          <View style={styles.sectionIntro}>
            <Text style={styles.stepTitle}>Préparez votre faire-part</Text>
            <Text style={styles.helper}>Téléversez votre propre invitation, demandez sa conception à l’Admin ou choisissez un modèle disponible dans l’application.</Text>
          </View>
          <View style={styles.invitationOptionGrid}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: invitationMode === 'upload' }}
              onPress={() => setInvitationMode('upload')}
              style={[styles.invitationOption, invitationMode === 'upload' && styles.invitationOptionActive]}
            >
              <Text style={styles.optionIcon}>↑</Text>
              <Text style={styles.optionTitle}>Téléverser mon invitation</Text>
              <Text style={styles.optionDetail}>PDF, JPEG, PNG ou WebP déjà préparé</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: invitationMode === 'request' }}
              onPress={() => setInvitationMode('request')}
              style={[styles.invitationOption, invitationMode === 'request' && styles.invitationOptionActive]}
            >
              <Text style={styles.optionIcon}>✦</Text>
              <Text style={styles.optionTitle}>Demander à l’Admin</Text>
              <Text style={styles.optionDetail}>Envoyez les détails pour une conception personnalisée</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: invitationMode === 'template' }}
              onPress={() => setInvitationMode('template')}
              style={[styles.invitationOption, invitationMode === 'template' && styles.invitationOptionActive]}
            >
              <Text style={styles.optionIcon}>▦</Text>
              <Text style={styles.optionTitle}>Choisir un modèle</Text>
              <Text style={styles.optionDetail}>Personnalisez un modèle disponible dans l’application</Text>
            </Pressable>
          </View>

          {invitationMode === 'template' ? (
            <>
              <Text style={styles.cardTitle}>Modèles disponibles</Text>
              {newTemplates.length ? (
                <>
                  <Text style={styles.helper}>Nouveaux modèles</Text>
                  <View style={styles.templateGrid}>{newTemplates.map(renderTemplateCard)}</View>
                </>
              ) : null}
              <View style={styles.templateGrid}>
                {regularTemplates.slice(templatePage * 6, templatePage * 6 + 6).map(renderTemplateCard)}
              </View>
              <View style={styles.pagination}>
                <Pressable
                  accessibilityRole="button"
                  disabled={templatePage === 0}
                  onPress={() => setTemplatePage((page) => page - 1)}
                  style={[styles.pageButton, templatePage === 0 && styles.disabled]}
                >
                  <Text style={styles.secondaryText}>Précédent</Text>
                </Pressable>
                <Text style={styles.helper}>Page {templatePage + 1} sur {templatePageCount}</Text>
                <Pressable
                  accessibilityRole="button"
                  disabled={templatePage >= templatePageCount - 1}
                  onPress={() => setTemplatePage((page) => page + 1)}
                  style={[styles.pageButton, templatePage >= templatePageCount - 1 && styles.disabled]}
                >
                  <Text style={styles.secondaryText}>Suivant</Text>
                </Pressable>
              </View>
            </>
          ) : null}
        </ScrollView>
      ) : (
        <View style={styles.flowContent}>
        {step === 2 && currentTemplate ? (
          <View style={styles.liveEditorPanel}>
            <View style={styles.liveEditorHeading}>
              <View style={styles.liveEditorHeadingCopy}>
                <Text style={styles.liveEditorTitle}>Aperçu en direct</Text>
                <Text numberOfLines={1} style={styles.helper}>{currentTemplate.name}</Text>
              </View>
              <Text style={styles.liveIndicator}>EN DIRECT</Text>
            </View>
            <View style={styles.liveEditorBody}>
              <View
                {...layerPanResponder.panHandlers}
                onLayout={(event) => {
                  posterSizeRef.current = {
                    width: event.nativeEvent.layout.width,
                    height: event.nativeEvent.layout.height,
                  }
                  const context = layerDragContextRef.current
                  layerDragContextRef.current = {
                    ...context,
                    posterWidth: posterSizeRef.current.width,
                    posterHeight: posterSizeRef.current.height,
                  }
                }}
                style={[styles.livePosterWrap, { width: compactLayout ? 86 : 112 }]}
              >
                <InvitationPosterPreview
                  template={currentTemplate}
                  xml={previewSvg}
                  photoUrl={document.photoUrl}
                  photoPath={document.photoPath}
                />
              </View>
              <View style={styles.liveLayerEditor}>
                <Text style={styles.liveEditorTitle}>Calques de texte</Text>
                <Text style={styles.liveLayerHint}>Sélectionnez un champ puis faites glisser l’aperçu pour déplacer son calque.</Text>
                {templateTextLayers.length ? (
                  <ScrollView
                    style={styles.liveLayerList}
                    contentContainerStyle={styles.liveLayerListContent}
                    nestedScrollEnabled
                    keyboardShouldPersistTaps="handled"
                  >
                    {templateTextLayers.map((layer, index) => (
                      <View key={layer.id} style={styles.liveLayerRow}>
                        <Text numberOfLines={1} style={styles.liveLayerName}>
                          {layer.name || `Calque ${index + 1}`}
                        </Text>
                        <View style={styles.liveFieldChoices}>
                          {layer.fields.map((field) => (
                            <Pressable
                              key={field}
                              accessibilityRole="button"
                              accessibilityState={{ selected: activeLayer?.id === layer.id && activeField === field }}
                              onPress={() => {
                                Keyboard.dismiss()
                                setActiveInvitationField(field)
                                setActiveInvitationLayerId(layer.id)
                              }}
                              style={[styles.liveFieldChoice, activeLayer?.id === layer.id && activeField === field && styles.liveFieldChoiceActive]}
                            >
                              <Text style={[styles.liveFieldChoiceText, activeLayer?.id === layer.id && activeField === field && styles.liveFieldChoiceTextActive]}>
                                {invitationFieldLabels[field]}
                              </Text>
                            </Pressable>
                          ))}
                        </View>
                      </View>
                    ))}
                  </ScrollView>
                ) : (
                  <Text style={styles.helper}>Ce modèle ne contient pas de calque de texte lié aux informations du mariage.</Text>
                )}
                {activeField ? (
                  <View style={styles.liveFieldEditor}>
                    <Text style={styles.label}>{invitationFieldLabels[activeField]}</Text>
                    <TextInput
                      value={document[activeField]}
                      onChangeText={(value) => updateDocument(activeField, value)}
                      placeholder={invitationFieldLabels[activeField]}
                      multiline={activeField === 'address' || activeField === 'transport'}
                      style={styles.liveFieldInput}
                    />
                  </View>
                ) : null}
                {activeLayer && document.layerOffsets[activeLayer.id] ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setDocument((current) => {
                      const layerOffsets = { ...current.layerOffsets }
                      delete layerOffsets[activeLayer.id]
                      return { ...current, layerOffsets }
                    })}
                    style={styles.liveResetButton}
                  >
                    <Text style={styles.liveResetText}>Réinitialiser la position</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          </View>
        ) : null}
        <ScrollView style={styles.flowScroll} contentContainerStyle={styles.content} keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled">
          {step === 1 ? (
            invitationMode === 'upload' ? (
              <View style={styles.card}>
                <Text style={styles.stepTitle}>Téléversez votre invitation</Text>
                <Text style={styles.helper}>Choisissez un PDF ou une image JPEG, PNG ou WebP contenant votre faire-part final.</Text>
                {uploadedInvitationUrl ? (
                  <View style={styles.requestStatusCard}>
                    <Text style={styles.requestStatusTitle}>Invitation téléversée</Text>
                    <Text style={styles.helper}>Elle est disponible pour l’envoi aux invités.</Text>
                  </View>
                ) : null}
                <ActionButton
                  label={saving ? 'Téléversement…' : uploadedInvitationUrl ? 'Remplacer le fichier' : 'Choisir mon invitation'}
                  onPress={() => void uploadOwnInvitation()}
                  disabled={saving}
                />
              </View>
            ) : invitationMode === 'request' ? (
              <View style={styles.card}>
                <Text style={styles.stepTitle}>Détails pour l’Admin</Text>
                <Text style={styles.helper}>Renseignez toutes les informations possibles. La demande sera visible dans le module Invitations de l’Admin.</Text>
                <Text style={styles.label}>Prénom de la mariée</Text>
                <TextInput value={requestDetails.brideName} onChangeText={(value) => setRequestDetails((current) => ({ ...current, brideName: value }))} style={styles.input} />
                <Text style={styles.label}>Prénom du marié</Text>
                <TextInput value={requestDetails.groomName} onChangeText={(value) => setRequestDetails((current) => ({ ...current, groomName: value }))} style={styles.input} />
                <Text style={styles.label}>Date du mariage</Text>
                <DatePickerField value={requestDetails.eventDate} onChange={(value) => setRequestDetails((current) => ({ ...current, eventDate: value }))} />
                <Text style={styles.label}>Heure</Text>
                <TimePickerField value={requestDetails.eventTime} onChange={(value) => setRequestDetails((current) => ({ ...current, eventTime: value }))} />
                <Text style={styles.label}>Lieu</Text>
                <TextInput value={requestDetails.venue} onChangeText={(value) => setRequestDetails((current) => ({ ...current, venue: value }))} style={styles.input} />
                <Text style={styles.label}>Adresse complète</Text>
                <TextInput value={requestDetails.address} onChangeText={(value) => setRequestDetails((current) => ({ ...current, address: value }))} style={styles.input} />
                <Text style={styles.label}>Couleurs souhaitées</Text>
                <TextInput value={requestDetails.colors} onChangeText={(value) => setRequestDetails((current) => ({ ...current, colors: value }))} placeholder="Ex. Bordeaux, or, ivoire" style={styles.input} />
                <Text style={styles.label}>Style souhaité</Text>
                <TextInput value={requestDetails.style} onChangeText={(value) => setRequestDetails((current) => ({ ...current, style: value }))} placeholder="Ex. élégant, traditionnel, moderne" style={styles.input} />
                <Text style={styles.label}>Message ou autres détails</Text>
                <TextInput value={requestDetails.message} onChangeText={(value) => setRequestDetails((current) => ({ ...current, message: value }))} multiline textAlignVertical="top" placeholder="Ex. ajouter le brunch, les RSVP, une devise…" style={styles.messageInput} />
                <ActionButton label={saving ? 'Envoi…' : 'Envoyer la demande à l’Admin'} onPress={() => void sendAdminRequest()} disabled={saving} />
              </View>
            ) : (
            <View style={styles.card}>
              <Text style={styles.stepTitle}>Ajoutez la photo du couple</Text>
              <Text style={styles.helper}>Une photo JPEG, PNG ou WebP peut être ajoutée à l’aperçu du modèle. Taille maximale : 8 Mo.</Text>
              {document.photoUrl ? (
                <Image source={{ uri: document.photoUrl }} resizeMode="cover" style={styles.photoPreview} />
              ) : null}
              <ActionButton
                label={saving ? 'Téléversement…' : document.photoUrl ? 'Remplacer la photo' : 'Choisir une photo'}
                onPress={() => void pickPhoto()}
                disabled={saving}
              />
              {document.photoUrl ? (
                <Pressable
                  accessibilityRole="button"
                  disabled={saving}
                  onPress={() => void removePhoto()}
                  style={styles.removePhotoButton}
                >
                  <Text style={styles.removePhotoText}>Supprimer l’ancienne photo</Text>
                </Pressable>
              ) : null}
            </View>
            )
          ) : null}

          {step === 2 ? (
            <View style={styles.card}>
              <Text style={styles.stepTitle}>Personnalisez les informations</Text>
              <Text style={styles.label}>Prénom de la mariée</Text>
              <TextInput value={document.brideName} onChangeText={(value) => updateDocument('brideName', value)} style={styles.input} />
              <Text style={styles.label}>Prénom du marié</Text>
              <TextInput value={document.groomName} onChangeText={(value) => updateDocument('groomName', value)} style={styles.input} />
                <Text style={styles.label}>Date du mariage</Text>
                <DatePickerField value={document.eventDate} onChange={changeDate} />
              <Text style={styles.label}>Date affichée sur l’invitation</Text>
              <TextInput value={document.dateLabel} onChangeText={(value) => updateDocument('dateLabel', value)} style={styles.input} />
                <Text style={styles.label}>Heure du mariage</Text>
                <TimePickerField
                  value={document.eventTime}
                  onChange={(value) => updateDocument('eventTime', value.replace(':', ' h '))}
                />
              <Text style={styles.label}>Lieu</Text>
              <TextInput value={document.venue} onChangeText={(value) => updateDocument('venue', value)} style={styles.input} />
              <Text style={styles.label}>Adresse</Text>
              <TextInput value={document.address} onChangeText={(value) => updateDocument('address', value)} style={styles.input} />
              <Text style={styles.label}>Code vestimentaire</Text>
              <TextInput
                value={document.dressCode}
                onChangeText={(value) => updateDocument('dressCode', value)}
                placeholder="Ex. tenue de soirée, couleurs..."
                style={styles.input}
              />
              <Text style={styles.label}>Moyen de transport et consignes</Text>
              <TextInput
                value={document.transport}
                onChangeText={(value) => updateDocument('transport', value)}
                placeholder="Ex. navette, parking, covoiturage..."
                style={[styles.input, styles.multilineInput]}
                multiline
                maxLength={300}
              />
              <Text style={styles.label}>Contact RSVP</Text>
              <TextInput value={document.rsvpContact} onChangeText={(value) => updateDocument('rsvpContact', value)} style={styles.input} />
            </View>
          ) : null}

          {step === 3 ? (
            <View style={styles.card}>
              <Text style={styles.stepTitle}>Créez la liste des invités</Text>
              <Text style={styles.helper}>Importez un PDF avec du texte sélectionnable, puis vérifiez les noms et adresses avant de continuer.</Text>
              <ActionButton label={saving ? 'Lecture du PDF…' : 'Importer un fichier PDF'} onPress={() => void importPdf()} disabled={saving} />
              <Text style={styles.orLabel}>OU AJOUTEZ MANUELLEMENT</Text>
              <TextInput value={fullName} onChangeText={setFullName} placeholder="Nom complet" style={styles.input} />
              <TextInput
                value={email}
                onChangeText={setEmail}
                placeholder="Adresse e-mail (facultative ici)"
                autoCapitalize="none"
                keyboardType="email-address"
                style={styles.input}
              />
              <ActionButton label="Ajouter à la liste" onPress={addGuest} disabled={saving} />
              <View style={styles.guestList}>
                {guests.map((guest, index) => (
                  <View key={guest.id ?? `draft-${index}`} style={styles.guestRow}>
                    {guest.id ? (
                      <View style={styles.guestInfo}>
                        <Text style={styles.cardTitle}>{guest.fullName}</Text>
                        <Text style={styles.helper}>{guest.email || 'E-mail à ajouter avant l’envoi'}</Text>
                      </View>
                    ) : (
                      <View style={styles.guestInputs}>
                        <TextInput value={guest.fullName} onChangeText={(value) => updateGuest(index, 'fullName', value)} style={styles.input} />
                        <TextInput value={guest.email} onChangeText={(value) => updateGuest(index, 'email', value)} placeholder="E-mail (facultatif)" autoCapitalize="none" style={styles.input} />
                      </View>
                    )}
                    {guest.id ? (
                      <Text style={styles.helper}>Enregistré</Text>
                    ) : (
                      <Pressable accessibilityRole="button" onPress={() => removeGuest(index)} style={styles.removeButton}>
                        <Text style={styles.removeText}>Retirer</Text>
                      </Pressable>
                    )}
                  </View>
                ))}
                {!guests.length ? <Text style={styles.helper}>Aucun invité ajouté.</Text> : null}
              </View>
            </View>
          ) : null}

          {step === 4 ? (
            <>
              <View style={styles.card}>
                <Text style={styles.stepTitle}>Organisez les tables</Text>
                <Text style={styles.helper}>Créez des tables avec un nom libre et, si nécessaire, une capacité maximale.</Text>
                <TextInput value={tableName} onChangeText={setTableName} placeholder="Nom de la table (ex. Famille)" style={styles.input} />
                <TextInput value={tableCapacity} onChangeText={setTableCapacity} placeholder="Capacité (facultative)" keyboardType="number-pad" style={styles.input} />
                <ActionButton label={saving ? 'Enregistrement…' : 'Créer la table'} onPress={() => void createTable()} disabled={saving} />
                {tables.map((table) => (
                  <View key={table.id} style={styles.tableRow}>
                    <Text style={styles.cardTitle}>{table.name}</Text>
                    <Text style={styles.helper}>{table.capacity ? `${table.capacity} places maximum` : 'Capacité libre'}</Text>
                  </View>
                ))}
              </View>
              <View style={styles.card}>
                <Text style={styles.cardTitle}>Attribuer une table</Text>
                {guests.map((guest) => (
                  <View key={guest.id ?? guest.fullName} style={styles.assignRow}>
                    <Text style={styles.guestName}>{guest.fullName}</Text>
                    <View style={styles.tableChoices}>
                      <ChoiceButton label="Aucune" active={!guest.tableId} onPress={() => void assignTable(guest, null)} />
                      {tables.map((table) => (
                        <ChoiceButton key={table.id} label={table.name} active={guest.tableId === table.id} onPress={() => void assignTable(guest, table)} />
                      ))}
                    </View>
                  </View>
                ))}
                {!guests.length ? <Text style={styles.helper}>Ajoutez des invités avant de les placer aux tables.</Text> : null}
              </View>
            </>
          ) : null}

          {step === 5 ? (
            <View style={styles.card}>
              <Text style={styles.stepTitle}>Prévisualisez votre invitation</Text>
              <Text style={styles.helper}>Vérifiez le modèle et les informations. Revenez aux étapes précédentes pour corriger ce qui doit l’être.</Text>
              {currentTemplate ? (
                <InvitationPosterPreview
                  template={currentTemplate}
                  xml={previewSvg}
                  photoUrl={document.photoUrl}
                  photoPath={document.photoPath}
                />
              ) : (
                <Text accessibilityRole="alert" style={styles.error}>Le modèle de cette invitation n’est plus disponible.</Text>
              )}
              <View style={styles.summary}>
                <Text style={styles.cardTitle}>{document.brideName} & {document.groomName}</Text>
                <Text style={styles.helper}>{document.dateLabel || document.eventDate} · {document.eventTime}</Text>
                <Text style={styles.helper}>{document.venue}{document.address ? ` · ${document.address}` : ''}</Text>
                <Text style={styles.helper}>{guests.length} invité(s) · {tables.length} table(s)</Text>
              </View>
            </View>
          ) : null}
        </ScrollView>
        </View>
      )}

      <View style={styles.actions}>
        {step > 0 ? (
          <Pressable accessibilityRole="button" disabled={saving} onPress={goBack} style={styles.secondaryButton}>
            <Text style={styles.secondaryText}>Précédent</Text>
          </Pressable>
        ) : null}
        <ActionButton
          label={
            saving
              ? 'Enregistrement…'
              : step === 5
                ? 'Finaliser et gérer les invitations'
                : invitationMode === 'upload' && step === 1
                  ? (uploadedInvitationUrl ? 'Utiliser cette invitation' : 'Téléversement requis')
                  : invitationMode === 'request' && step === 1
                    ? 'Demande envoyée ci-dessus'
                    : 'Continuer'
          }
          onPress={() => void advance()}
          disabled={
            saving
            || (invitationMode === 'template' && !currentTemplate?.selectable)
            || (invitationMode === 'upload' && step === 1 && !uploadedInvitationUrl)
            || (invitationMode === 'request' && step === 1)
          }
          style={styles.footerPrimary}
        />
      </View>
    </View>
  )
}

function InvitationPosterPreview({
  template,
  xml,
  photoUrl,
  photoPath,
}: {
  template: InvitationTemplateAsset
  xml: string
  photoUrl: string
  photoPath: string
}) {
  const photoBox = getEmbeddedPhotoBox(template)
  return (
    <View style={[styles.posterFrame, { aspectRatio: template.width / template.height }]}>
      <SvgXml xml={xml} width="100%" height="100%" />
      {photoUrl && photoBox ? (
        <Image
          key={photoPath}
          source={{ uri: photoUrl }}
          resizeMode="cover"
          style={[
            styles.posterPhoto,
            {
              top: `${photoBox.top}%`,
              left: `${photoBox.left}%`,
              width: `${photoBox.width}%`,
              height: `${photoBox.height}%`,
            },
          ]}
        />
      ) : null}
    </View>
  )
}

function ChoiceButton({
  label,
  active,
  onPress,
}: {
  label: string
  active: boolean
  onPress: () => void
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={[styles.choice, active && styles.choiceActive]}>
      <Text style={[styles.choiceText, active && styles.choiceTextActive]}>{label}</Text>
    </Pressable>
  )
}

function ActionButton({
  label,
  onPress,
  disabled,
  style,
}: {
  label: string
  onPress: () => void
  disabled: boolean
  style?: import('react-native').StyleProp<import('react-native').ViewStyle>
}) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[styles.primaryButton, disabled && styles.disabled, style]}>
      <Text style={styles.primaryButtonText}>{label}</Text>
    </Pressable>
  )
}

function toGuestDraft(guest: GuestListEntry): GuestDraft {
  return {
    id: guest.id,
    fullName: guest.full_name,
    email: guest.email ?? '',
    tableName: guest.table_name,
    tableId: guest.table_id,
  }
}

function renderTemplate(template: CatalogTemplate | undefined, document: InvitationProjectDocument): string {
  if (!template) return ''
  const date = document.eventDate ? new Date(`${document.eventDate}T12:00:00`) : null
  const replacements: Record<string, string> = {
    bride: document.brideName || 'Prénom',
    groom: document.groomName || 'Prénom',
    eventDate: document.dateLabel || document.eventDate,
    eventTime: document.eventTime,
    venue: document.venue,
    address: document.address,
    rsvpContact: document.rsvpContact,
    dressCode: document.dressCode,
    transport: document.transport,
    weekday: date && !Number.isNaN(date.getTime()) ? date.toLocaleDateString(getRuntimeLocale(), { weekday: 'long' }) : '',
    day: date && !Number.isNaN(date.getTime()) ? String(date.getDate()) : '',
    month: date && !Number.isNaN(date.getTime()) ? date.toLocaleDateString(getRuntimeLocale(), { month: 'long' }) : '',
    year: date && !Number.isNaN(date.getTime()) ? String(date.getFullYear()) : '',
  }
  const fieldValues: Record<InvitationEditableField, string> = {
    brideName: document.brideName || 'Prénom',
    groomName: document.groomName || 'Prénom',
    dateLabel: document.dateLabel || document.eventDate,
    eventTime: document.eventTime,
    venue: document.venue,
    address: document.address,
    rsvpContact: document.rsvpContact,
    dressCode: document.dressCode,
    transport: document.transport,
  }
  const svgWithoutEmbeddedPhoto = template.svg
    .replace(/<image\b[^>]*\/>/gi, '')
    .replace(/<image\b[^>]*>[\s\S]*?<\/image>/gi, '')
  const boundSvg = applyInvitationTemplateLayerBindings(
    svgWithoutEmbeddedPhoto,
    template.layerBindings,
    fieldValues,
  )
  const rendered = boundSvg.replace(
    /\{\{([a-zA-Z]+)\}\}/g,
    (_token, field: string) => escapeXml(replacements[field] ?? ''),
  )
  return applyInvitationTemplateLayerOffsets(rendered, document.layerOffsets)
}

function withCacheBust(url: string, photoPath: string): string {
  if (!url) return url
  const separator = url.includes('?') ? '&' : '?'
  return `${url}${separator}wednora_photo=${encodeURIComponent(photoPath)}`
}

function getEmbeddedPhotoBox(template: InvitationTemplateAsset): {
  top: number
  left: number
  width: number
  height: number
} | null {
  const viewBoxMatch = /viewBox=["']([^"']+)["']/i.exec(template.svg)
  const imageMatch = /<image\b([^>]*)>/i.exec(template.svg)
  if (!viewBoxMatch || !imageMatch) return null

  const viewBoxValues = viewBoxMatch[1].trim().split(/[\s,]+/).map(Number)
  if (viewBoxValues.length !== 4 || viewBoxValues.some((value) => !Number.isFinite(value))) return null

  const attributes = imageMatch[1]
  const readAttribute = (name: string): number | null => {
    const match = new RegExp(`(?:^|\\s)${name}=["']([^"']+)["']`, 'i').exec(attributes)
    return match ? Number(match[1]) : null
  }

  const x = readAttribute('x') ?? 0
  const y = readAttribute('y') ?? 0
  const width = readAttribute('width') ?? viewBoxValues[2]
  const height = readAttribute('height') ?? viewBoxValues[3]
  const [_minX, _minY, viewWidth, viewHeight] = viewBoxValues

  return {
    left: (x / viewWidth) * 100,
    top: (y / viewHeight) * 100,
    width: (width / viewWidth) * 100,
    height: (height / viewHeight) * 100,
  }
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T12:00:00`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

function formatDateLabel(value: string): string {
  const date = new Date(`${value}T12:00:00`)
  return date.toLocaleDateString(getRuntimeLocale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Une erreur inattendue est survenue.'
}

const styles = createThemedStyles(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 10, minHeight: 68, backgroundColor: colors.white, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.outlineSoft },
  backButton: { minHeight: 42, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 21, backgroundColor: colors.surface },
  backText: { color: colors.primary, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 12 },
  headerCopy: { flex: 1, gap: 2 },
  eyebrow: { color: colors.primary, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 8, letterSpacing: 1.4 },
  headerTitle: { color: colors.ink, fontFamily: 'PlayfairDisplay_600SemiBold', fontSize: 18 },
  progressRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 12, paddingVertical: 12, gap: 4, backgroundColor: colors.white },
  progressItem: { flex: 1, alignItems: 'center', gap: 5 },
  progressDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.outlineSoft },
  progressDotActive: { backgroundColor: colors.primary },
  progressLabel: { color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 9, minHeight: 12 },
  progressLabelActive: { color: colors.primary, fontFamily: 'PlusJakartaSans_600SemiBold' },
  error: { marginHorizontal: 14, marginBottom: 8, backgroundColor: '#FCE8E5', borderRadius: 12, padding: 10, color: '#A22F22', fontFamily: 'PlusJakartaSans_500Medium', fontSize: 10 },
  notice: { marginHorizontal: 14, marginBottom: 8, backgroundColor: colors.sageLight, borderRadius: 12, padding: 10, color: colors.sage, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 10 },
  templateList: { padding: 16, paddingBottom: 28, gap: 14 },
  sectionIntro: { gap: 5, marginBottom: 5 },
  templateGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  invitationOptionGrid: { gap: 10 },
  invitationOption: { minHeight: 110, borderRadius: 20, borderWidth: 1, borderColor: colors.outlineSoft, backgroundColor: colors.white, padding: 16, gap: 6 },
  invitationOptionActive: { borderWidth: 2, borderColor: colors.primary, backgroundColor: '#FFF7F2' },
  optionIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.roseLight, color: colors.primary, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 16, textAlign: 'center', textAlignVertical: 'center', overflow: 'hidden' },
  optionTitle: { color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 13 },
  optionDetail: { color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 11, lineHeight: 16 },
  requestStatusCard: { borderRadius: 16, backgroundColor: colors.sageLight, padding: 14, gap: 4 },
  requestStatusTitle: { color: colors.sage, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 12 },
  messageInput: { minHeight: 120, borderRadius: 15, borderWidth: 1, borderColor: colors.outlineSoft, backgroundColor: colors.white, padding: 12, color: colors.ink, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 13 },
  pagination: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 4 },
  pageButton: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 11, borderRadius: 18, backgroundColor: colors.surfaceHigh },
  templateCard: { width: '48%', backgroundColor: colors.white, borderRadius: 19, borderWidth: 1, borderColor: colors.outlineSoft, padding: 9, gap: 8, overflow: 'hidden' },
  selectedTemplate: { borderWidth: 2, borderColor: colors.primary },
  unavailableTemplate: { opacity: 0.6 },
  templatePreview: { width: '100%', backgroundColor: colors.surface, borderRadius: 10, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  newBadge: { position: 'absolute', top: 6, right: 6, borderRadius: 10, overflow: 'hidden', paddingHorizontal: 7, paddingVertical: 4, backgroundColor: colors.primary, color: colors.white, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 7, letterSpacing: 0.5 },
  templateName: { minHeight: 32, color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 11, lineHeight: 15 },
  unavailableText: { color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 10, lineHeight: 14 },
  content: { width: '100%', maxWidth: 940, alignSelf: 'center', padding: 16, paddingBottom: 40, gap: 14 },
  flowContent: { flex: 1 },
  flowScroll: { flex: 1 },
  liveEditorPanel: { marginHorizontal: 14, marginTop: 12, padding: 10, borderRadius: 18, borderWidth: 1, borderColor: colors.outlineSoft, backgroundColor: colors.white, gap: 8 },
  liveEditorHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  liveEditorHeadingCopy: { flex: 1, minWidth: 0 },
  liveEditorTitle: { color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 11 },
  liveIndicator: { overflow: 'hidden', borderRadius: 10, paddingHorizontal: 7, paddingVertical: 4, color: colors.sage, backgroundColor: colors.sageLight, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 7, letterSpacing: 0.6 },
  liveEditorBody: { flexDirection: 'row', alignItems: 'stretch', gap: 10 },
  livePosterWrap: { flexShrink: 0, alignItems: 'center', justifyContent: 'center' },
  liveLayerEditor: { flex: 1, minWidth: 0, gap: 5 },
  liveLayerHint: { color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 8, lineHeight: 12 },
  liveLayerList: { flex: 1, minHeight: 52, maxHeight: 118 },
  liveLayerListContent: { gap: 6, paddingBottom: 3 },
  liveLayerRow: { gap: 3 },
  liveLayerName: { color: colors.muted, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 9 },
  liveFieldChoices: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  liveFieldChoice: { borderRadius: 12, borderWidth: 1, borderColor: colors.outlineSoft, backgroundColor: colors.surface, paddingHorizontal: 8, paddingVertical: 5 },
  liveFieldChoiceActive: { borderColor: colors.primary, backgroundColor: colors.roseLight },
  liveFieldChoiceText: { color: colors.muted, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 8 },
  liveFieldChoiceTextActive: { color: colors.primary, fontFamily: 'PlusJakartaSans_600SemiBold' },
  liveFieldEditor: { gap: 3 },
  liveFieldInput: { minHeight: 38, maxHeight: 62, borderRadius: 11, borderWidth: 1, borderColor: colors.primary, backgroundColor: colors.white, paddingHorizontal: 10, paddingVertical: 7, color: colors.ink, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 11, textAlignVertical: 'top' },
  liveResetButton: { alignSelf: 'flex-start', paddingVertical: 3 },
  liveResetText: { color: colors.primary, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 8 },
  card: { backgroundColor: colors.white, borderRadius: 22, borderWidth: 1, borderColor: colors.outlineSoft, padding: 16, gap: 12 },
  stepTitle: { color: colors.ink, fontFamily: 'PlayfairDisplay_600SemiBold', fontSize: 23, lineHeight: 30 },
  helper: { color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 12, lineHeight: 18 },
  label: { color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 12, marginTop: 3 },
  input: { minHeight: 50, borderRadius: 15, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.outlineSoft, paddingHorizontal: 14, paddingVertical: 10, color: colors.ink, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 14 },
  multilineInput: { minHeight: 78, textAlignVertical: 'top' },
  photoPreview: { width: '100%', height: 220, borderRadius: 16, backgroundColor: colors.surfaceHigh },
  removePhotoButton: { minHeight: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 21, backgroundColor: '#FCE8E5', paddingHorizontal: 14 },
  removePhotoText: { color: '#A22F22', fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 11 },
  primaryButton: { minHeight: 48, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 15, borderRadius: 24, backgroundColor: colors.primary },
  primaryButtonText: { color: colors.white, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 12, textAlign: 'center' },
  disabled: { opacity: 0.5 },
  orLabel: { color: colors.muted, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 8, letterSpacing: 1, textAlign: 'center', marginVertical: 3 },
  guestList: { gap: 7, marginTop: 4 },
  guestRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 7, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.outlineSoft },
  guestInfo: { flex: 1, gap: 3 },
  guestInputs: { flex: 1, gap: 6 },
  cardTitle: { color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 11 },
  removeButton: { paddingHorizontal: 7, paddingVertical: 6 },
  removeText: { color: '#A22F22', fontFamily: 'PlusJakartaSans_500Medium', fontSize: 9 },
  tableRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 7, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.outlineSoft },
  assignRow: { gap: 7, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.outlineSoft },
  guestName: { color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 10 },
  tableChoices: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  choice: { borderRadius: 15, borderWidth: 1, borderColor: colors.outlineSoft, backgroundColor: colors.white, paddingHorizontal: 9, paddingVertical: 6 },
  choiceActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  choiceText: { color: colors.muted, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 8 },
  choiceTextActive: { color: colors.white },
  posterFrame: { width: '100%', overflow: 'hidden', backgroundColor: colors.white, borderRadius: 14, borderWidth: 1, borderColor: colors.outlineSoft, alignSelf: 'center' },
  posterPhoto: { position: 'absolute', resizeMode: 'cover' },
  summary: { gap: 4, padding: 10, borderRadius: 12, backgroundColor: colors.white },
  actions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 9, paddingHorizontal: 15, paddingTop: 10, paddingBottom: Platform.OS === 'android' ? 40 : 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.outlineSoft, backgroundColor: colors.white },
  footerPrimary: { flex: 1 },
  secondaryButton: { minHeight: 46, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 23, backgroundColor: colors.surfaceHigh },
  secondaryText: { color: colors.muted, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 11 },
}));
