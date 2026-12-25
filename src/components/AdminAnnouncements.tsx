import { useCallback, useEffect, useRef, useState } from 'react'
import {
  AppState,
  Linking,
  Pressable,
  StyleSheet,
  View,
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { LocalizedText as Text } from './LocalizedText'
import { apiRequest } from '../lib/api'
import { adminColors as colors, createThemedStyles } from '../theme'

type AdminAnnouncement = {
  id: string
  title: string
  message: string
  link: string | null
  expiresAt: string
}

export default function AdminAnnouncements({ accessToken }: { accessToken: string }) {
  const [announcements, setAnnouncements] = useState<AdminAnnouncement[]>([])
  const [error, setError] = useState('')
  const [linkError, setLinkError] = useState('')
  const requestInFlight = useRef(false)
  const requestId = useRef(0)
  const insets = useSafeAreaInsets()

  const load = useCallback(async () => {
    if (requestInFlight.current) return
    requestInFlight.current = true
    const currentRequestId = ++requestId.current
    try {
      const result = await apiRequest<{ announcements: AdminAnnouncement[] }>('/api/announcements', {
        token: accessToken,
      })
      if (!Array.isArray(result.announcements)) {
        throw new Error('La liste des annonces renvoyée par le serveur est invalide.')
      }
      if (currentRequestId === requestId.current) {
        setAnnouncements(result.announcements)
        setError('')
      }
    } catch (requestError) {
      if (currentRequestId === requestId.current) {
        setError(errorMessage(requestError))
      }
    } finally {
      if (currentRequestId === requestId.current) requestInFlight.current = false
    }
  }, [accessToken])

  useEffect(() => {
    void load()
    const interval = setInterval(() => {
      if (AppState.currentState === 'active') void load()
    }, 15_000)
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') void load()
    })
    return () => {
      requestId.current += 1
      requestInFlight.current = false
      clearInterval(interval)
      subscription.remove()
    }
  }, [load])

  const openLink = async (value: string) => {
    let url: URL
    try {
      url = new URL(value)
    } catch {
      setLinkError('Le lien de cette annonce n’est pas valide.')
      return
    }
    if (url.protocol !== 'https:' || !url.hostname || url.username || url.password) {
      setLinkError('Le lien de cette annonce n’est pas sécurisé.')
      return
    }
    try {
      await Linking.openURL(url.toString())
      setLinkError('')
    } catch {
      setLinkError('Impossible d’ouvrir cette page web sur cet appareil.')
    }
  }

  const activeAnnouncements = announcements.filter((announcement) => {
    const expiry = Date.parse(announcement.expiresAt)
    return Number.isFinite(expiry) && expiry > Date.now()
  })
  if (activeAnnouncements.length === 0 && !error) return null

  const verticalSpacing = Math.max(12, Math.min(24, Math.max(insets.top, insets.bottom) * 0.25))
  return (
    <View style={[styles.wrapper, { marginTop: verticalSpacing, marginBottom: verticalSpacing }]}>
      {error ? (
        <View accessibilityRole="alert" style={styles.errorCard}>
          <Text style={styles.message}>{error}</Text>
          <Pressable accessibilityRole="button" onPress={() => void load()} style={styles.retryButton}>
            <Text style={styles.retryText}>Réessayer</Text>
          </Pressable>
        </View>
      ) : null}
      {activeAnnouncements.map((announcement) => (
        <View key={announcement.id} style={styles.card}>
          <View style={styles.heading}>
            <View style={styles.icon}>
              <Ionicons name="megaphone-outline" size={18} color={colors.primary} />
            </View>
            <Text style={styles.title}>{announcement.title}</Text>
          </View>
          <Text style={styles.message}>{announcement.message}</Text>
          {announcement.link ? (
            <Pressable
              accessibilityRole="link"
              onPress={() => {
                if (announcement.link) void openLink(announcement.link)
              }}
              style={styles.linkButton}
            >
              <Text style={styles.linkText}>Ouvrir la page web</Text>
              <Ionicons name="open-outline" size={15} color={colors.primary} />
            </Pressable>
          ) : null}
          {linkError ? <Text accessibilityRole="alert" style={styles.linkError}>{linkError}</Text> : null}
        </View>
      ))}
    </View>
  )
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Impossible de charger les annonces.'
}

const styles = createThemedStyles(() => StyleSheet.create({
  wrapper: { gap: 10 },
  card: {
    gap: 9,
    borderWidth: 1,
    borderColor: colors.rose,
    borderRadius: 16,
    padding: 14,
    backgroundColor: colors.white,
  },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  icon: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: colors.roseLight,
  },
  title: { flex: 1, color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 13 },
  message: { color: colors.ink, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 12, lineHeight: 18 },
  linkButton: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 },
  linkText: { color: colors.primary, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 11 },
  linkError: { color: '#A22F22', fontFamily: 'PlusJakartaSans_500Medium', fontSize: 10 },
  errorCard: { gap: 8, borderWidth: 1, borderColor: '#E5B7B0', borderRadius: 14, padding: 12, backgroundColor: '#FFF2EF' },
  retryButton: { alignSelf: 'flex-start', paddingVertical: 3 },
  retryText: { color: colors.primary, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 11 },
}))
