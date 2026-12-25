import { useCallback, useEffect, useRef, useState } from 'react'
import {
  ActivityIndicator,
  AppState,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { LocalizedText as Text } from './LocalizedText'
import { apiRequest } from '../lib/api'
import { getRuntimeLocale } from '../i18n'
import { adminColors as colors } from '../theme'

type NotificationItem = {
  id: string
  type: string
  title: string
  body: string
  createdAt: string
  readAt: string | null
}

export default function NotificationBell({ accessToken }: { accessToken: string }) {
  const [notifications, setNotifications] = useState<NotificationItem[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [visible, setVisible] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const inFlight = useRef(false)
  const active = useRef(true)
  const insets = useSafeAreaInsets()

  const loadNotifications = useCallback(async (silent = false) => {
    if (inFlight.current) return
    inFlight.current = true
    if (!silent) setLoading(true)
    try {
      const result = await apiRequest<{
        notifications: NotificationItem[]
        unreadCount: number
      }>('/api/notifications', { token: accessToken })
      if (!active.current) return
      setNotifications(result.notifications)
      setUnreadCount(result.unreadCount)
      setError('')
    } catch (requestError) {
      if (active.current) {
        setError(requestError instanceof Error ? requestError.message : 'Impossible de charger les notifications.')
      }
    } finally {
      inFlight.current = false
      if (!silent && active.current) setLoading(false)
    }
  }, [accessToken])

  useEffect(() => {
    active.current = true
    void loadNotifications()
    const interval = setInterval(() => {
      if (AppState.currentState === 'active') void loadNotifications(true)
    }, 5_000)
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void loadNotifications(true)
    })
    return () => {
      active.current = false
      clearInterval(interval)
      subscription.remove()
    }
  }, [loadNotifications])

  const openNotifications = () => {
    setVisible(true)
    setError('')
    void apiRequest('/api/notifications/read-all', {
      method: 'POST',
      token: accessToken,
    }).then(() => {
      if (!active.current) return
      setUnreadCount(0)
      setNotifications((current) => current.map((item) => ({
        ...item,
        readAt: item.readAt ?? new Date().toISOString(),
      })))
    }).catch((requestError: unknown) => {
      if (active.current) {
        setError(requestError instanceof Error ? requestError.message : 'Impossible de marquer les notifications comme lues.')
      }
    })
  }

  return (
    <>
      <Pressable
        accessibilityLabel={unreadCount ? `Notifications, ${unreadCount} non lue(s)` : 'Notifications'}
        accessibilityRole="button"
        onPress={openNotifications}
        style={styles.bellButton}
      >
        <Ionicons name="notifications-outline" size={21} color={colors.primary} />
        {unreadCount > 0 ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{unreadCount > 99 ? '99+' : String(unreadCount)}</Text>
          </View>
        ) : null}
      </Pressable>
      <Modal
        animationType="fade"
        onRequestClose={() => setVisible(false)}
        transparent
        visible={visible}
      >
        <View style={[styles.backdrop, { paddingTop: Math.max(insets.top, 20), paddingBottom: Math.max(insets.bottom, 20) }]}>
          <View accessibilityViewIsModal style={styles.panel}>
            <View style={styles.header}>
              <View style={styles.titleGroup}>
                <Text style={styles.title}>Notifications</Text>
                <Text style={styles.subtitle}>Mises à jour en temps réel</Text>
              </View>
              <Pressable
                accessibilityLabel="Fermer les notifications"
                accessibilityRole="button"
                onPress={() => setVisible(false)}
                style={styles.closeButton}
              >
                <Ionicons name="close" size={21} color={colors.ink} />
              </Pressable>
            </View>
            {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
            {loading ? <ActivityIndicator color={colors.primary} /> : null}
            {!loading && notifications.length === 0 ? (
              <Text style={styles.empty}>Aucune notification pour le moment.</Text>
            ) : null}
            <ScrollView contentContainerStyle={styles.list} keyboardShouldPersistTaps="handled">
              {notifications.map((item) => (
                <View key={item.id} style={[styles.item, !item.readAt && styles.unreadItem]}>
                  <View style={styles.itemIcon}>
                    <Ionicons name={iconForType(item.type)} size={18} color={colors.primary} />
                  </View>
                  <View style={styles.itemCopy}>
                    <Text style={styles.itemTitle}>{item.title}</Text>
                    <Text style={styles.itemBody}>{item.body}</Text>
                    <Text style={styles.itemTime}>{formatTime(item.createdAt)}</Text>
                  </View>
                  {!item.readAt ? <View style={styles.unreadDot} /> : null}
                </View>
              ))}
            </ScrollView>
            <Text style={styles.footer}>Actualisation automatique toutes les 5 secondes</Text>
          </View>
        </View>
      </Modal>
    </>
  )
}

function iconForType(type: string): keyof typeof Ionicons.glyphMap {
  switch (type) {
    case 'message': return 'chatbubble-ellipses-outline'
    case 'task': return 'checkbox-outline'
    case 'rsvp': return 'people-outline'
    case 'checkin': return 'scan-outline'
    case 'booking': return 'briefcase-outline'
    default: return 'notifications-outline'
  }
}

function formatTime(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? 'À l’instant'
    : date.toLocaleString(getRuntimeLocale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

const styles = StyleSheet.create({
  bellButton: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: colors.surfaceHigh },
  badge: { position: 'absolute', top: -3, right: -3, minWidth: 18, height: 18, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, borderRadius: 9, backgroundColor: '#B3261E' },
  badgeText: { color: colors.white, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 8 },
  backdrop: { flex: 1, justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.48)', paddingHorizontal: 16 },
  panel: { width: '100%', maxWidth: 520, maxHeight: '85%', alignSelf: 'center', gap: 12, borderRadius: 22, backgroundColor: colors.white, padding: 18 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  titleGroup: { flex: 1, gap: 2 },
  title: { color: colors.ink, fontFamily: 'PlayfairDisplay_600SemiBold', fontSize: 21 },
  subtitle: { color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 10 },
  closeButton: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: colors.surfaceHigh },
  error: { borderRadius: 12, backgroundColor: '#FCE8E5', color: '#A22F22', padding: 10, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 10 },
  empty: { paddingVertical: 28, color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 12, textAlign: 'center' },
  list: { gap: 8, paddingBottom: 4 },
  item: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, borderRadius: 14, backgroundColor: colors.surface, padding: 11 },
  unreadItem: { backgroundColor: colors.roseLight },
  itemIcon: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: colors.white },
  itemCopy: { flex: 1, gap: 3 },
  itemTitle: { color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 11 },
  itemBody: { color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 10, lineHeight: 15 },
  itemTime: { color: colors.primary, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 9 },
  unreadDot: { width: 8, height: 8, marginTop: 4, borderRadius: 4, backgroundColor: colors.primary },
  footer: { color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 9, textAlign: 'center' },
})
