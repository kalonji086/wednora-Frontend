import { useCallback, useEffect, useRef, useState } from 'react'
import {
  AppState,
  AccessibilityInfo,
  ActivityIndicator,
  Animated,
  Easing,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native'
import { LocalizedText as Text } from '../components/LocalizedText'
import AdminAnnouncements from '../components/AdminAnnouncements'
import NotificationBell from '../components/NotificationBell'
import { Ionicons } from '@expo/vector-icons'
import Svg, { Circle } from 'react-native-svg'
import { apiRequest } from '../lib/api'
import type { GuestListEntry, WeddingBudget, WeddingSummary } from '../lib/types'
import { getRuntimeLocale } from '../i18n'
import { useAppPreferences } from '../preferences/AppPreferencesContext'
import { adminColors as colors, createThemedStyles } from '../theme'

type DashboardRoute = 'home' | 'budget' | 'guests' | 'services' | 'studio' | 'invitation-builder' | 'support' | 'collaboration' | 'checkin' | 'settings'
type StudioTab = 'editor' | 'assets' | 'published'
type ChartSegment = { label: string; value: number; color: string }

export default function DashboardScreen({
  wedding,
  accessToken,
  welcomeEmailStatus,
  onNavigate,
  onStudioTab,
  onLogout,
}: {
  wedding: WeddingSummary
  accessToken: string
  welcomeEmailStatus: 'sent' | 'failed' | 'unknown' | null
  onNavigate: (screen: DashboardRoute) => void
  onStudioTab: (tab: StudioTab) => void
  onLogout: () => void
}) {
  const [budget, setBudget] = useState<WeddingBudget | null>(null)
  const [guests, setGuests] = useState<GuestListEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [lastUpdatedAt, setLastUpdatedAt] = useState<Date | null>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [reduceMotion, setReduceMotion] = useState(false)
  const { preferences } = useAppPreferences()
  const refreshInFlight = useRef(false)
  const loadRequestId = useRef(0)
  const { width } = useWindowDimensions()
  const drawerWidth = Math.min(320, Math.round(width * 0.84))
  const drawerTranslateX = useRef(new Animated.Value(-320)).current
  const backdropOpacity = useRef(new Animated.Value(0)).current

  useEffect(() => {
    const animation = Animated.parallel([
      Animated.timing(drawerTranslateX, {
        toValue: drawerOpen ? 0 : -drawerWidth,
        duration: 230,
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

  const celebrationProgress = useRef(new Animated.Value(0)).current
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion)
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion)
    let active = true
    let timeout: ReturnType<typeof setTimeout>
    const scheduleBurst = () => {
      timeout = setTimeout(() => {
        if (!active) return
        if (reduceMotion) {
          scheduleBurst()
          return
        }
        celebrationProgress.setValue(0)
        Animated.sequence([
          Animated.timing(celebrationProgress, {
            toValue: 1,
            duration: 850,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.timing(celebrationProgress, {
            toValue: 0,
            duration: 450,
            easing: Easing.in(Easing.quad),
            useNativeDriver: true,
          }),
        ]).start(({ finished }) => {
          if (finished && active) scheduleBurst()
        })
      }, 10_000)
    }
    scheduleBurst()
    return () => {
      active = false
      clearTimeout(timeout)
      celebrationProgress.stopAnimation()
      subscription.remove()
    }
  }, [celebrationProgress, reduceMotion])

  const load = useCallback(async (silent = false) => {
    if (refreshInFlight.current) return
    const requestId = ++loadRequestId.current
    refreshInFlight.current = true
    if (!silent) {
      setLoading(true)
      setError('')
    }
    try {
      const [budgetResult, guestResult] = await Promise.all([
        apiRequest<WeddingBudget>(`/api/weddings/${wedding.id}/budget`, { token: accessToken }),
        apiRequest<{ guests: GuestListEntry[] }>(`/api/weddings/${wedding.id}/guests`, {
          token: accessToken,
        }),
      ])
      if (requestId !== loadRequestId.current) return
      setBudget(budgetResult)
      setGuests(guestResult.guests)
      setError('')
      setLastUpdatedAt(new Date())
    } catch (requestError) {
      if (requestId === loadRequestId.current) setError(errorMessage(requestError))
    } finally {
      if (requestId === loadRequestId.current) {
        if (!silent) setLoading(false)
        refreshInFlight.current = false
      }
    }
  }, [accessToken, wedding.id])

  useEffect(() => {
    void load()
    const refresh = () => {
      if (AppState.currentState === 'active') void load(true)
    }
    const interval = setInterval(refresh, 15_000)
    const appStateSubscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') void load(true)
    })
    return () => {
      loadRequestId.current += 1
      refreshInFlight.current = false
      clearInterval(interval)
      appStateSubscription.remove()
    }
  }, [load])

  const attending = guests.filter((guest) => guest.attending === true).length
  const pending = guests.filter((guest) => guest.attending === null).length
  const declined = guests.filter((guest) => guest.attending === false).length
  const invitationsSent = guests.filter((guest) => guest.invitation_email_status === 'sent').length
  const invitationsPending = guests.filter((guest) =>
    guest.invitation_email_status === 'scheduled' || guest.invitation_email_status === 'sending',
  ).length
  const invitationsFailed = guests.filter((guest) => guest.invitation_email_status === 'failed').length
  const invitationsUnscheduled = guests.filter((guest) => guest.invitation_email_status === 'not_scheduled').length
  const eventDate = wedding.event_date
    ? new Date(`${wedding.event_date}T00:00:00`)
    : null
  const daysUntilEvent =
    eventDate && !Number.isNaN(eventDate.getTime())
      ? Math.ceil((eventDate.getTime() - new Date().setHours(0, 0, 0, 0)) / 86_400_000)
      : null
  const navigateFromDrawer = (screen: DashboardRoute, studioTab?: StudioTab) => {
    setDrawerOpen(false)
    if (studioTab) onStudioTab(studioTab)
    onNavigate(screen)
  }

  return (
    <View style={styles.screen}>
      <View style={styles.topbar}>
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
          <View>
            <Text style={styles.brandName}>Wednora</Text>
            <Text style={styles.brandCaption}>ESPACE MARIÉS</Text>
          </View>
        </View>
        <NotificationBell accessToken={accessToken} />
      </View>
      <CelebrationBurst progress={celebrationProgress} />
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        <AdminAnnouncements accessToken={accessToken} />
        <View style={styles.hero}>
          <Text style={styles.eyebrow}>VOTRE ESPACE MARIÉS</Text>
          <Text style={styles.title}>Bienvenue</Text>
          <Text style={styles.weddingName}>{wedding.name}</Text>
          <Text style={styles.date}>
            {eventDate && !Number.isNaN(eventDate.getTime())
              ? eventDate.toLocaleDateString(preferences.language === 'en' ? 'en-US' : getRuntimeLocale(), {
                  weekday: 'long',
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                })
              : 'Ajoutez la date de votre mariage pour suivre le compte à rebours.'}
          </Text>
          {daysUntilEvent !== null ? (
            <View style={styles.countdown}>
              <Ionicons name="hourglass-outline" size={17} color={colors.white} />
              <Text style={styles.countdownText}>
                {daysUntilEvent < 0
                  ? 'Votre belle journée a eu lieu'
                  : daysUntilEvent === 0
                    ? 'C’est le grand jour !'
                    : preferences.language === 'en' ? `${daysUntilEvent} days to go` : `J - ${daysUntilEvent}`}
              </Text>
            </View>
          ) : null}
        </View>
        {welcomeEmailStatus === 'sent' ? (
          <View style={styles.successCard}>
            <Ionicons name="mail-open-outline" size={18} color={colors.sage} />
            <Text style={styles.successText}>Votre compte est créé et l’e-mail de bienvenue a été envoyé.</Text>
          </View>
        ) : null}
        {welcomeEmailStatus === 'failed' || welcomeEmailStatus === 'unknown' ? (
          <View style={styles.warningCard}>
            <Ionicons name="warning-outline" size={18} color="#8A5A10" />
            <Text style={styles.warningText}>
              {welcomeEmailStatus === 'failed'
                ? 'Votre compte est créé et vous êtes connecté, mais l’e-mail de bienvenue n’a pas été envoyé.'
                : 'Vous êtes connecté, mais l’envoi de l’e-mail de bienvenue n’a pas pu être confirmé.'}
              {' '}Vérifiez aussi vos courriers indésirables.
            </Text>
          </View>
        ) : null}

        {error ? (
          <View style={styles.errorCard}>
            <Text style={styles.errorText}>{error}</Text>
            <Pressable accessibilityRole="button" onPress={() => void load()}>
              <Text style={styles.retry}>Réessayer</Text>
            </Pressable>
          </View>
        ) : null}

        {loading ? (
          <ActivityIndicator color={colors.primary} style={styles.loader} />
        ) : (
          <>
            <View style={styles.metrics}>
              <MetricCard
                label="Invités"
                value={String(guests.length)}
                detail={`${attending} confirmé(s) · ${pending} en attente`}
                icon="people-outline"
              />
              <MetricCard
                label="Budget disponible"
                value={formatMoney(budget?.summary.availableAmount ?? 0, budget?.currencyCode ?? 'EUR')}
                detail={`${formatMoney(budget?.summary.paidAmount ?? 0, budget?.currencyCode ?? 'EUR')} déjà réglés`}
                icon="wallet-outline"
              />
            </View>

            <View style={styles.chartsSectionHeader}>
              <View style={styles.chartsSectionCopy}>
                <Text style={styles.sectionTitle}>Suivi des modules</Text>
                <Text style={styles.chartsSectionDetail}>Les graphiques se mettent à jour automatiquement.</Text>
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
            <BudgetModuleChart budget={budget} />
            <DonutModuleChart
              title="Faire-part"
              detail={`Suivi des envois · ${guests.length} invité(s)`}
              icon="mail-open-outline"
              accentColor="#CE7419"
              accentBackground="#FFF1E1"
              centerValue={String(invitationsSent)}
              centerLabel="envoyés"
              segments={[
                { label: 'Envoyés', value: invitationsSent, color: '#19966B' },
                { label: 'Programmés', value: invitationsPending, color: '#4385DB' },
                { label: 'Échecs', value: invitationsFailed, color: '#D85D73' },
                { label: 'À préparer', value: invitationsUnscheduled, color: '#96A2AE' },
              ]}
            />

            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Continuer l’organisation</Text>
            </View>
            <ActionCard
              icon="people-outline"
              title="Invités & invitations"
              detail="Gérez les réponses, les tables et les boissons."
              onPress={() => onNavigate('guests')}
            />
            <ActionCard
              icon="mail-open-outline"
              title="Créer un faire-part"
              detail="Choisissez un modèle, ajoutez vos invités et préparez l’envoi."
              onPress={() => onNavigate('invitation-builder')}
            />
            <ActionCard
              icon="briefcase-outline"
              title="Trouver un prestataire"
              detail="Comparez les services disponibles et ajoutez vos demandes au budget."
              onPress={() => onNavigate('services')}
            />
            <ActionCard
              icon="card-outline"
              title="Budget & prestataires"
              detail="Suivez les dépenses et les paiements."
              onPress={() => onNavigate('budget')}
            />
            <ActionCard
              icon="color-palette-outline"
              title="Studio de faire-part"
              detail="Personnalisez votre modèle de mariage."
              onPress={() => {
                onStudioTab('editor')
                onNavigate('studio')
              }}
            />
            <ActionCard
              icon="people-circle-outline"
              title="Co-organisation"
              detail="Invitez votre épouse, déléguez des tâches et échangez avec les invités."
              onPress={() => onNavigate('collaboration')}
            />
            <DonutModuleChart
              title="Réponses RSVP en temps réel"
              detail="Suivi actualisé automatiquement"
              icon="people-outline"
              accentColor="#3267D5"
              accentBackground="#EAF0FF"
              centerValue={String(guests.length)}
              centerLabel="invités"
              segments={[
                { label: 'Acceptées', value: attending, color: '#19966B' },
                { label: 'En attente', value: pending, color: '#D89720' },
                { label: 'Déclinées', value: declined, color: '#D85D73' },
              ]}
            />
            <ActionCard
              icon="help-circle-outline"
              title="Centre d’aide"
              detail="Consultez la FAQ ou contactez l’équipe Wednora."
              onPress={() => onNavigate('support')}
            />
          </>
        )}
      </ScrollView>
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
                <Text style={styles.drawerCaption}>VOTRE ESPACE MARIÉS</Text>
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
          <Text style={styles.drawerSectionTitle}>ORGANISATION</Text>
          <DrawerAction icon="home-outline" label="Tableau de bord" onPress={() => navigateFromDrawer('home')} />
          <DrawerAction icon="people-outline" label="Invités & boissons" onPress={() => navigateFromDrawer('guests')} />
          <DrawerAction icon="scan-outline" label="Accueil & placement" onPress={() => navigateFromDrawer('checkin')} />
          <DrawerAction icon="wallet-outline" label="Budget & prestataires" onPress={() => navigateFromDrawer('budget')} />
          <DrawerAction icon="briefcase-outline" label="Services prestataires" onPress={() => navigateFromDrawer('services')} />
          <DrawerAction icon="mail-open-outline" label="Créer un faire-part" onPress={() => navigateFromDrawer('invitation-builder')} />
          <DrawerAction icon="color-palette-outline" label="Studio de faire-part" onPress={() => navigateFromDrawer('studio', 'editor')} />
          <DrawerAction icon="people-circle-outline" label="Co-organisation" onPress={() => navigateFromDrawer('collaboration')} />
          <DrawerAction icon="help-circle-outline" label="Centre d’aide" onPress={() => navigateFromDrawer('support')} />
          <DrawerAction icon="settings-outline" label="Paramètres" onPress={() => navigateFromDrawer('settings')} />
          <View style={styles.drawerDivider} />
          <DrawerAction icon="log-out-outline" label="Se déconnecter" onPress={onLogout} />
        </Animated.View>
      </Animated.View>
    </View>
  )
}

function CelebrationBurst({ progress }: { progress: Animated.Value }) {
  const particleColors = ['#FFB84D', '#F28A2E', '#F5D276', '#FFFFFF', '#E98760', '#FFD98A']
  return (
    <View pointerEvents="none" style={styles.celebrationLayer}>
      <Animated.View
        style={[
          styles.celebrationOrb,
          {
            opacity: progress.interpolate({ inputRange: [0, 0.1, 0.8, 1], outputRange: [0.85, 1, 0.65, 0] }),
            transform: [{ scale: progress.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0.7, 1.15, 0.85] }) }],
          },
        ]}
      />
      {particleColors.map((color, index) => {
        const angle = (Math.PI * 2 * index) / particleColors.length
        const distance = 25 + (index % 3) * 9
        return (
          <Animated.View
            key={index}
            style={[
              styles.celebrationParticle,
              {
                backgroundColor: color,
                opacity: progress.interpolate({ inputRange: [0, 0.12, 0.75, 1], outputRange: [0, 1, 0.8, 0] }),
                transform: [
                  { translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(angle) * distance] }) },
                  { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [0, Math.sin(angle) * distance] }) },
                  { rotate: progress.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${index % 2 ? 150 : -150}deg`] }) },
                  { scale: progress.interpolate({ inputRange: [0, 0.18, 1], outputRange: [0.2, 1, 0.7] }) },
                ],
              },
            ]}
          />
        )
      })}
    </View>
  )
}

function DrawerAction({
  icon,
  label,
  onPress,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name']
  label: string
  onPress: () => void
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.drawerAction}>
      <Ionicons name={icon} size={19} color="#FFB84D" />
      <Text style={styles.drawerActionText}>{label}</Text>
      <Ionicons name="chevron-forward" size={16} color="#93A5B8" />
    </Pressable>
  )
}

function MetricCard({
  label,
  value,
  detail,
  icon,
}: {
  label: string
  value: string
  detail: string
  icon: React.ComponentProps<typeof Ionicons>['name']
}) {
  return (
    <View style={styles.metricCard}>
      <View style={styles.metricIcon}>
        <Ionicons name={icon} size={19} color={colors.primary} />
      </View>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text numberOfLines={1} adjustsFontSizeToFit style={styles.metricValue}>{value}</Text>
      <Text style={styles.metricDetail}>{detail}</Text>
    </View>
  )
}

function DonutModuleChart({
  title,
  detail,
  icon,
  accentColor,
  accentBackground,
  centerValue,
  centerLabel,
  segments,
}: {
  title: string
  detail: string
  icon: React.ComponentProps<typeof Ionicons>['name']
  accentColor: string
  accentBackground: string
  centerValue: string
  centerLabel: string
  segments: ChartSegment[]
}) {
  const total = segments.reduce((sum, segment) => sum + Math.max(0, segment.value), 0)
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
        <View style={[styles.chartIcon, { backgroundColor: accentBackground }]}>
          <Ionicons name={icon} size={19} color={accentColor} />
        </View>
        <View style={styles.chartHeadingCopy}>
          <Text style={styles.chartTitle}>{title}</Text>
          <Text style={styles.chartDetail}>{detail}</Text>
        </View>
        <View style={[styles.moduleAccent, { backgroundColor: accentColor }]} />
      </View>
      <View style={styles.chartBody}>
        <View accessible accessibilityLabel={`${title}: ${centerValue} ${centerLabel}`} style={styles.donutWrap}>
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
            <Text numberOfLines={1} adjustsFontSizeToFit style={styles.donutValue}>{centerValue}</Text>
            <Text style={styles.donutCaption}>{centerLabel}</Text>
          </View>
        </View>
        <View style={styles.chartLegend}>
          {segments.map((segment) => (
            <View key={segment.label} style={styles.legendRow}>
              <View style={[styles.legendDot, { backgroundColor: segment.color }]} />
              <Text numberOfLines={1} style={styles.legendLabel}>{segment.label}</Text>
              <Text style={styles.legendValue}>{formatCount(segment.value)}</Text>
            </View>
          ))}
        </View>
      </View>
    </View>
  )
}

function BudgetModuleChart({ budget }: { budget: WeddingBudget | null }) {
  const summary = budget?.summary
  const segments = [
    { label: 'Déjà payé', value: Math.max(0, summary?.paidAmount ?? 0), color: '#19966B' },
    { label: 'À régler', value: Math.max(0, summary?.remainingToPay ?? 0), color: '#D89720' },
    { label: 'Disponible', value: Math.max(0, summary?.availableAmount ?? 0), color: '#7A61D1' },
  ]
  const total = segments.reduce((sum, segment) => sum + segment.value, 0)
  const currency = budget?.currencyCode ?? 'EUR'

  return (
    <View style={styles.chartCard}>
      <View style={styles.chartHeading}>
        <View style={[styles.chartIcon, styles.budgetIcon]}>
          <Ionicons name="wallet-outline" size={19} color="#7154C8" />
        </View>
        <View style={styles.chartHeadingCopy}>
          <Text style={styles.chartTitle}>Budget & prestataires</Text>
          <Text style={styles.chartDetail}>Répartition des dépenses et du disponible</Text>
        </View>
        <View style={[styles.moduleAccent, styles.budgetAccent]} />
      </View>
      <View
        accessibilityRole="progressbar"
        accessibilityLabel={`Montant budgété ${formatMoney(summary?.totalAmount ?? 0, currency)}`}
        accessibilityValue={{ min: 0, max: Math.max(0, total), now: Math.max(0, summary?.committedAmount ?? 0) }}
        style={styles.budgetBar}
      >
        {total > 0
          ? segments.filter((segment) => segment.value > 0).map((segment) => (
            <View
              key={segment.label}
              style={[styles.budgetBarSegment, { flex: segment.value, backgroundColor: segment.color }]}
            />
          ))
          : <View style={styles.budgetBarEmpty} />}
      </View>
      <View style={styles.budgetTotalRow}>
        <Text style={styles.budgetTotalLabel}>Budget prévu</Text>
        <Text style={styles.budgetTotalValue}>{formatMoney(summary?.totalAmount ?? 0, currency)}</Text>
      </View>
      <View style={styles.budgetLegend}>
        {segments.map((segment) => (
          <View key={segment.label} style={styles.budgetLegendItem}>
            <View style={styles.budgetLegendLabel}>
              <View style={[styles.legendDot, { backgroundColor: segment.color }]} />
              <Text numberOfLines={1} style={styles.legendLabel}>{segment.label}</Text>
            </View>
            <Text style={styles.budgetLegendValue}>{formatMoney(segment.value, currency)}</Text>
          </View>
        ))}
      </View>
    </View>
  )
}

function ActionCard({
  icon,
  title,
  detail,
  onPress,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name']
  title: string
  detail: string
  onPress: () => void
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.actionCard}>
      <View style={styles.actionIcon}>
        <Ionicons name={icon} size={20} color={colors.primary} />
      </View>
      <View style={styles.actionCopy}>
        <Text style={styles.actionTitle}>{title}</Text>
        <Text style={styles.actionDetail}>{detail}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.outline} />
    </Pressable>
  )
}

function formatMoney(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat(getRuntimeLocale(), { style: 'currency', currency }).format(amount)
  } catch {
    return `${amount.toLocaleString(getRuntimeLocale())} ${currency}`
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Une erreur inattendue est survenue.'
}

function formatCount(value: number): string {
  return new Intl.NumberFormat(getRuntimeLocale()).format(value)
}

const styles = createThemedStyles(() => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  topbar: {
    minHeight: 68,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    backgroundColor: colors.white,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.outlineSoft,
  },
  menuButton: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceHigh,
  },
  brandLockup: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandMark: {
    width: 39,
    height: 39,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFB84D',
  },
  brandMarkText: { color: '#172B3F', fontFamily: 'PlayfairDisplay_600SemiBold', fontSize: 24 },
  brandName: { color: colors.ink, fontFamily: 'PlayfairDisplay_600SemiBold', fontSize: 18 },
  brandCaption: { color: colors.muted, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 8, letterSpacing: 1.15 },
  scroll: { flex: 1 },
  content: { width: '100%', maxWidth: 760, alignSelf: 'center', padding: 16, paddingBottom: 30, gap: 16 },
  hero: { backgroundColor: '#172B3F', borderRadius: 24, padding: 22, gap: 7 },
  eyebrow: { color: '#FFB84D', fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 10, letterSpacing: 1.7 },
  title: { color: colors.white, fontFamily: 'PlayfairDisplay_600SemiBold', fontSize: 31, lineHeight: 38 },
  weddingName: { color: colors.white, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 17 },
  date: { color: '#DCE5EB', fontFamily: 'PlusJakartaSans_400Regular', fontSize: 13, lineHeight: 20 },
  countdown: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8, backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: 18, paddingHorizontal: 13, paddingVertical: 9 },
  countdownText: { color: colors.white, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 12 },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  metricCard: { flex: 1, minWidth: 145, minHeight: 148, backgroundColor: colors.white, borderRadius: 22, borderWidth: 1, borderColor: colors.outlineSoft, padding: 15, gap: 8 },
  metricIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.roseLight, alignItems: 'center', justifyContent: 'center' },
  metricLabel: { color: colors.muted, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 11 },
  metricValue: { color: colors.ink, fontFamily: 'PlayfairDisplay_600SemiBold', fontSize: 22 },
  metricDetail: { color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 10, lineHeight: 15 },
  sectionHeader: { marginTop: 4 },
  sectionTitle: { color: colors.ink, fontFamily: 'PlayfairDisplay_500Medium', fontSize: 22 },
  chartsSectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 5 },
  chartsSectionCopy: { flex: 1, gap: 3 },
  chartsSectionDetail: { color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 10 },
  liveBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 14, paddingHorizontal: 9, paddingVertical: 6, backgroundColor: '#E8F5EE' },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#19966B' },
  liveText: { color: '#28714A', fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 9 },
  chartCard: { borderWidth: 1, borderColor: colors.outlineSoft, borderRadius: 20, padding: 14, gap: 14, backgroundColor: colors.white },
  chartHeading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  chartIcon: { width: 38, height: 38, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  chartHeadingCopy: { flex: 1, gap: 2 },
  chartTitle: { color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 13 },
  chartDetail: { color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 10 },
  moduleAccent: { width: 8, height: 8, borderRadius: 4 },
  chartBody: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  donutWrap: { width: 108, height: 108, alignItems: 'center', justifyContent: 'center' },
  donutCenter: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  donutValue: { maxWidth: 74, color: colors.ink, fontFamily: 'PlayfairDisplay_600SemiBold', fontSize: 20 },
  donutCaption: { color: colors.muted, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 9 },
  chartLegend: { flex: 1, gap: 9 },
  legendRow: { minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 7 },
  legendDot: { width: 8, height: 8, flex: 0, borderRadius: 4 },
  legendLabel: { flex: 1, color: colors.muted, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 10 },
  legendValue: { color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 10 },
  budgetIcon: { backgroundColor: '#F0ECFF' },
  budgetAccent: { backgroundColor: '#7154C8' },
  budgetBar: { height: 12, flexDirection: 'row', overflow: 'hidden', borderRadius: 8, backgroundColor: '#E8EDF2' },
  budgetBarSegment: { height: '100%' },
  budgetBarEmpty: { flex: 1, backgroundColor: '#E8EDF2' },
  budgetTotalRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  budgetTotalLabel: { color: colors.muted, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 10 },
  budgetTotalValue: { color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 12 },
  budgetLegend: { gap: 8 },
  budgetLegendItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  budgetLegendLabel: { flexDirection: 'row', alignItems: 'center', gap: 7, flex: 1 },
  budgetLegendValue: { color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 10 },
  actionCard: { minHeight: 76, flexDirection: 'row', alignItems: 'center', gap: 13, backgroundColor: colors.white, borderRadius: 20, borderWidth: 1, borderColor: colors.outlineSoft, padding: 15 },
  actionIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  actionCopy: { flex: 1, gap: 3 },
  actionTitle: { color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 13 },
  actionDetail: { color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 11, lineHeight: 16 },
  errorCard: { backgroundColor: '#FCE8E5', borderRadius: 14, padding: 12, gap: 6 },
  successCard: { flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: colors.sageLight, borderRadius: 14, padding: 12 },
  warningCard: { flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: '#FFF0D6', borderRadius: 14, padding: 12 },
  successText: { flex: 1, color: colors.sage, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 11, lineHeight: 16 },
  warningText: { flex: 1, color: '#75501D', fontFamily: 'PlusJakartaSans_500Medium', fontSize: 11, lineHeight: 16 },
  errorText: { color: '#A22F22', fontFamily: 'PlusJakartaSans_500Medium', fontSize: 11 },
  retry: { color: colors.primary, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 11 },
  loader: { marginVertical: 28 },
  drawerLayer: { ...StyleSheet.absoluteFill, zIndex: 20, elevation: 12, justifyContent: 'flex-start' },
  drawer: {
    height: '100%',
    paddingHorizontal: 20,
    paddingTop: 22,
    backgroundColor: '#172B3F',
    borderTopRightRadius: 22,
    borderBottomRightRadius: 22,
  },
  drawerHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  drawerBrandName: { color: colors.white, fontFamily: 'PlayfairDisplay_600SemiBold', fontSize: 21 },
  drawerCaption: { color: '#B9C6D1', fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 8, letterSpacing: 1 },
  drawerClose: { width: 38, height: 38, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.1)' },
  drawerDivider: { height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.2)', marginVertical: 18 },
  drawerSectionTitle: { color: '#FFB84D', fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 9, letterSpacing: 1.4, marginBottom: 10 },
  drawerAction: { minHeight: 50, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 10, borderRadius: 13 },
  drawerActionText: { flex: 1, color: colors.white, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 12 },
  celebrationLayer: { position: 'absolute', top: 54, right: 38, zIndex: 5, width: 54, height: 54, alignItems: 'center', justifyContent: 'center' },
  celebrationOrb: { position: 'absolute', width: 22, height: 22, borderRadius: 11, backgroundColor: '#FFB84D', borderWidth: 2, borderColor: '#FFF3DF' },
  celebrationParticle: { position: 'absolute', width: 6, height: 9, borderRadius: 2 },
}));
