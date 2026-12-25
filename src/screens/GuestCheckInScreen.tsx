import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ActivityIndicator,
  AppState,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native'
import {
  CameraView,
  useCameraPermissions,
  type BarcodeScanningResult,
} from 'expo-camera'
import { Ionicons } from '@expo/vector-icons'
import { LocalizedText as Text } from '../components/LocalizedText'
import { apiRequest } from '../lib/api'
import { getRuntimeLocale } from '../i18n'
import { colors, createThemedStyles } from '../theme'

type CheckInEntry = {
  id: string
  guestId: string
  fullName: string
  tableNumber: number | null
  tableName: string
  attending: boolean | null
  brunchAttending: boolean
  mealChoice: string | null
  dietaryNotes: string
  invitationActive: boolean
  checkedInAt: string | null
  seatedAt: string | null
  beverages: Array<{ name: string; quantity: number }>
}

type CheckInTab = 'scan' | 'arrivals'
type CheckInResult = {
  entry: CheckInEntry
  outcome: 'checked_in' | 'already_checked_in' | 'declined'
}

function extractTicketToken(value: string): string | null {
  try {
    const url = new URL(value)
    const match = url.pathname.match(/\/(?:api\/)?door\/tickets\/([^/]+)\/?$/)
    if (match?.[1]) return decodeURIComponent(match[1])
  } catch {
    const tokenPattern = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}\.[\w-]+$/i
    if (tokenPattern.test(value.trim())) return value.trim()
  }
  return null
}

export default function GuestCheckInScreen({
  weddingId,
  accessToken,
  canEdit,
}: {
  weddingId: string
  accessToken: string
  canEdit: boolean
}) {
  const [permission, requestPermission] = useCameraPermissions()
  const [tab, setTab] = useState<CheckInTab>('scan')
  const [entries, setEntries] = useState<CheckInEntry[]>([])
  const [lastScanned, setLastScanned] = useState<CheckInEntry | null>(null)
  const [loading, setLoading] = useState(true)
  const [scanning, setScanning] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busyGuestId, setBusyGuestId] = useState('')
  const [manualCode, setManualCode] = useState('')
  const [submittingCode, setSubmittingCode] = useState(false)
  const scanInFlight = useRef(false)
  const refreshInFlight = useRef(false)
  const activeRef = useRef(true)
  const resumeScanTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const loadEntries = useCallback(async (silent = false) => {
    if (refreshInFlight.current) return
    refreshInFlight.current = true
    if (!silent) setLoading(true)
    try {
      const result = await apiRequest<{ entries: CheckInEntry[] }>(
        `/api/weddings/${weddingId}/check-in`,
        { token: accessToken },
      )
      if (activeRef.current) {
        setEntries(result.entries)
        setLastScanned((current) => current
          ? result.entries.find((entry) => entry.guestId === current.guestId) ?? current
          : null)
        setError('')
      }
    } catch (requestError) {
      if (activeRef.current) setError(errorMessage(requestError))
    } finally {
      refreshInFlight.current = false
      if (!silent && activeRef.current) setLoading(false)
    }
  }, [accessToken, weddingId])

  useEffect(() => {
    activeRef.current = true
    void loadEntries()
    const interval = setInterval(() => {
      if (AppState.currentState === 'active') void loadEntries(true)
    }, 5_000)
    const appStateSubscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void loadEntries(true)
    })
    return () => {
      activeRef.current = false
      clearInterval(interval)
      if (resumeScanTimer.current) clearTimeout(resumeScanTimer.current)
      appStateSubscription.remove()
    }
  }, [loadEntries])

  const showCheckInResult = (result: CheckInResult) => {
    setLastScanned(result.entry)
    setEntries((current) => {
      const exists = current.some((entry) => entry.guestId === result.entry.guestId)
      const updated = exists
        ? current.map((entry) => entry.guestId === result.entry.guestId ? result.entry : entry)
        : [result.entry, ...current]
      return updated.sort((left, right) => {
        if (left.checkedInAt && right.checkedInAt) {
          return right.checkedInAt.localeCompare(left.checkedInAt)
        }
        if (left.checkedInAt) return -1
        if (right.checkedInAt) return 1
        return left.fullName.localeCompare(right.fullName)
      })
    })
    setNotice(result.outcome === 'declined'
      ? 'Invitation déclinée : aucune arrivée n’a été enregistrée.'
      : result.outcome === 'already_checked_in'
        ? `Déjà enregistré à ${formatTime(result.entry.checkedInAt)}.`
        : 'Arrivée enregistrée. Le suivi des invités a été actualisé.')
  }

  const scanTicket = async ({ data }: BarcodeScanningResult) => {
    if (scanInFlight.current) return
    scanInFlight.current = true
    setScanning(false)
    setError('')
    setNotice('')
    const ticketToken = extractTicketToken(data)
    if (!ticketToken) {
      setError('Ce QR code ne correspond pas à un billet Wednora.')
      scanInFlight.current = false
      resumeScanTimer.current = setTimeout(() => {
        if (activeRef.current) setScanning(true)
      }, 1800)
      return
    }

    try {
      const result = await apiRequest<CheckInResult>(`/api/weddings/${weddingId}/check-in/scan`, {
        method: 'POST',
        token: accessToken,
        body: { ticketToken },
      })
      if (activeRef.current) showCheckInResult(result)
    } catch (requestError) {
      if (activeRef.current) setError(errorMessage(requestError))
    } finally {
      scanInFlight.current = false
      resumeScanTimer.current = setTimeout(() => {
        if (activeRef.current) setScanning(true)
      }, 1500)
    }
  }

  const resumeScanning = () => {
    if (resumeScanTimer.current) clearTimeout(resumeScanTimer.current)
    resumeScanTimer.current = setTimeout(() => {
      if (activeRef.current) setScanning(true)
    }, 1500)
  }

  const submitManualCode = async () => {
    const code = manualCode.replace(/[\s-]/g, '').toUpperCase()
    if (!code || submittingCode) return
    setScanning(false)
    if (resumeScanTimer.current) clearTimeout(resumeScanTimer.current)
    setSubmittingCode(true)
    setError('')
    setNotice('')
    try {
      const result = await apiRequest<CheckInResult>(`/api/weddings/${weddingId}/check-in/code`, {
        method: 'POST',
        token: accessToken,
        body: { code },
      })
      if (activeRef.current) {
        setManualCode('')
        showCheckInResult(result)
      }
    } catch (requestError) {
      if (activeRef.current) setError(errorMessage(requestError))
    } finally {
      if (activeRef.current) {
        setSubmittingCode(false)
        resumeScanning()
      }
    }
  }

  const updateSeating = async (entry: CheckInEntry) => {
    setBusyGuestId(entry.guestId)
    setError('')
    setNotice('')
    try {
      const result = await apiRequest<{ entry: CheckInEntry }>(
        `/api/weddings/${weddingId}/check-in/${entry.guestId}/seating`,
        {
          method: 'PATCH',
          token: accessToken,
          body: { seated: !entry.seatedAt },
        },
      )
      if (activeRef.current) {
        setEntries((current) => current.map((item) =>
          item.guestId === entry.guestId ? result.entry : item,
        ))
        setLastScanned((current) => current?.guestId === entry.guestId ? result.entry : current)
      }
    } catch (requestError) {
      if (activeRef.current) setError(errorMessage(requestError))
    } finally {
      if (activeRef.current) setBusyGuestId('')
    }
  }

  const tableLabel = (entry: CheckInEntry) => entry.tableName
    || (entry.tableNumber ? `Table ${entry.tableNumber}` : 'À placer')
  const arrivedCount = entries.filter((entry) => entry.checkedInAt).length
  const declinedCount = entries.filter((entry) => entry.attending === false).length
  const mealLabel = (mealChoice: string | null) => ({
    beef: 'Bœuf',
    fish: 'Poisson',
    vegetarian: 'Végétarien',
  }[mealChoice ?? ''] ?? 'Repas non choisi')

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.heading}>
          <View style={styles.headingIcon}>
            <Ionicons name="scan-outline" size={23} color={colors.primary} />
          </View>
          <View style={styles.flexOne}>
            <Text style={styles.title}>Accueil & placement</Text>
            <Text style={styles.helper}>Scannez les billets et suivez les arrivées du mariage.</Text>
          </View>
          <Pressable
            accessibilityLabel="Actualiser les arrivées"
            accessibilityRole="button"
            onPress={() => void loadEntries()}
            style={styles.refreshButton}
          >
            <Ionicons name="refresh-outline" size={20} color={colors.primary} />
          </Pressable>
        </View>

        <View style={styles.tabs}>
          <TabButton active={tab === 'scan'} icon="scan-outline" label="Scanner" onPress={() => setTab('scan')} />
          <TabButton active={tab === 'arrivals'} icon="people-outline" label={`Invités (${entries.length})`} onPress={() => setTab('arrivals')} />
        </View>

        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        {notice ? <Text accessibilityLiveRegion="polite" style={styles.notice}>{notice}</Text> : null}

        {tab === 'scan' ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Scanner un billet invité</Text>
            {!canEdit ? (
              <Text style={styles.helper}>Accès en lecture seule : demandez l’autorisation de gérer l’accueil pour scanner des billets.</Text>
            ) : !permission ? (
              <ActivityIndicator color={colors.primary} />
            ) : permission.granted ? (
              <View style={styles.cameraFrame}>
                {scanning ? (
                  <>
                    <CameraView
                      accessibilityLabel="Caméra de scan des billets"
                      barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                      facing="back"
                      onBarcodeScanned={scanTicket}
                      style={styles.camera}
                    />
                    <View pointerEvents="none" style={styles.scanTarget}>
                      <View style={styles.scanCornerTopLeft} />
                      <View style={styles.scanCornerTopRight} />
                      <View style={styles.scanCornerBottomLeft} />
                      <View style={styles.scanCornerBottomRight} />
                    </View>
                  </>
                ) : (
                  <View style={styles.cameraBusy}>
                    <ActivityIndicator color={colors.white} />
                  </View>
                )}
              </View>
            ) : (
              <View style={styles.permissionCard}>
                <Ionicons name="camera-outline" size={30} color={colors.primary} />
                <Text style={styles.helper}>Autorisez la caméra pour scanner les QR codes des billets.</Text>
                <ActionButton label="Autoriser la caméra" onPress={() => void requestPermission()} />
              </View>
            )}
            {canEdit ? (
              <View style={styles.manualCodeSection}>
                <Text style={styles.helper}>La caméra ne fonctionne pas ? Saisissez le code sous le QR du billet.</Text>
                <View style={styles.manualCodeRow}>
                  <TextInput
                    accessibilityLabel="Code manuel du billet"
                    autoCapitalize="characters"
                    autoCorrect={false}
                    editable={!submittingCode}
                    maxLength={10}
                    onChangeText={(value) => setManualCode(value.replace(/[^a-f0-9]/gi, '').toUpperCase())}
                    placeholder="10 caractères"
                    placeholderTextColor={colors.muted}
                    style={styles.manualCodeInput}
                    value={manualCode}
                  />
                  <ActionButton
                    disabled={submittingCode || manualCode.length !== 10}
                    label={submittingCode ? 'Vérification…' : 'Valider'}
                    onPress={() => void submitManualCode()}
                  />
                </View>
              </View>
            ) : null}
            <Text style={styles.helper}>Le QR code est vérifié par le serveur. Un billet déjà scanné sera signalé sans créer une seconde arrivée.</Text>
          </View>
        ) : (
          <View style={styles.card}>
            <View style={styles.rowBetween}>
              <Text style={styles.cardTitle}>Suivi des invitations</Text>
              <Text style={styles.helper}>Actualisé toutes les 5 secondes</Text>
            </View>
            <Text style={styles.helper}>{arrivedCount} arrivée(s) · {declinedCount} invitation(s) déclinée(s)</Text>
            {loading ? <ActivityIndicator color={colors.primary} /> : null}
            {!loading && entries.length === 0 ? (
              <Text style={styles.helper}>Aucune invitation enregistrée pour le moment.</Text>
            ) : null}
            {entries.map((entry) => (
              <EntryCard
                key={entry.id}
                entry={entry}
                busy={busyGuestId === entry.guestId}
                canEdit={canEdit}
                mealLabel={mealLabel(entry.mealChoice)}
                tableLabel={tableLabel(entry)}
                onToggleSeated={() => void updateSeating(entry)}
              />
            ))}
          </View>
        )}

        {tab === 'scan' && lastScanned ? (
          <EntryCard
            entry={lastScanned}
            busy={busyGuestId === lastScanned.guestId}
            canEdit={canEdit}
            mealLabel={mealLabel(lastScanned.mealChoice)}
            tableLabel={tableLabel(lastScanned)}
            onToggleSeated={() => void updateSeating(lastScanned)}
          />
        ) : null}
      </ScrollView>
    </View>
  )
}

function EntryCard({
  entry,
  busy,
  canEdit,
  mealLabel,
  tableLabel,
  onToggleSeated,
}: {
  entry: CheckInEntry
  busy: boolean
  canEdit: boolean
  mealLabel: string
  tableLabel: string
  onToggleSeated: () => void
}) {
  return (
    <View style={styles.entryCard}>
      <View style={styles.rowBetween}>
        <View style={styles.flexOne}>
          <Text style={styles.guestName}>{entry.fullName}</Text>
          <Text style={styles.helper}>
            {entry.checkedInAt
              ? `Arrivé à ${formatTime(entry.checkedInAt)}`
              : 'Pas encore arrivé'}
            {entry.seatedAt ? ' · Installé à sa table' : ''}
          </Text>
        </View>
        <View style={[
          styles.statusPill,
          entry.invitationActive && entry.attending === false && styles.declinedPill,
          entry.invitationActive && entry.attending === true && styles.acceptedPill,
        ]}>
          <Text style={[
            styles.statusText,
            entry.invitationActive && entry.attending === false && styles.declinedText,
            entry.invitationActive && entry.attending === true && styles.acceptedText,
          ]}>
            {!entry.invitationActive
              ? 'Désactivée'
              : entry.attending === true
                ? 'Acceptée'
                : entry.attending === false ? 'Déclinée' : 'À confirmer'}
          </Text>
        </View>
      </View>
      <View style={styles.infoRow}>
        <Ionicons name="location-outline" size={16} color={colors.primary} />
        <Text style={styles.infoText}>{tableLabel}</Text>
        <Ionicons name="restaurant-outline" size={16} color={colors.primary} />
        <Text style={styles.infoText}>{mealLabel}</Text>
      </View>
      {entry.dietaryNotes ? (
        <Text style={styles.dietaryNote}>Note alimentaire : {entry.dietaryNotes}</Text>
      ) : null}
      {entry.beverages.length > 0 ? (
        <Text style={styles.helper}>
          Boissons : {entry.beverages.map((beverage) =>
            `${beverage.name}${beverage.quantity > 1 ? ` ×${beverage.quantity}` : ''}`,
          ).join(', ')}
        </Text>
      ) : (
        <Text style={styles.helper}>Aucune boisson choisie</Text>
      )}
      {canEdit && entry.checkedInAt ? (
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={onToggleSeated}
          style={[styles.seatingButton, entry.seatedAt && styles.unseatButton, busy && styles.disabled]}
        >
          {busy ? <ActivityIndicator color={entry.seatedAt ? colors.primary : colors.white} /> : (
            <Ionicons
              name={entry.seatedAt ? 'return-down-back-outline' : 'checkmark-circle-outline'}
              size={18}
              color={entry.seatedAt ? colors.primary : colors.white}
            />
          )}
          <Text style={[styles.seatingButtonText, entry.seatedAt && styles.unseatButtonText]}>
            {entry.seatedAt ? 'Annuler le placement' : 'Marquer comme placé'}
          </Text>
        </Pressable>
      ) : null}
    </View>
  )
}

function TabButton({
  active,
  icon,
  label,
  onPress,
}: {
  active: boolean
  icon: 'scan-outline' | 'people-outline'
  label: string
  onPress: () => void
}) {
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[styles.tabButton, active && styles.activeTab]}
    >
      <Ionicons name={icon} size={17} color={active ? colors.white : colors.primary} />
      <Text style={[styles.tabText, active && styles.activeTabText]}>{label}</Text>
    </Pressable>
  )
}

function ActionButton({
  label,
  onPress,
  disabled = false,
}: {
  label: string
  onPress: () => void
  disabled?: boolean
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={[styles.actionButton, disabled && styles.disabled]}
    >
      <Text style={styles.actionButtonText}>{label}</Text>
    </Pressable>
  )
}

function formatTime(value: string | null): string {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? '—'
    : date.toLocaleTimeString(getRuntimeLocale(), { hour: '2-digit', minute: '2-digit' })
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Une erreur inattendue est survenue.'
}

const styles = createThemedStyles(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { width: '100%', maxWidth: 760, alignSelf: 'center', padding: 16, paddingBottom: 36, gap: 14 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  headingIcon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 15, backgroundColor: colors.roseLight },
  flexOne: { flex: 1 },
  title: { color: colors.ink, fontFamily: 'PlayfairDisplay_600SemiBold', fontSize: 21 },
  helper: { color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 11, lineHeight: 16 },
  refreshButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: colors.white },
  tabs: { flexDirection: 'row', gap: 8, padding: 4, borderRadius: 15, backgroundColor: colors.surfaceHigh },
  tabButton: { flex: 1, minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderRadius: 12 },
  activeTab: { backgroundColor: colors.primary },
  tabText: { color: colors.primary, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 11 },
  activeTabText: { color: colors.white },
  card: { padding: 15, gap: 12, borderRadius: 18, borderWidth: 1, borderColor: colors.outlineSoft, backgroundColor: colors.white },
  cardTitle: { color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 14 },
  cameraFrame: { height: 300, overflow: 'hidden', borderRadius: 16, backgroundColor: '#171412' },
  camera: { flex: 1 },
  scanTarget: { position: 'absolute', top: '21%', right: '16%', bottom: '21%', left: '16%' },
  scanCornerTopLeft: { position: 'absolute', top: 0, left: 0, width: 32, height: 32, borderTopWidth: 4, borderLeftWidth: 4, borderColor: colors.white, borderTopLeftRadius: 9 },
  scanCornerTopRight: { position: 'absolute', top: 0, right: 0, width: 32, height: 32, borderTopWidth: 4, borderRightWidth: 4, borderColor: colors.white, borderTopRightRadius: 9 },
  scanCornerBottomLeft: { position: 'absolute', bottom: 0, left: 0, width: 32, height: 32, borderBottomWidth: 4, borderLeftWidth: 4, borderColor: colors.white, borderBottomLeftRadius: 9 },
  scanCornerBottomRight: { position: 'absolute', right: 0, bottom: 0, width: 32, height: 32, borderRightWidth: 4, borderBottomWidth: 4, borderColor: colors.white, borderBottomRightRadius: 9 },
  cameraBusy: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.5)' },
  permissionCard: { minHeight: 220, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 18, borderRadius: 16, backgroundColor: colors.surfaceHigh },
  manualCodeSection: { gap: 8, paddingTop: 4 },
  manualCodeRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  manualCodeInput: { flex: 1, minHeight: 42, borderWidth: 1, borderColor: colors.outlineSoft, borderRadius: 12, paddingHorizontal: 12, color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 13, letterSpacing: 1.5 },
  actionButton: { minHeight: 42, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16, borderRadius: 12, backgroundColor: colors.primary },
  actionButtonText: { color: colors.white, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 12 },
  error: { padding: 11, borderRadius: 12, backgroundColor: '#FCE8E5', color: '#A22F22', fontFamily: 'PlusJakartaSans_500Medium', fontSize: 11 },
  notice: { padding: 11, borderRadius: 12, backgroundColor: colors.sageLight, color: colors.sage, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 11 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  entryCard: { padding: 13, gap: 10, borderWidth: 1, borderColor: colors.outlineSoft, borderRadius: 15, backgroundColor: colors.surface },
  guestName: { color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 13 },
  statusPill: { paddingHorizontal: 9, paddingVertical: 5, borderRadius: 10, backgroundColor: colors.roseLight },
  acceptedPill: { backgroundColor: colors.sageLight },
  declinedPill: { backgroundColor: '#FCE8E5' },
  statusText: { color: colors.primary, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 9 },
  acceptedText: { color: colors.sage },
  declinedText: { color: '#A22F22' },
  infoRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  infoText: { marginRight: 8, color: colors.ink, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 11 },
  dietaryNote: { padding: 9, borderRadius: 10, backgroundColor: '#FFF3DF', color: '#7A4B00', fontFamily: 'PlusJakartaSans_500Medium', fontSize: 11 },
  seatingButton: { minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderRadius: 11, backgroundColor: colors.primary },
  seatingButtonText: { color: colors.white, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 11 },
  unseatButton: { borderWidth: 1, borderColor: colors.outlineSoft, backgroundColor: colors.white },
  unseatButtonText: { color: colors.primary },
  disabled: { opacity: 0.5 },
}))
