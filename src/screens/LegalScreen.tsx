import { useEffect, useState } from 'react'
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import RenderHTML from '@native-html/render/lib/commonjs/index.js'
import { Ionicons } from '@expo/vector-icons'
import { LocalizedText as Text } from '../components/LocalizedText'
import ThemeStatusBar from '../components/ThemeStatusBar'
import { apiRequest } from '../lib/api'
import { colors, createThemedStyles } from '../theme'

export type LegalDocumentSlug = 'terms' | 'privacy'

type LegalDocument = {
  slug: LegalDocumentSlug
  title: string
  content: string
  updatedAt: string
}

export default function LegalScreen({
  slug,
  onBack,
  onNavigate,
}: {
  slug: LegalDocumentSlug
  onBack: () => void
  onNavigate: (slug: LegalDocumentSlug) => void
}) {
  const [document, setDocument] = useState<LegalDocument | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [retryToken, setRetryToken] = useState(0)
  const { width } = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const contentWidth = Math.max(
    1,
    Math.min(800, width - insets.left - insets.right) - 68,
  )

  useEffect(() => {
    let active = true
    setDocument(null)
    setError('')
    setLoading(true)
    void apiRequest<{ document: LegalDocument }>(`/api/legal/${slug}`)
      .then(({ document: loadedDocument }) => {
        if (active) setDocument(loadedDocument)
      })
      .catch((requestError: unknown) => {
        if (active) {
          setError(requestError instanceof Error
            ? requestError.message
            : 'Impossible de charger le document légal.')
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [retryToken, slug])

  return (
    <SafeAreaView edges={['top', 'right', 'bottom', 'left']} style={styles.safeArea}>
      <ThemeStatusBar />
      <View style={styles.header}>
        <View style={styles.brandRow}>
          <Pressable
            accessibilityLabel="Retour"
            accessibilityRole="button"
            onPress={onBack}
            style={styles.backButton}
          >
            <Ionicons name="chevron-back" size={22} color={colors.ink} />
          </Pressable>
          <View style={styles.brandMark}>
            <Text style={styles.brandMarkText}>W</Text>
          </View>
          <Text style={styles.brandName}>Wednora</Text>
        </View>
        <View style={styles.navigation}>
          <LegalTab
            active={slug === 'privacy'}
            label="Confidentialité"
            onPress={() => onNavigate('privacy')}
          />
          <LegalTab
            active={slug === 'terms'}
            label="Conditions d’utilisation"
            onPress={() => onNavigate('terms')}
          />
        </View>
      </View>
      <ScrollView contentContainerStyle={styles.documentContent}>
        {loading ? (
          <View style={styles.status}>
            <ActivityIndicator color={colors.primary} />
            <Text style={styles.statusText}>Chargement du document…</Text>
          </View>
        ) : null}
        {error ? (
          <View style={styles.errorCard}>
            <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => setRetryToken((current) => current + 1)}
              style={styles.retryButton}
            >
              <Ionicons name="refresh-outline" size={16} color={colors.primary} />
              <Text style={styles.retryText}>Réessayer</Text>
            </Pressable>
          </View>
        ) : null}
        {document ? (
          <View style={styles.documentCard}>
            <Text style={styles.documentTitle}>{document.title}</Text>
            <Text style={styles.updatedAt}>
              Mis à jour le {new Date(document.updatedAt).toLocaleDateString('fr-FR')}
            </Text>
            <RenderHTML
              source={{ html: document.content }}
              contentWidth={contentWidth}
              baseStyle={{
                color: colors.ink,
                fontFamily: 'PlusJakartaSans_400Regular',
                fontSize: 13,
                lineHeight: 21,
              }}
              tagsStyles={{
                p: { marginTop: 0, marginBottom: 14 },
                h2: {
                  color: colors.ink,
                  fontFamily: 'PlayfairDisplay_600SemiBold',
                  fontSize: 18,
                  marginTop: 16,
                  marginBottom: 8,
                },
                h3: {
                  color: colors.ink,
                  fontFamily: 'PlayfairDisplay_600SemiBold',
                  fontSize: 16,
                  marginTop: 14,
                  marginBottom: 6,
                },
                li: { marginBottom: 6 },
              }}
            />
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  )
}

function LegalTab({
  active,
  label,
  onPress,
}: {
  active: boolean
  label: string
  onPress: () => void
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[styles.navigationTab, active && styles.navigationTabActive]}
    >
      <Text style={[styles.navigationText, active && styles.navigationTextActive]}>{label}</Text>
    </Pressable>
  )
}

const styles = createThemedStyles(() => StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    backgroundColor: colors.white,
    borderBottomWidth: 1,
    borderBottomColor: colors.outlineSoft,
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  brandRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10 },
  backButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  brandMark: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: colors.primary,
  },
  brandMarkText: { color: colors.white, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 19 },
  brandName: { color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 20 },
  navigation: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingLeft: 48, paddingTop: 8, paddingBottom: 12 },
  navigationTab: { minHeight: 38, justifyContent: 'center', paddingHorizontal: 10, borderRadius: 9 },
  navigationTabActive: { backgroundColor: colors.surface },
  navigationText: { color: colors.muted, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 12 },
  navigationTextActive: { color: colors.primary, fontFamily: 'PlusJakartaSans_600SemiBold' },
  documentContent: { width: '100%', maxWidth: 800, alignSelf: 'center', padding: 16, paddingBottom: 32 },
  documentCard: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.outlineSoft,
    backgroundColor: colors.white,
    padding: 18,
  },
  documentTitle: {
    color: colors.ink,
    fontFamily: 'PlayfairDisplay_600SemiBold',
    fontSize: 23,
    lineHeight: 29,
  },
  updatedAt: {
    marginTop: 6,
    marginBottom: 18,
    color: colors.muted,
    fontFamily: 'PlusJakartaSans_400Regular',
    fontSize: 10,
  },
  status: { alignItems: 'center', justifyContent: 'center', gap: 12, padding: 32 },
  statusText: { color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 12 },
  errorCard: {
    margin: 8,
    padding: 16,
    gap: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.outlineSoft,
    backgroundColor: colors.white,
  },
  errorText: { color: '#A22F22', fontFamily: 'PlusJakartaSans_500Medium', fontSize: 12, lineHeight: 18 },
  retryButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 40 },
  retryText: { color: colors.primary, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 12 },
}))
