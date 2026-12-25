import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ActivityIndicator,
  Alert,
  AppState,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native'
import { LocalizedText as Text, LocalizedTextInput as TextInput } from '../components/LocalizedText'
import { Ionicons } from '@expo/vector-icons'
import { apiRequest } from '../lib/api'
import { getRuntimeLocale } from '../i18n'
import type { WeddingSummary } from '../lib/types'
import { adminColors as colors, createThemedStyles } from '../theme'

type ProviderCategory = 'hair_salon' | 'caterer' | 'vehicle_rental'
type MarketplaceService = {
  id: string
  name: string
  description: string
  price: number
  priceUnit: string
  durationMinutes: number | null
}
type MarketplaceAvailability = { startAt: string; endAt: string; note: string }
type MarketplaceProvider = {
  id: string
  category: ProviderCategory
  businessName: string
  city: string
  district: string
  serviceArea: string
  yearsExperience: number
  description: string
  currency: string
  services: MarketplaceService[]
  availability: MarketplaceAvailability[]
}
type SelectedService = { provider: MarketplaceProvider; service: MarketplaceService }
type MarketplaceRequest = {
  id: string
  status: 'request' | 'quoted' | 'confirmed' | 'completed' | 'cancelled'
  eventDate: string
  eventTime: string
  quoteAmount: number | null
  budgetAmount: number | null
  budgetCurrency: string
  providerName: string
  providerCurrency: string
  serviceName: string
}
type MarketplaceResponse = {
  currencyCode: string
  providers: MarketplaceProvider[]
  requests: MarketplaceRequest[]
  generatedAt: string
}

const categoryLabels: Record<ProviderCategory, string> = {
  hair_salon: 'Coiffure',
  caterer: 'Traiteur',
  vehicle_rental: 'Location de véhicules',
}
const requestStatusLabels: Record<MarketplaceRequest['status'], string> = {
  request: 'En attente de réponse',
  quoted: 'Devis reçu',
  confirmed: 'Confirmée',
  completed: 'Terminée',
  cancelled: 'Annulée',
}

const categoryFilters: Array<{ value: ProviderCategory | 'all'; label: string; icon: React.ComponentProps<typeof Ionicons>['name'] }> = [
  { value: 'all', label: 'Tous', icon: 'apps-outline' },
  { value: 'hair_salon', label: 'Coiffure', icon: 'cut-outline' },
  { value: 'caterer', label: 'Traiteurs', icon: 'restaurant-outline' },
  { value: 'vehicle_rental', label: 'Véhicules', icon: 'car-outline' },
]

export default function ProviderMarketplaceScreen({
  wedding,
  accessToken,
  initialPhone,
  onOpenBudget,
}: {
  wedding: WeddingSummary
  accessToken: string
  initialPhone: string
  onOpenBudget: () => void
}) {
  const [providers, setProviders] = useState<MarketplaceProvider[]>([])
  const [requests, setRequests] = useState<MarketplaceRequest[]>([])
  const [currencyCode, setCurrencyCode] = useState('EUR')
  const [category, setCategory] = useState<ProviderCategory | 'all'>('all')
  const [selected, setSelected] = useState<SelectedService | null>(null)
  const [eventDate, setEventDate] = useState(wedding.event_date || new Date().toISOString().slice(0, 10))
  const [eventTime, setEventTime] = useState('15:00')
  const [location, setLocation] = useState('')
  const [clientPhone, setClientPhone] = useState(initialPhone)
  const [guestCount, setGuestCount] = useState('')
  const [notes, setNotes] = useState('')
  const [budgetAmount, setBudgetAmount] = useState('')
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [lastUpdatedAt, setLastUpdatedAt] = useState('')
  const inFlight = useRef(false)
  const requestId = useRef(0)

  const load = useCallback(async (silent = false) => {
    if (inFlight.current) return
    inFlight.current = true
    const currentRequestId = ++requestId.current
    if (!silent) {
      setLoading(true)
      setError('')
    }
    try {
      const query = category === 'all' ? '' : `?category=${encodeURIComponent(category)}`
      const result = await apiRequest<MarketplaceResponse>(
        `/api/weddings/${wedding.id}/services${query}`,
        { token: accessToken },
      )
      if (currentRequestId !== requestId.current) return
      setProviders(result.providers)
      setRequests(result.requests)
      setCurrencyCode(result.currencyCode)
      setLastUpdatedAt(result.generatedAt)
      setError('')
    } catch (requestError) {
      if (currentRequestId === requestId.current) {
        setError(requestError instanceof Error
          ? requestError.message
          : 'Impossible de charger les services. Réessayez.')
      }
    } finally {
      if (currentRequestId === requestId.current) {
        if (!silent) setLoading(false)
        inFlight.current = false
      }
    }
  }, [accessToken, category, wedding.id])

  useEffect(() => {
    void load()
    const interval = setInterval(() => {
      if (AppState.currentState === 'active') void load(true)
    }, 30_000)
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void load(true)
    })
    return () => {
      requestId.current += 1
      inFlight.current = false
      clearInterval(interval)
      subscription.remove()
    }
  }, [load])

  const chooseService = (provider: MarketplaceProvider, service: MarketplaceService) => {
    setSelected({ provider, service })
    setBudgetAmount('')
    setError('')
  }

  const submitBooking = async () => {
    if (!selected) return
    const amount = Number(budgetAmount.replace(',', '.'))
    const count = guestCount.trim() ? Number(guestCount) : undefined
    if (!eventDate.trim() || !eventTime.trim() || location.trim().length < 2
      || !/^\+?[0-9][0-9\s().-]{6,31}$/.test(clientPhone.trim())
      || !Number.isFinite(amount) || amount <= 0
      || (count !== undefined && (!Number.isInteger(count) || count < 1))) {
      setError('Vérifiez la date, l’heure, le lieu, le téléphone et le montant à inscrire au budget.')
      return
    }

    setSubmitting(true)
    setError('')
    try {
      await apiRequest<{ bookingId: string; expenseId: string }>(
        `/api/weddings/${wedding.id}/services/bookings`,
        {
          method: 'POST',
          token: accessToken,
          body: {
            serviceId: selected.service.id,
            eventDate: eventDate.trim(),
            eventTime: eventTime.trim(),
            location: location.trim(),
            clientPhone: clientPhone.trim(),
            guestCount: count,
            notes: notes.trim(),
            budgetAmount: amount,
          },
        },
      )
      setSelected(null)
      setNotes('')
      Alert.alert(
        'Demande envoyée',
        'Votre demande a été ajoutée au budget comme dépense à confirmer. Aucun paiement en ligne n’a été effectué. Suivez les règlements manuellement dans le module Budget.',
        [
          { text: 'Continuer', style: 'cancel' },
          { text: 'Ouvrir le budget', onPress: onOpenBudget },
        ],
      )
    } catch (requestError) {
      setError(requestError instanceof Error
        ? requestError.message
        : 'La demande n’a pas pu être envoyée. Réessayez.')
    } finally {
      setSubmitting(false)
    }
  }

  const formatPrice = (amount: number, currency: string) => {
    try {
      return new Intl.NumberFormat(getRuntimeLocale(), { style: 'currency', currency }).format(amount)
    } catch {
      return `${amount.toFixed(2)} ${currency}`
    }
  }

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.hero}>
        <View style={styles.heroIcon}>
          <Ionicons name="briefcase-outline" size={23} color={colors.primary} />
        </View>
        <Text style={styles.eyebrow}>PRESTATAIRES WEDNORA</Text>
        <Text style={styles.title}>Le bon service pour votre journée</Text>
        <Text style={styles.copy}>
          Parcourez les services disponibles par catégorie. La liste s’actualise automatiquement.
        </Text>
        <View style={styles.liveRow}>
          <View style={styles.liveDot} />
          <Text style={styles.liveText}>
            {lastUpdatedAt
              ? `Actualisé à ${new Date(lastUpdatedAt).toLocaleTimeString(getRuntimeLocale(), { hour: '2-digit', minute: '2-digit' })}`
              : 'Synchronisation…'}
          </Text>
        </View>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
        {categoryFilters.map((filter) => {
          const active = category === filter.value
          return (
            <Pressable
              key={filter.value}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => setCategory(filter.value)}
              style={[styles.filterButton, active && styles.filterButtonActive]}
            >
              <Ionicons name={filter.icon} size={16} color={active ? colors.white : colors.primary} />
              <Text style={[styles.filterText, active && styles.filterTextActive]}>{filter.label}</Text>
            </Pressable>
          )
        })}
      </ScrollView>

      {requests.length > 0 ? (
        <View style={styles.requestsSection}>
          <Text style={styles.sectionTitle}>Mes demandes</Text>
          <Text style={styles.sectionHint}>Le statut se synchronise avec la réponse du prestataire.</Text>
          {requests.map((request) => (
            <View key={request.id} style={styles.requestCard}>
              <View style={styles.requestTop}>
                <View style={styles.requestCopy}>
                  <Text style={styles.requestService}>{request.serviceName || 'Service prestataire'}</Text>
                  <Text style={styles.requestProvider}>{request.providerName}</Text>
                </View>
                <Text style={styles.requestStatus}>{requestStatusLabels[request.status] || request.status}</Text>
              </View>
              <Text style={styles.requestMeta}>
                {new Date(`${request.eventDate}T00:00:00`).toLocaleDateString(getRuntimeLocale())} · {request.eventTime}
              </Text>
              <Text style={styles.requestMeta}>
                Budget prévu : {formatPrice(request.budgetAmount ?? 0, request.budgetCurrency || currencyCode)}
                {request.quoteAmount !== null
                  ? ` · Devis prestataire : ${formatPrice(request.quoteAmount, request.providerCurrency)}`
                  : ''}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      {error ? (
        <View style={styles.errorCard}>
          <Text style={styles.errorText}>{error}</Text>
          <Pressable accessibilityRole="button" onPress={() => void load()}>
            <Text style={styles.retryText}>Réessayer</Text>
          </Pressable>
        </View>
      ) : null}

      {loading ? <ActivityIndicator color={colors.primary} style={styles.loader} /> : null}
      {!loading && providers.length === 0 ? (
        <View style={styles.emptyCard}>
          <Ionicons name="search-outline" size={24} color={colors.muted} />
          <Text style={styles.emptyTitle}>Aucun service disponible pour le moment</Text>
          <Text style={styles.copy}>Essayez une autre catégorie ou revenez un peu plus tard.</Text>
          <Pressable accessibilityRole="button" onPress={() => void load()} style={styles.secondaryButton}>
            <Text style={styles.secondaryButtonText}>Actualiser</Text>
          </Pressable>
        </View>
      ) : null}

      {providers.map((provider) => (
        <View key={provider.id} style={styles.providerCard}>
          <View style={styles.providerHeading}>
            <View style={styles.categoryIcon}>
              <Ionicons
                name={provider.category === 'caterer' ? 'restaurant-outline' : provider.category === 'vehicle_rental' ? 'car-outline' : 'cut-outline'}
                size={19}
                color={colors.primary}
              />
            </View>
            <View style={styles.providerHeadingCopy}>
              <Text style={styles.categoryLabel}>{categoryLabels[provider.category]}</Text>
              <Text style={styles.providerName}>{provider.businessName}</Text>
              <Text style={styles.locationText}>{provider.city} · {provider.district}</Text>
            </View>
          </View>
          <Text style={styles.providerDescription}>{provider.description}</Text>
          <View style={styles.metaRow}>
            <Text style={styles.metaText}>{provider.yearsExperience} an(s) d’expérience</Text>
            <Text style={styles.metaText}>{provider.serviceArea}</Text>
          </View>
          {provider.availability.length > 0 ? (
            <View style={styles.availability}>
              <Ionicons name="calendar-outline" size={15} color={colors.sage} />
              <Text style={styles.availabilityText}>
                Disponibilité indiquée : {new Date(provider.availability[0].startAt).toLocaleDateString(getRuntimeLocale())}
                {provider.availability[0].note ? ` · ${provider.availability[0].note}` : ''}
              </Text>
            </View>
          ) : null}
          <View style={styles.serviceList}>
            {provider.services.map((service) => (
              <View key={service.id} style={styles.serviceRow}>
                <View style={styles.serviceCopy}>
                  <Text style={styles.serviceName}>{service.name}</Text>
                  <Text style={styles.serviceDescription}>{service.description}</Text>
                  <Text style={styles.priceText}>
                    {formatPrice(service.price, provider.currency)} / {service.priceUnit}
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => chooseService(provider, service)}
                  style={styles.chooseButton}
                >
                  <Text style={styles.chooseButtonText}>Choisir</Text>
                </Pressable>
              </View>
            ))}
          </View>
        </View>
      ))}

      {selected ? (
        <View style={styles.formCard}>
          <Text style={styles.eyebrow}>DEMANDE DE PRESTATION</Text>
          <Text style={styles.formTitle}>{selected.service.name}</Text>
          <Text style={styles.formProvider}>{selected.provider.businessName}</Text>
          <Text style={styles.formHint}>
            Le prix du prestataire est affiché en {selected.provider.currency}. Indiquez ci-dessous le montant à budgéter en {currencyCode}.
          </Text>
          <Field label="Montant à inscrire au budget *" value={budgetAmount} onChangeText={setBudgetAmount} keyboardType="decimal-pad" placeholder={`Montant en ${currencyCode}`} />
          <View style={styles.inputRow}>
            <Field label="Date de l’événement *" value={eventDate} onChangeText={setEventDate} placeholder="AAAA-MM-JJ" />
            <Field label="Heure *" value={eventTime} onChangeText={setEventTime} placeholder="15:00" />
          </View>
          <Field label="Lieu de l’événement *" value={location} onChangeText={setLocation} placeholder="Saisissez le lieu manuellement" />
          <Field label="Téléphone de contact *" value={clientPhone} onChangeText={setClientPhone} keyboardType="phone-pad" placeholder="+..." />
          <Field label="Nombre de personnes (facultatif)" value={guestCount} onChangeText={setGuestCount} keyboardType="number-pad" placeholder="Ex. 120" />
          <Field label="Précisions pour le prestataire" value={notes} onChangeText={setNotes} placeholder="Informations utiles pour préparer sa réponse" multiline />
          <Text style={styles.manualPayment}>
            La demande reste à confirmer par le prestataire. Aucun paiement en ligne n’est réalisé; les paiements seront enregistrés manuellement dans Budget.
          </Text>
          <View style={styles.formActions}>
            <Pressable accessibilityRole="button" onPress={() => setSelected(null)} style={styles.secondaryButton}>
              <Text style={styles.secondaryButtonText}>Annuler</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: submitting }}
              disabled={submitting}
              onPress={() => void submitBooking()}
              style={[styles.primaryButton, submitting && styles.disabledButton]}
            >
              {submitting ? <ActivityIndicator color={colors.white} size="small" /> : null}
              <Text style={styles.primaryButtonText}>Envoyer la demande</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
    </ScrollView>
  )
}

function Field({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType = 'default',
  multiline = false,
}: {
  label: string
  value: string
  onChangeText: (value: string) => void
  placeholder: string
  keyboardType?: 'default' | 'decimal-pad' | 'number-pad' | 'phone-pad'
  multiline?: boolean
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        keyboardType={keyboardType}
        maxLength={multiline ? 2000 : 200}
        multiline={multiline}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.outline}
        style={[styles.input, multiline && styles.multilineInput]}
        value={value}
      />
    </View>
  )
}

const styles = createThemedStyles(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 18, paddingBottom: 28, gap: 14 },
  hero: { borderRadius: 22, padding: 20, backgroundColor: colors.ink },
  heroIcon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: colors.roseLight, marginBottom: 12 },
  eyebrow: { color: colors.primary, fontSize: 9, fontWeight: '800', letterSpacing: 1.4 },
  title: { marginTop: 6, color: colors.white, fontFamily: 'PlayfairDisplay_600SemiBold', fontSize: 24, lineHeight: 31 },
  copy: { marginTop: 7, color: colors.muted, fontSize: 12, lineHeight: 18 },
  liveRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 14 },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#74D69A' },
  liveText: { color: '#D5E4E9', fontSize: 10 },
  filters: { gap: 8, paddingRight: 8 },
  filterButton: { minHeight: 38, flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderColor: colors.outlineSoft, borderRadius: 20, paddingHorizontal: 13, backgroundColor: colors.white },
  filterButtonActive: { borderColor: colors.primary, backgroundColor: colors.primary },
  filterText: { color: colors.ink, fontSize: 10, fontWeight: '700' },
  filterTextActive: { color: colors.white },
  errorCard: { borderRadius: 14, borderWidth: 1, borderColor: '#EDB8B8', padding: 13, backgroundColor: '#FFF4F3' },
  errorText: { color: '#8D3030', fontSize: 12, lineHeight: 18 },
  retryText: { marginTop: 8, color: colors.primary, fontSize: 11, fontWeight: '700' },
  loader: { marginVertical: 30 },
  emptyCard: { alignItems: 'center', gap: 8, borderRadius: 18, padding: 24, backgroundColor: colors.white },
  emptyTitle: { color: colors.ink, fontSize: 14, fontWeight: '700', textAlign: 'center' },
  requestsSection: { gap: 8 },
  sectionTitle: { color: colors.ink, fontFamily: 'PlayfairDisplay_600SemiBold', fontSize: 20 },
  sectionHint: { marginTop: -4, color: colors.muted, fontSize: 10, lineHeight: 15 },
  requestCard: { gap: 5, borderWidth: 1, borderColor: colors.outlineSoft, borderRadius: 13, padding: 12, backgroundColor: colors.white },
  requestTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
  requestCopy: { flex: 1 },
  requestService: { color: colors.ink, fontSize: 11, fontWeight: '800' },
  requestProvider: { marginTop: 2, color: colors.muted, fontSize: 10 },
  requestStatus: { color: colors.primary, fontSize: 9, fontWeight: '800', textAlign: 'right' },
  requestMeta: { color: colors.muted, fontSize: 9, lineHeight: 14 },
  providerCard: { borderRadius: 18, padding: 16, backgroundColor: colors.white, elevation: 2, shadowColor: '#172B3F', shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.06, shadowRadius: 8 },
  providerHeading: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  categoryIcon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: colors.roseLight },
  providerHeadingCopy: { flex: 1 },
  categoryLabel: { color: colors.primary, fontSize: 9, fontWeight: '800', textTransform: 'uppercase' },
  providerName: { marginTop: 2, color: colors.ink, fontSize: 16, fontWeight: '800' },
  locationText: { marginTop: 2, color: colors.muted, fontSize: 10 },
  providerDescription: { marginTop: 12, color: colors.muted, fontSize: 11, lineHeight: 17 },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 9, marginTop: 10 },
  metaText: { color: colors.ink, fontSize: 9, fontWeight: '600' },
  availability: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 10, padding: 9, marginTop: 10, backgroundColor: colors.sageLight },
  availabilityText: { flex: 1, color: colors.sage, fontSize: 9, lineHeight: 14 },
  serviceList: { gap: 9, marginTop: 13 },
  serviceRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.outlineSoft, paddingTop: 11 },
  serviceCopy: { flex: 1 },
  serviceName: { color: colors.ink, fontSize: 12, fontWeight: '700' },
  serviceDescription: { marginTop: 3, color: colors.muted, fontSize: 10, lineHeight: 15 },
  priceText: { marginTop: 5, color: colors.primary, fontSize: 11, fontWeight: '800' },
  chooseButton: { minHeight: 36, justifyContent: 'center', borderRadius: 18, paddingHorizontal: 14, backgroundColor: colors.roseLight },
  chooseButtonText: { color: colors.primary, fontSize: 10, fontWeight: '800' },
  formCard: { gap: 10, borderRadius: 18, borderWidth: 1, borderColor: colors.outlineSoft, padding: 16, backgroundColor: colors.white },
  formTitle: { marginTop: -4, color: colors.ink, fontFamily: 'PlayfairDisplay_600SemiBold', fontSize: 21 },
  formProvider: { marginTop: -7, color: colors.muted, fontSize: 11, fontWeight: '700' },
  formHint: { color: colors.muted, fontSize: 10, lineHeight: 15 },
  inputRow: { flexDirection: 'row', gap: 9 },
  field: { flex: 1, gap: 5 },
  fieldLabel: { color: colors.ink, fontSize: 10, fontWeight: '700' },
  input: { minHeight: 42, borderWidth: 1, borderColor: colors.outlineSoft, borderRadius: 10, paddingHorizontal: 11, color: colors.ink, backgroundColor: colors.white, fontSize: 12 },
  multilineInput: { minHeight: 74, paddingTop: 10, textAlignVertical: 'top' },
  manualPayment: { color: colors.muted, fontSize: 10, lineHeight: 15 },
  formActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 4 },
  secondaryButton: { minHeight: 40, justifyContent: 'center', borderWidth: 1, borderColor: colors.outlineSoft, borderRadius: 12, paddingHorizontal: 14, backgroundColor: colors.white },
  secondaryButtonText: { color: colors.ink, fontSize: 10, fontWeight: '700' },
  primaryButton: { minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderRadius: 12, paddingHorizontal: 14, backgroundColor: colors.primary },
  primaryButtonText: { color: colors.white, fontSize: 10, fontWeight: '800' },
  disabledButton: { opacity: 0.6 },
}));
