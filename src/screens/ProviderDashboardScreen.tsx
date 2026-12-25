import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import {
  AppState,
  ActivityIndicator,
  Animated,
  Alert,
  Easing,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native'
import { LocalizedText as Text, LocalizedTextInput as TextInput } from '../components/LocalizedText'
import AdminAnnouncements from '../components/AdminAnnouncements'
import NotificationBell from '../components/NotificationBell'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import ThemeStatusBar from '../components/ThemeStatusBar'
import Svg, { Circle } from 'react-native-svg'
import { DatePickerField } from '../components/DateTimeFields'
import { apiRequest } from '../lib/api'
import { getRuntimeLocale } from '../i18n'
import { adminColors as colors, createThemedStyles } from '../theme'

type ProviderCategory = 'hair_salon' | 'caterer' | 'vehicle_rental'
type Tab = 'overview' | 'services' | 'availability' | 'requests'
type DetailField = { label: string; placeholder: string; numeric?: boolean; boolean?: boolean }
type Provider = {
  category: ProviderCategory
  businessName: string
  currency: string
}
type Service = {
  id: string
  name: string
  description: string
  price: number
  priceUnit: string
  durationMinutes: number | null
  details: Record<string, string | number | boolean>
}
type Availability = { id: string; startAt: string; endAt: string; note: string }
type Booking = {
  id: string
  serviceId: string | null
  serviceName: string
  clientName: string
  clientEmail: string
  clientPhone: string
  eventDate: string
  eventTime: string
  location: string
  guestCount: number | null
  status: string
  quoteAmount: number | null
  notes: string
  details: Record<string, string | number | boolean>
}
type ChartSegment = { label: string; value: number; color: string }

const categoryLabels: Record<ProviderCategory, string> = {
  hair_salon: 'Salon de coiffure',
  caterer: 'Service traiteur',
  vehicle_rental: 'Location de véhicules',
}
const tabs: { id: Tab; icon: keyof typeof Ionicons.glyphMap }[] = [
  { id: 'overview', icon: 'home-outline' },
  { id: 'services', icon: 'briefcase-outline' },
  { id: 'availability', icon: 'calendar-outline' },
  { id: 'requests', icon: 'chatbubbles-outline' },
]

export default function ProviderDashboardScreen({
  accessToken,
  onLogout,
  onOpenSettings,
}: {
  accessToken: string
  onLogout: () => void
  onOpenSettings: () => void
}) {
  const [tab, setTab] = useState<Tab>('overview')
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [provider, setProvider] = useState<Provider | null>(null)
  const [services, setServices] = useState<Service[]>([])
  const [availability, setAvailability] = useState<Availability[]>([])
  const [bookings, setBookings] = useState<Booking[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [lastUpdatedAt, setLastUpdatedAt] = useState<Date | null>(null)

  const [serviceName, setServiceName] = useState('')
  const [serviceDescription, setServiceDescription] = useState('')
  const [servicePrice, setServicePrice] = useState('')
  const [serviceUnit, setServiceUnit] = useState('')
  const [serviceDuration, setServiceDuration] = useState('')
  const [serviceDetailOne, setServiceDetailOne] = useState('')
  const [serviceDetailTwo, setServiceDetailTwo] = useState('')
  const [serviceBooleanDetail, setServiceBooleanDetail] = useState<boolean | null>(null)

  const [availabilityStartDate, setAvailabilityStartDate] = useState('')
  const [availabilityEndDate, setAvailabilityEndDate] = useState('')
  const [availabilityStartTime, setAvailabilityStartTime] = useState('09:00')
  const [availabilityEndTime, setAvailabilityEndTime] = useState('17:00')
  const [availabilityNote, setAvailabilityNote] = useState('')

  const [clientName, setClientName] = useState('')
  const [clientEmail, setClientEmail] = useState('')
  const [clientPhone, setClientPhone] = useState('')
  const [eventDate, setEventDate] = useState('')
  const [eventTime, setEventTime] = useState('')
  const [eventLocation, setEventLocation] = useState('')
  const [guestCount, setGuestCount] = useState('')
  const [bookingServiceId, setBookingServiceId] = useState('')
  const [bookingDetailOne, setBookingDetailOne] = useState('')
  const [bookingDetailTwo, setBookingDetailTwo] = useState('')
  const [bookingDetailThree, setBookingDetailThree] = useState('')
  const [bookingNotes, setBookingNotes] = useState('')
  const [bookingBooleanDetail, setBookingBooleanDetail] = useState<boolean | null>(null)
  const [bookingServiceMode, setBookingServiceMode] = useState<'delivery' | 'staffed' | null>(null)
  const [quoteAmounts, setQuoteAmounts] = useState<Record<string, string>>({})

  const headers = useMemo(() => ({ token: accessToken }), [accessToken])
  const refreshInFlight = useRef(false)
  const loadRequestId = useRef(0)
  const { width } = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const drawerWidth = Math.min(320, Math.round(width * 0.84))
  const drawerTranslateX = useRef(new Animated.Value(-320)).current
  const backdropOpacity = useRef(new Animated.Value(0)).current
  const tabSwipeResponder = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_event, gestureState) => (
      !drawerOpen
      && Math.abs(gestureState.dx) > 24
      && Math.abs(gestureState.dx) > Math.abs(gestureState.dy) * 1.35
      && gestureState.x0 > insets.left + 28
      && gestureState.x0 < width - insets.right - 28
    ),
    onPanResponderRelease: (_event, gestureState) => {
      if (Math.abs(gestureState.dx) < 64 || Math.abs(gestureState.dx) < Math.abs(gestureState.dy) * 1.35) return
      const currentIndex = tabs.findIndex((item) => item.id === tab)
      const nextIndex = currentIndex + (gestureState.dx < 0 ? 1 : -1)
      if (nextIndex >= 0 && nextIndex < tabs.length) setTab(tabs[nextIndex].id)
    },
  }), [drawerOpen, insets.left, insets.right, tab, width])

  useEffect(() => {
    const animation = Animated.parallel([
      Animated.timing(drawerTranslateX, {
        toValue: drawerOpen ? 0 : -drawerWidth,
        duration: 230,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(backdropOpacity, {
        toValue: drawerOpen ? 1 : 0,
        duration: 200,
        useNativeDriver: true,
      }),
    ])
    animation.start()
    return () => animation.stop()
  }, [backdropOpacity, drawerOpen, drawerTranslateX, drawerWidth])

  const reload = useCallback(async (silent = false) => {
    if (refreshInFlight.current) return
    const requestId = ++loadRequestId.current
    refreshInFlight.current = true
    if (!silent) {
      setLoading(true)
      setError('')
    }
    try {
      const [profileResult, serviceResult, availabilityResult, bookingResult] = await Promise.all([
        apiRequest<{ provider: Provider }>('/api/providers/me', headers),
        apiRequest<{ services: Service[] }>('/api/providers/me/services', headers),
        apiRequest<{ availability: Availability[] }>('/api/providers/me/availability', headers),
        apiRequest<{ bookings: Booking[] }>('/api/providers/me/bookings', headers),
      ])
      if (requestId !== loadRequestId.current) return
      setProvider(profileResult.provider)
      setServices(serviceResult.services)
      setAvailability(availabilityResult.availability)
      setBookings(bookingResult.bookings)
      setLastUpdatedAt(new Date())
      setError('')
    } catch (loadError) {
      if (requestId === loadRequestId.current) setError(errorMessage(loadError))
    } finally {
      if (requestId === loadRequestId.current) {
        if (!silent) setLoading(false)
        refreshInFlight.current = false
      }
    }
  }, [headers])

  useEffect(() => {
    void reload()
    const interval = setInterval(() => {
      if (AppState.currentState === 'active') void reload(true)
    }, 15_000)
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') void reload(true)
    })
    return () => {
      loadRequestId.current += 1
      refreshInFlight.current = false
      clearInterval(interval)
      subscription.remove()
    }
  }, [reload])

  const perform = async (action: () => Promise<void>) => {
    setSaving(true)
    setError('')
    try {
      await action()
      await reload(true)
    } catch (actionError) {
      setError(errorMessage(actionError))
    } finally {
      setSaving(false)
    }
  }

  const addService = () => {
    if (!provider) return
    if ((provider.category !== 'caterer') && serviceBooleanDetail === null) {
      setError('Choisissez Oui ou Non pour le service concerné.')
      return
    }
    const details = provider.category === 'hair_salon'
      ? {
          styleType: serviceDetailOne.trim(),
          peopleIncluded: Number(serviceDetailTwo),
          trialIncluded: serviceBooleanDetail === true,
        }
      : provider.category === 'caterer'
        ? { menuType: serviceDetailOne.trim(), dietaryOptions: serviceDetailTwo.trim() }
        : {
            vehicleType: serviceDetailOne.trim(),
            passengerCapacity: Number(serviceDetailTwo),
            withDriver: serviceBooleanDetail === true,
          }
    void perform(async () => {
      await apiRequest('/api/providers/me/services', {
        ...headers,
        method: 'POST',
        body: {
          name: serviceName.trim(),
          description: serviceDescription.trim(),
          price: Number(servicePrice),
          priceUnit: serviceUnit.trim(),
          durationMinutes: serviceDuration ? Number(serviceDuration) : undefined,
          details,
        },
      })
      setServiceName('')
      setServiceDescription('')
      setServicePrice('')
      setServiceUnit('')
      setServiceDuration('')
      setServiceDetailOne('')
      setServiceDetailTwo('')
      setServiceBooleanDetail(null)
    })
  }

  const addAvailability = () => {
    const startAt = parseLocalDateTime(availabilityStartDate, availabilityStartTime)
    const endAt = parseLocalDateTime(availabilityEndDate, availabilityEndTime)
    if (!startAt || !endAt) {
      setError('Saisissez des dates et heures valides.')
      return
    }
    void perform(async () => {
      await apiRequest('/api/providers/me/availability', {
        ...headers,
        method: 'POST',
        body: { startAt, endAt, note: availabilityNote.trim() },
      })
      setAvailabilityNote('')
    })
  }

  const addBooking = () => {
    if (!provider) return
    if ((provider.category === 'hair_salon' || provider.category === 'vehicle_rental') && bookingBooleanDetail === null) {
      setError('Choisissez Oui ou Non pour cette demande.')
      return
    }
    if (provider.category === 'caterer' && bookingServiceMode === null) {
      setError('Choisissez le mode de service du traiteur.')
      return
    }
    const details = provider.category === 'hair_salon'
      ? { peopleCount: Number(bookingDetailOne), trialRequired: bookingBooleanDetail === true }
      : provider.category === 'caterer'
        ? { dietaryRequirements: bookingDetailOne.trim(), serviceMode: bookingServiceMode }
        : {
            pickupAddress: bookingDetailOne.trim(),
            destinationAddress: bookingDetailTwo.trim(),
            passengerCount: Number(bookingDetailThree),
            withDriver: bookingBooleanDetail === true,
          }
    void perform(async () => {
      await apiRequest('/api/providers/me/bookings', {
        ...headers,
        method: 'POST',
        body: {
          clientName: clientName.trim(),
          clientEmail: clientEmail.trim(),
          clientPhone: clientPhone.trim(),
          eventDate,
          eventTime: eventTime.trim(),
          location: eventLocation.trim(),
          guestCount: guestCount ? Number(guestCount) : undefined,
          serviceId: bookingServiceId || undefined,
          notes: bookingNotes.trim(),
          details,
        },
      })
      setClientName('')
      setClientEmail('')
      setClientPhone('')
      setEventDate('')
      setEventTime('')
      setEventLocation('')
      setGuestCount('')
      setBookingServiceId('')
      setBookingDetailOne('')
      setBookingDetailTwo('')
      setBookingDetailThree('')
      setBookingNotes('')
      setBookingBooleanDetail(null)
      setBookingServiceMode(null)
    })
  }

  if (loading) {
    return (
      <SafeAreaView style={styles.centered}>
        <ActivityIndicator color={colors.primary} size="large" />
        <Text style={styles.muted}>Chargement de votre espace professionnel…</Text>
      </SafeAreaView>
    )
  }

  if (!provider) {
    return (
      <SafeAreaView style={styles.centered}>
        <Text style={styles.error}>{error || 'Le profil prestataire est indisponible.'}</Text>
        <ActionButton label="Réessayer" onPress={() => { setLoading(true); void reload() }} />
        <ActionButton label="Se déconnecter" secondary onPress={onLogout} />
      </SafeAreaView>
    )
  }

  const activeBookings = bookings.filter((booking) => (
    booking.status === 'request' || booking.status === 'quoted' || booking.status === 'confirmed'
  )).length
  const completedBookings = bookings.filter((booking) => booking.status === 'completed').length
  const cancelledBookings = bookings.filter((booking) => booking.status === 'cancelled').length
  const bookingSegments: ChartSegment[] = [
    { label: 'En cours', value: activeBookings, color: '#4385DB' },
    { label: 'Terminées', value: completedBookings, color: '#19966B' },
    { label: 'Annulées', value: cancelledBookings, color: '#D85D73' },
  ]

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={styles.safeArea}>
      <ThemeStatusBar />
      <View style={styles.header}>
        <Pressable
          accessibilityLabel="Ouvrir le menu de navigation"
          accessibilityRole="button"
          accessibilityState={{ expanded: drawerOpen }}
          onPress={() => setDrawerOpen(true)}
          style={styles.menuButton}
        >
          <Ionicons name="menu-outline" size={24} color={colors.ink} />
        </Pressable>
        <View style={styles.brandLockup}>
          <View style={styles.brandMark}><Text style={styles.brandMarkText}>W</Text></View>
          <View style={styles.flex}>
            <Text style={styles.brandName}>Wednora</Text>
            <Text style={styles.eyebrow}>ESPACE PRESTATAIRE</Text>
            <Text numberOfLines={1} style={styles.title}>{provider.businessName}</Text>
          </View>
        </View>
        <NotificationBell accessToken={accessToken} />
        <Pressable accessibilityRole="button" accessibilityLabel="Actualiser le tableau de bord" onPress={() => void reload(true)} style={styles.logout}>
          <Ionicons name="refresh-outline" size={21} color={colors.primary} />
        </Pressable>
      </View>
      <ScrollView
        {...tabSwipeResponder.panHandlers}
        style={styles.scroll}
        contentContainerStyle={[styles.content, { paddingHorizontal: width < 360 ? 12 : 16 }]}
        keyboardShouldPersistTaps="handled"
      >
        <AdminAnnouncements accessToken={accessToken} />
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        {tab === 'overview' ? (
          <>
            <View style={styles.liveHeader}>
              <View style={styles.flex}>
                <Text style={styles.sectionTitle}>Suivi en temps réel</Text>
                <Text style={styles.mutedLeft}>Actualisé automatiquement · Balayez pour changer de section.</Text>
              </View>
              <View style={styles.liveBadge}>
                <View style={styles.liveDot} />
                <Text style={styles.liveText}>
                  {lastUpdatedAt
                    ? lastUpdatedAt.toLocaleTimeString(getRuntimeLocale(), { hour: '2-digit', minute: '2-digit', second: '2-digit' })
                    : 'Synchronisation…'}
                </Text>
              </View>
            </View>
            <ProviderDonutChart
              title={requestTitle(provider.category)}
              detail="Demandes en cours, terminées ou annulées"
              total={bookings.length}
              segments={bookingSegments}
              compact={width < 380}
            />
            <ProviderActivityChart
              services={services.length}
              activeBookings={activeBookings}
              completedBookings={completedBookings}
            />
          </>
        ) : null}
        {tab === 'services' ? (
          <>
            <Card title={`Catalogue ${categoryLabels[provider.category].toLowerCase()}`}>
              {services.length ? services.map((service) => (
                <View key={service.id} style={styles.listItem}>
                  <View style={styles.flex}>
                    <Text style={styles.itemTitle}>{service.name}</Text>
                    <Text style={styles.description}>{service.description}</Text>
                    <Text style={styles.itemMeta}>{service.price} {provider.currency} · {service.priceUnit}{service.durationMinutes ? ` · ${service.durationMinutes} min` : ''}</Text>
                    {Object.entries(service.details).map(([key, value]) => <Text key={key} style={styles.itemMeta}>{humanize(key)} : {formatValue(value)}</Text>)}
                  </View>
                  <Pressable accessibilityRole="button" accessibilityLabel={`Supprimer ${service.name}`} onPress={() => Alert.alert('Supprimer cette prestation ?', service.name, [{ text: 'Annuler', style: 'cancel' }, { text: 'Supprimer', style: 'destructive', onPress: () => void perform(async () => { await apiRequest(`/api/providers/me/services/${service.id}`, { ...headers, method: 'DELETE' }) }) }])}>
                    <Ionicons name="trash-outline" size={19} color={colors.primary} />
                  </Pressable>
                </View>
              )) : <Text style={styles.muted}>Votre catalogue est vide. Ajoutez vos premières prestations.</Text>}
            </Card>
            <Card title="Ajouter une prestation">
              <Field label="Nom de la prestation *" value={serviceName} onChangeText={setServiceName} placeholder="Ex. Coiffure de mariée" />
              <Field label="Description *" value={serviceDescription} onChangeText={setServiceDescription} placeholder="Décrivez ce qui est inclus" multiline />
              <Field label={`Tarif (${provider.currency}) *`} value={servicePrice} onChangeText={setServicePrice} placeholder="Ex. 150" keyboardType="decimal-pad" />
              <Field label="Unité du tarif *" value={serviceUnit} onChangeText={setServiceUnit} placeholder="Par personne, par véhicule…" />
              <Field label="Durée en minutes (facultatif)" value={serviceDuration} onChangeText={setServiceDuration} placeholder="Ex. 90" keyboardType="number-pad" />
              {serviceDetailFields(provider.category).map((field, index) => (
                field.boolean ? (
                  <BooleanField key={field.label} label={field.label} value={serviceBooleanDetail} onChange={setServiceBooleanDetail} />
                ) : (
                  <Field
                    key={field.label}
                    label={`${field.label} *`}
                    value={[serviceDetailOne, serviceDetailTwo][index]}
                    onChangeText={[setServiceDetailOne, setServiceDetailTwo][index]}
                    placeholder={field.placeholder}
                    keyboardType={field.numeric ? 'number-pad' : 'default'}
                  />
                )
              ))}
              <ActionButton label={saving ? 'Enregistrement…' : 'Ajouter au catalogue'} disabled={saving} onPress={addService} />
            </Card>
          </>
        ) : null}
        {tab === 'availability' ? (
          <>
            <Card title="Vos plages disponibles">
              {availability.length ? availability.map((slot) => (
                <View key={slot.id} style={styles.listItem}>
                  <View style={styles.flex}>
                    <Text style={styles.itemTitle}>{formatDateTime(slot.startAt)} – {formatDateTime(slot.endAt)}</Text>
                    {slot.note ? <Text style={styles.itemMeta}>{slot.note}</Text> : null}
                  </View>
                  <Pressable accessibilityRole="button" accessibilityLabel="Supprimer cette disponibilité" onPress={() => void perform(async () => { await apiRequest(`/api/providers/me/availability/${slot.id}`, { ...headers, method: 'DELETE' }) })}>
                    <Ionicons name="trash-outline" size={19} color={colors.primary} />
                  </Pressable>
                </View>
              )) : <Text style={styles.muted}>Aucune disponibilité enregistrée.</Text>}
            </Card>
            <Card title="Ajouter une disponibilité">
              <Text style={styles.fieldLabel}>Début *</Text>
              <DatePickerField value={availabilityStartDate} onChange={setAvailabilityStartDate} placeholder="Date de début" />
              <Field label="Heure de début * (HH:MM)" value={availabilityStartTime} onChangeText={setAvailabilityStartTime} placeholder="09:00" />
              <Text style={styles.fieldLabel}>Fin *</Text>
              <DatePickerField value={availabilityEndDate} onChange={setAvailabilityEndDate} placeholder="Date de fin" />
              <Field label="Heure de fin * (HH:MM)" value={availabilityEndTime} onChangeText={setAvailabilityEndTime} placeholder="17:00" />
              <Field label="Note (facultatif)" value={availabilityNote} onChangeText={setAvailabilityNote} placeholder="Ex. disponible sur rendez-vous" />
              <ActionButton label={saving ? 'Enregistrement…' : 'Enregistrer la disponibilité'} disabled={saving} onPress={addAvailability} />
            </Card>
          </>
        ) : null}
        {tab === 'requests' ? (
          <>
            <Card title={requestTitle(provider.category)}>
              {bookings.length ? bookings.map((booking) => (
                <View key={booking.id} style={styles.booking}>
                  <Text style={styles.itemTitle}>{booking.clientName} · {statusLabel(booking.status)}</Text>
                  <Text style={styles.itemMeta}>{booking.eventDate} à {booking.eventTime} · {booking.location}</Text>
                  <Text style={styles.itemMeta}>{booking.serviceName || 'Prestation non précisée'}{booking.guestCount ? ` · ${booking.guestCount} invités` : ''}</Text>
                  <Text style={styles.itemMeta}>{booking.clientEmail} · {booking.clientPhone}</Text>
                  {booking.notes ? <Text style={styles.description}>{booking.notes}</Text> : null}
                  {booking.quoteAmount !== null ? <Text style={styles.itemMeta}>Devis : {booking.quoteAmount} {provider.currency}</Text> : null}
                  <Field
                    label={`Montant du devis (${provider.currency})`}
                    value={quoteAmounts[booking.id] ?? ''}
                    onChangeText={(value) => setQuoteAmounts((current) => ({ ...current, [booking.id]: value }))}
                    placeholder="Ex. 250"
                    keyboardType="decimal-pad"
                  />
                  <ActionButton label="Envoyer / mettre à jour le devis" disabled={saving || !quoteAmounts[booking.id]} onPress={() => void perform(async () => {
                    await apiRequest(`/api/providers/me/bookings/${booking.id}`, {
                      ...headers,
                      method: 'PATCH',
                      body: { status: 'quoted', quoteAmount: Number(quoteAmounts[booking.id]) },
                    })
                  })} />
                  <View style={styles.actionRow}>
                    {(['confirmed', 'completed', 'cancelled'] as const).map((status) => (
                      <Pressable key={status} accessibilityRole="button" disabled={saving || booking.status === status} onPress={() => void perform(async () => {
                        await apiRequest(`/api/providers/me/bookings/${booking.id}`, { ...headers, method: 'PATCH', body: { status } })
                      })} style={[styles.statusButton, booking.status === status && styles.statusButtonActive]}>
                        <Text style={[styles.statusText, booking.status === status && styles.statusTextActive]}>{statusLabel(status)}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              )) : <Text style={styles.muted}>Aucune demande pour le moment. Enregistrez les demandes reçues pour suivre vos devis et réservations.</Text>}
            </Card>
            <Card title={newRequestTitle(provider.category)}>
              <Field label="Nom du client *" value={clientName} onChangeText={setClientName} placeholder="Nom complet" />
              <Field label="E-mail du client *" value={clientEmail} onChangeText={setClientEmail} placeholder="client@exemple.com" keyboardType="email-address" />
              <Field label="Téléphone du client *" value={clientPhone} onChangeText={setClientPhone} placeholder="+243..." keyboardType="phone-pad" />
              <Text style={styles.fieldLabel}>Date de l’événement *</Text>
              <DatePickerField value={eventDate} onChange={setEventDate} placeholder="Choisir la date" />
              <Field label="Heure de l’événement *" value={eventTime} onChangeText={setEventTime} placeholder="14:00" />
              <Field label="Lieu de l’événement *" value={eventLocation} onChangeText={setEventLocation} placeholder="Ville, adresse…" />
              {provider.category !== 'hair_salon' ? <Field label="Nombre d’invités *" value={guestCount} onChangeText={setGuestCount} placeholder="Ex. 150" keyboardType="number-pad" /> : null}
              {services.length ? (
                <View style={styles.servicePicker}>
                  <Text style={styles.fieldLabel}>Prestation concernée</Text>
                  {services.map((service) => (
                    <Pressable key={service.id} accessibilityRole="radio" accessibilityState={{ checked: bookingServiceId === service.id }} onPress={() => setBookingServiceId(bookingServiceId === service.id ? '' : service.id)} style={[styles.serviceOption, bookingServiceId === service.id && styles.choiceCardActive]}>
                      <Text style={styles.itemMeta}>{service.name}</Text>
                      <Ionicons name={bookingServiceId === service.id ? 'checkmark-circle' : 'ellipse-outline'} size={18} color={colors.primary} />
                    </Pressable>
                  ))}
                </View>
              ) : null}
              {bookingDetailFields(provider.category).map((field, index) => (
                field.boolean ? (
                  <BooleanField key={field.label} label={field.label} value={bookingBooleanDetail} onChange={setBookingBooleanDetail} />
                ) : (
                  <Field
                    key={field.label}
                    label={`${field.label} *`}
                    value={[bookingDetailOne, bookingDetailTwo, bookingDetailThree][index]}
                    onChangeText={[setBookingDetailOne, setBookingDetailTwo, setBookingDetailThree][index]}
                    placeholder={field.placeholder}
                    keyboardType={field.numeric ? 'number-pad' : 'default'}
                  />
                )
              ))}
              {provider.category === 'caterer' ? (
                <View style={styles.field}>
                  <Text style={styles.fieldLabel}>Mode de service *</Text>
                  {([
                    ['delivery', 'Livraison seule'],
                    ['staffed', 'Avec équipe de service'],
                  ] as const).map(([value, label]) => (
                    <Pressable key={value} accessibilityRole="radio" accessibilityState={{ checked: bookingServiceMode === value }} onPress={() => setBookingServiceMode(value)} style={[styles.serviceOption, bookingServiceMode === value && styles.choiceCardActive]}>
                      <Text style={styles.itemMeta}>{label}</Text>
                      <Ionicons name={bookingServiceMode === value ? 'checkmark-circle' : 'ellipse-outline'} size={18} color={colors.primary} />
                    </Pressable>
                  ))}
                </View>
              ) : null}
              <Field label="Notes" value={bookingNotes} onChangeText={setBookingNotes} placeholder="Précisions utiles…" multiline />
              <ActionButton label={saving ? 'Enregistrement…' : 'Enregistrer la demande'} disabled={saving} onPress={addBooking} />
            </Card>
          </>
        ) : null}
      </ScrollView>
      <View style={[styles.bottomNav, { minHeight: 58 + insets.bottom, paddingBottom: Math.max(insets.bottom, 8) }]}>
        {tabs.map((item) => {
          const active = tab === item.id
          return (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => setTab(item.id)}
              style={styles.navItem}
            >
              <Ionicons name={item.icon} size={20} color={active ? colors.primary : colors.muted} />
              <Text adjustsFontSizeToFit minimumFontScale={0.78} numberOfLines={1} style={[styles.navLabel, active && styles.navLabelActive]}>
                {tabLabel(provider.category, item.id)}
              </Text>
            </Pressable>
          )
        })}
      </View>
      <Animated.View
        pointerEvents={drawerOpen ? 'auto' : 'none'}
        style={[styles.drawerLayer, { opacity: backdropOpacity }]}
      >
        <Pressable
          accessibilityLabel="Fermer le menu"
          accessibilityRole="button"
          onPress={() => setDrawerOpen(false)}
          style={StyleSheet.absoluteFill}
        />
        <Animated.View
          style={[
            styles.drawer,
            { width: drawerWidth, transform: [{ translateX: drawerTranslateX }] },
          ]}
        >
          <View style={styles.drawerHeader}>
            <View style={styles.brandLockup}>
              <View style={styles.brandMark}><Text style={styles.brandMarkText}>W</Text></View>
              <View>
                <Text style={styles.drawerBrandName}>Wednora</Text>
                <Text style={styles.drawerCaption}>ESPACE PRESTATAIRE</Text>
              </View>
            </View>
            <Pressable
              accessibilityLabel="Fermer le menu"
              accessibilityRole="button"
              onPress={() => setDrawerOpen(false)}
              style={styles.drawerClose}
            >
              <Ionicons name="close" size={23} color="#FFFFFF" />
            </Pressable>
          </View>
          <View style={styles.drawerDivider} />
          <Text style={styles.drawerSectionTitle}>MON ESPACE</Text>
          {tabs.map((item) => (
            <ProviderDrawerAction
              key={item.id}
              icon={item.icon}
              label={tabLabel(provider.category, item.id)}
              active={tab === item.id}
              onPress={() => {
                setTab(item.id)
                setDrawerOpen(false)
              }}
            />
          ))}
          <ProviderDrawerAction
            icon="settings-outline"
            label="Paramètres"
            onPress={() => {
              setDrawerOpen(false)
              onOpenSettings()
            }}
          />
          <View style={styles.drawerDivider} />
          <ProviderDrawerAction
            icon="log-out-outline"
            label="Se déconnecter"
            onPress={() => {
              setDrawerOpen(false)
              onLogout()
            }}
          />
        </Animated.View>
      </Animated.View>
    </SafeAreaView>
  )
}

function serviceDetailFields(category: ProviderCategory): DetailField[] {
  if (category === 'hair_salon') return [
    { label: 'Type de coiffure', placeholder: 'Ex. Chignon de mariée' },
    { label: 'Nombre de personnes incluses', placeholder: 'Ex. 1', numeric: true },
    { label: 'Essai inclus ?', placeholder: '', boolean: true },
  ]
  if (category === 'caterer') return [
    { label: 'Type de menu', placeholder: 'Ex. Menu traditionnel' },
    { label: 'Options alimentaires', placeholder: 'Ex. végétarien, halal' },
  ]
  return [
    { label: 'Type de véhicule', placeholder: 'Ex. Berline' },
    { label: 'Capacité passagers', placeholder: 'Ex. 5', numeric: true },
    { label: 'Chauffeur inclus ?', placeholder: '', boolean: true },
  ]
}

function bookingDetailFields(category: ProviderCategory): DetailField[] {
  if (category === 'hair_salon') return [
    { label: 'Nombre de personnes à coiffer', placeholder: 'Ex. 3', numeric: true },
    { label: 'Essai demandé ?', placeholder: '', boolean: true },
  ]
  if (category === 'caterer') return [
    { label: 'Régimes et allergies', placeholder: 'Ex. végétarien, sans gluten' },
  ]
  return [
    { label: 'Adresse de prise en charge', placeholder: 'Adresse complète' },
    { label: 'Adresse de destination', placeholder: 'Adresse complète' },
    { label: 'Nombre de passagers', placeholder: 'Ex. 4', numeric: true },
    { label: 'Chauffeur demandé ?', placeholder: '', boolean: true },
  ]
}

function tabLabel(category: ProviderCategory, tab: Tab) {
  const labels: Record<ProviderCategory, Record<Tab, string>> = {
    hair_salon: {
      overview: 'Statistiques',
      services: 'Coiffures',
      availability: 'Planning',
      requests: 'Rendez-vous',
    },
    caterer: {
      overview: 'Statistiques',
      services: 'Menus',
      availability: 'Disponibilités',
      requests: 'Commandes',
    },
    vehicle_rental: {
      overview: 'Statistiques',
      services: 'Parc auto',
      availability: 'Calendrier',
      requests: 'Réservations',
    },
  }
  return labels[category][tab]
}

function requestTitle(category: ProviderCategory) {
  if (category === 'hair_salon') return 'Rendez-vous et demandes'
  if (category === 'caterer') return 'Commandes et demandes de devis'
  return 'Réservations et demandes'
}

function humanize(value: string) {
  return value.replace(/([A-Z])/g, ' $1').replace(/^./, (letter) => letter.toUpperCase())
}

function formatValue(value: string | number | boolean) {
  return typeof value === 'boolean' ? value ? 'Oui' : 'Non' : String(value)
}

function newRequestTitle(category: ProviderCategory) {
  if (category === 'hair_salon') return 'Enregistrer un rendez-vous reçu'
  if (category === 'caterer') return 'Enregistrer une commande reçue'
  return 'Enregistrer une demande de réservation'
}

function parseLocalDateTime(date: string, time: string): string | null {
  const parsed = new Date(`${date}T${time}:00`)
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString()
}

function formatDateTime(value: string) {
  return new Date(value).toLocaleString(getRuntimeLocale(), { dateStyle: 'medium', timeStyle: 'short' })
}

function statusLabel(status: string) {
  return ({
    request: 'Nouvelle',
    quoted: 'Devis envoyé',
    confirmed: 'Confirmée',
    completed: 'Terminée',
    cancelled: 'Annulée',
  } as Record<string, string>)[status] ?? status
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Une erreur inattendue est survenue.'
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return <View style={styles.card}><Text style={styles.cardTitle}>{title}</Text>{children}</View>
}

function ProviderDonutChart({
  title,
  detail,
  total,
  segments,
  compact,
}: {
  title: string
  detail: string
  total: number
  segments: ChartSegment[]
  compact: boolean
}) {
  const radius = 37
  const circumference = 2 * Math.PI * radius
  let offset = 0
  const chartSegments = segments.filter((segment) => segment.value > 0).map((segment) => {
    const length = circumference * (segment.value / total)
    const currentOffset = offset
    offset += length
    return { ...segment, length, offset: currentOffset }
  })

  return (
    <View style={styles.chartCard}>
      <View style={styles.chartHeading}>
        <View style={styles.chartIcon}>
          <Ionicons name="chatbubbles-outline" size={19} color={colors.primary} />
        </View>
        <View style={styles.flex}>
          <Text style={styles.chartTitle}>{title}</Text>
          <Text style={styles.chartDetail}>{detail}</Text>
        </View>
      </View>
      <View style={[styles.chartBody, compact && styles.chartBodyCompact]}>
        <View accessible accessibilityLabel={`${total} demandes au total`} style={styles.donutWrap}>
          <Svg width={108} height={108} viewBox="0 0 100 100">
            <Circle cx="50" cy="50" r={radius} fill="none" stroke="#E8EDF2" strokeWidth="12" />
            {chartSegments.map((segment) => (
              <Circle
                key={segment.label}
                cx="50"
                cy="50"
                r={radius}
                fill="none"
                stroke={segment.color}
                strokeWidth="12"
                strokeDasharray={`${segment.length} ${circumference}`}
                strokeDashoffset={-segment.offset}
                strokeLinecap="butt"
                transform="rotate(-90 50 50)"
              />
            ))}
          </Svg>
          <View pointerEvents="none" style={styles.donutCenter}>
            <Text numberOfLines={1} adjustsFontSizeToFit style={styles.donutValue}>{total}</Text>
            <Text style={styles.donutCaption}>demandes</Text>
          </View>
        </View>
        <View style={[styles.chartLegend, compact && styles.chartLegendCompact]}>
          {segments.map((segment) => (
            <View key={segment.label} style={styles.legendRow}>
              <View style={[styles.legendDot, { backgroundColor: segment.color }]} />
              <Text numberOfLines={1} style={styles.legendLabel}>{segment.label}</Text>
              <Text style={styles.legendValue}>{segment.value}</Text>
            </View>
          ))}
        </View>
      </View>
    </View>
  )
}

function ProviderActivityChart({
  services,
  activeBookings,
  completedBookings,
}: {
  services: number
  activeBookings: number
  completedBookings: number
}) {
  const rows = [
    { label: 'Prestations au catalogue', value: services, color: '#CE7419' },
    { label: 'Demandes en cours', value: activeBookings, color: '#4385DB' },
    { label: 'Demandes terminées', value: completedBookings, color: '#19966B' },
  ]
  const maxValue = Math.max(1, ...rows.map((row) => row.value))
  return (
    <View style={styles.chartCard}>
      <View style={styles.chartHeading}>
        <View style={[styles.chartIcon, styles.activityChartIcon]}>
          <Ionicons name="stats-chart-outline" size={19} color="#3267D5" />
        </View>
        <View style={styles.flex}>
          <Text style={styles.chartTitle}>Prestations et demandes</Text>
          <Text style={styles.chartDetail}>Volumes actualisés automatiquement</Text>
        </View>
      </View>
      {rows.map((row) => (
        <View key={row.label} style={styles.activityRow}>
          <View style={styles.activityLabelRow}>
            <Text style={styles.legendLabel}>{row.label}</Text>
            <Text style={styles.legendValue}>{row.value}</Text>
          </View>
          <View
            accessibilityRole="progressbar"
            accessibilityLabel={row.label}
            accessibilityValue={{ min: 0, max: maxValue, now: row.value }}
            style={styles.activityTrack}
          >
            <View style={[styles.activityFill, { width: `${row.value ? Math.max(8, row.value / maxValue * 100) : 0}%`, backgroundColor: row.color }]} />
          </View>
        </View>
      ))}
    </View>
  )
}

function ProviderDrawerAction({
  icon,
  label,
  active = false,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap
  label: string
  active?: boolean
  onPress: () => void
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[styles.drawerAction, active && styles.drawerActionActive]}
    >
      <Ionicons name={icon} size={19} color="#FFB84D" />
      <Text style={styles.drawerActionText}>{label}</Text>
      <Ionicons name="chevron-forward" size={16} color="#93A5B8" />
    </Pressable>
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
  keyboardType?: 'default' | 'number-pad' | 'decimal-pad' | 'email-address' | 'phone-pad'
  multiline?: boolean
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        autoCapitalize={keyboardType === 'email-address' ? 'none' : 'sentences'}
        keyboardType={keyboardType}
        multiline={multiline}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.outline}
        style={[styles.input, multiline && styles.multiline]}
        value={value}
      />
    </View>
  )
}

function BooleanField({
  label,
  value,
  onChange,
}: {
  label: string
  value: boolean | null
  onChange: (value: boolean) => void
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <View style={styles.booleanRow}>
        {([['yes', 'Oui', true], ['no', 'Non', false]] as const).map(([id, title, nextValue]) => (
          <Pressable key={id} accessibilityRole="radio" accessibilityState={{ checked: value === nextValue }} onPress={() => onChange(nextValue)} style={[styles.booleanOption, value === nextValue && styles.choiceCardActive]}>
            <Text style={styles.itemMeta}>{title}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  )
}

function ActionButton({
  label,
  onPress,
  disabled = false,
  secondary = false,
}: {
  label: string
  onPress: () => void
  disabled?: boolean
  secondary?: boolean
}) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[styles.button, secondary && styles.secondaryButton, disabled && styles.disabled]}>
      <Text style={[styles.buttonText, secondary && styles.secondaryButtonText]}>{label}</Text>
    </Pressable>
  )
}

const styles = createThemedStyles(() => StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background, padding: 24, gap: 14 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 12, gap: 10, backgroundColor: colors.surface },
  menuButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: colors.white },
  flex: { flex: 1 },
  brandLockup: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 9 },
  brandMark: { width: 39, height: 39, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFB84D' },
  brandMarkText: { color: '#172B3F', fontFamily: 'PlayfairDisplay_600SemiBold', fontSize: 24 },
  brandName: { color: colors.ink, fontFamily: 'PlayfairDisplay_600SemiBold', fontSize: 16 },
  eyebrow: { color: colors.primary, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 8, letterSpacing: 1.2, marginTop: 1 },
  title: { color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 12, marginTop: 1 },
  logout: { width: 40, height: 40, justifyContent: 'center', alignItems: 'center', borderRadius: 14, backgroundColor: colors.white },
  scroll: { flex: 1 },
  content: { width: '100%', maxWidth: 760, alignSelf: 'center', paddingTop: 16, paddingBottom: 32, gap: 14 },
  liveHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 3 },
  sectionTitle: { color: colors.ink, fontFamily: 'PlayfairDisplay_500Medium', fontSize: 18 },
  mutedLeft: { color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 10, lineHeight: 15, marginTop: 3 },
  liveBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 20, backgroundColor: '#E7F3EB', paddingHorizontal: 9, paddingVertical: 7 },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#19966B' },
  liveText: { color: '#28714A', fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 9 },
  card: { backgroundColor: colors.white, borderRadius: 20, padding: 16, gap: 12, borderWidth: 1, borderColor: colors.outlineSoft },
  cardTitle: { color: colors.ink, fontFamily: 'PlayfairDisplay_500Medium', fontSize: 18 },
  description: { color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 11, lineHeight: 18 },
  muted: { color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 11, lineHeight: 18, textAlign: 'center' },
  chartCard: { borderWidth: 1, borderColor: colors.outlineSoft, borderRadius: 20, padding: 14, gap: 14, backgroundColor: colors.white },
  chartHeading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  chartIcon: { width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFF1E1' },
  activityChartIcon: { backgroundColor: '#EAF0FF' },
  chartTitle: { color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 13 },
  chartDetail: { color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 10, marginTop: 2 },
  chartBody: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  chartBodyCompact: { flexDirection: 'column', alignItems: 'stretch' },
  donutWrap: { width: 108, height: 108, alignItems: 'center', justifyContent: 'center' },
  donutCenter: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  donutValue: { color: colors.ink, fontFamily: 'PlayfairDisplay_600SemiBold', fontSize: 19 },
  donutCaption: { color: colors.muted, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 8 },
  chartLegend: { flex: 1, gap: 9 },
  chartLegendCompact: { width: '100%' },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  legendDot: { width: 8, height: 8, borderRadius: 4 },
  legendLabel: { flex: 1, color: colors.muted, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 10 },
  legendValue: { color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 10 },
  activityRow: { gap: 6 },
  activityLabelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  activityTrack: { height: 9, overflow: 'hidden', borderRadius: 6, backgroundColor: colors.surfaceHigh },
  activityFill: { height: '100%', borderRadius: 6 },
  listItem: { flexDirection: 'row', gap: 12, paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.outlineSoft },
  itemTitle: { color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 12 },
  itemMeta: { color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 10, lineHeight: 15 },
  field: { gap: 5 },
  fieldLabel: { color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 10 },
  input: { minHeight: 46, borderWidth: 1, borderColor: colors.outlineSoft, borderRadius: 12, paddingHorizontal: 12, color: colors.ink, backgroundColor: colors.white, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 11 },
  multiline: { minHeight: 78, paddingTop: 10, textAlignVertical: 'top' },
  button: { minHeight: 46, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary, paddingHorizontal: 16, borderRadius: 13, marginTop: 4 },
  buttonText: { color: colors.white, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 11 },
  secondaryButton: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.outlineSoft },
  secondaryButtonText: { color: colors.primary },
  disabled: { opacity: 0.55 },
  booking: { gap: 6, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.outlineSoft },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 5 },
  statusButton: { borderRadius: 14, borderWidth: 1, borderColor: colors.outlineSoft, paddingHorizontal: 9, paddingVertical: 7 },
  statusButtonActive: { borderColor: colors.primary, backgroundColor: colors.roseLight },
  statusText: { color: colors.muted, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 9 },
  statusTextActive: { color: colors.primary },
  servicePicker: { gap: 5 },
  serviceOption: { minHeight: 40, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 10, borderRadius: 10, borderWidth: 1, borderColor: colors.outlineSoft },
  choiceCardActive: { borderColor: colors.primary, backgroundColor: colors.roseLight },
  booleanRow: { flexDirection: 'row', gap: 8 },
  booleanOption: { flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 10, borderWidth: 1, borderColor: colors.outlineSoft },
  bottomNav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', backgroundColor: colors.white, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.outlineSoft, paddingHorizontal: 2, paddingTop: 7 },
  navItem: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: 6 },
  navLabel: { color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 8, lineHeight: 12 },
  navLabelActive: { color: colors.primary, fontFamily: 'PlusJakartaSans_600SemiBold' },
  drawerLayer: { ...StyleSheet.absoluteFill, zIndex: 20, elevation: 12, justifyContent: 'flex-start' },
  drawer: { height: '100%', paddingHorizontal: 20, paddingTop: 22, backgroundColor: '#172B3F', borderTopRightRadius: 22, borderBottomRightRadius: 22 },
  drawerHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  drawerBrandName: { color: colors.white, fontFamily: 'PlayfairDisplay_600SemiBold', fontSize: 21 },
  drawerCaption: { color: '#B9C6D1', fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 8, letterSpacing: 1 },
  drawerClose: { width: 38, height: 38, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.1)' },
  drawerDivider: { height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.2)', marginVertical: 18 },
  drawerSectionTitle: { color: '#FFB84D', fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 9, letterSpacing: 1.4, marginBottom: 10 },
  drawerAction: { minHeight: 50, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 10, borderRadius: 13 },
  drawerActionActive: { backgroundColor: 'rgba(255,255,255,0.1)' },
  drawerActionText: { flex: 1, color: colors.white, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 12 },
  error: { color: '#A22F22', backgroundColor: '#FCE8E5', borderRadius: 12, padding: 12, fontSize: 12, lineHeight: 17 },
}));
