import { Pressable, ScrollView, StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import type { LegalDocumentSlug } from './LegalScreen'
import { LocalizedText as Text } from '../components/LocalizedText'
import ProviderProfileSettings from '../components/ProviderProfileSettings'
import { useAppPreferences } from '../preferences/AppPreferencesContext'
import type { AppLanguage } from '../preferences/AppPreferencesContext'
import { colors, createThemedStyles } from '../theme'
import type { AccentColor, ThemeMode } from '../theme'

const languageOptions: { value: AppLanguage; label: string }[] = [
  { value: 'fr', label: 'Français' },
  { value: 'en', label: 'Anglais' },
]

const themeOptions: { value: ThemeMode; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { value: 'system', label: 'Système', icon: 'phone-portrait-outline' },
  { value: 'light', label: 'Clair', icon: 'sunny-outline' },
  { value: 'dark', label: 'Sombre', icon: 'moon-outline' },
]

const accentOptions: { value: AccentColor; label: string; color: string }[] = [
  { value: 'rose', label: 'Rose', color: '#8B4E39' },
  { value: 'ocean', label: 'Océan', color: '#27647A' },
  { value: 'sage', label: 'Vert sauge', color: '#486C50' },
  { value: 'amber', label: 'Ambre', color: '#A85D00' },
]

export default function SettingsScreen({
  providerAccessToken,
  onOpenSupport,
  onOpenLegal,
  onLogout,
}: {
  providerAccessToken?: string
  onOpenSupport: () => void
  onOpenLegal: (slug: LegalDocumentSlug) => void
  onLogout?: () => void
}) {
  const { preferences, ready, storageError, updatePreference, t } = useAppPreferences()

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.introCard}>
        <View style={styles.introIcon}>
          <Ionicons name="options-outline" size={23} color={colors.primary} />
        </View>
        <Text style={styles.eyebrow}>WEDNORA</Text>
        <Text style={styles.title}>Paramètres</Text>
        <Text style={styles.description}>
          Vos préférences sont appliquées immédiatement et enregistrées sur cet appareil.
        </Text>
      </View>

      {providerAccessToken ? <ProviderProfileSettings accessToken={providerAccessToken} /> : null}

      <View style={styles.section}>
        <SectionHeading icon="options-outline" title="Apparence & langue" />
        <Text style={styles.sectionDescription}>Toutes les préférences sont réunies ici et s’appliquent immédiatement.</Text>

        <Text style={styles.subsectionTitle}>Langue</Text>
        <View style={styles.optionRow}>
          {languageOptions.map((option) => (
            <ChoiceCard
              key={option.value}
              label={option.label}
              selected={preferences.language === option.value}
              disabled={!ready}
              onPress={() => updatePreference('language', option.value)}
            />
          ))}
        </View>

        <Text style={styles.subsectionTitle}>Thème</Text>
        <View style={styles.themeRow}>
          {themeOptions.map((option) => {
            const selected = preferences.theme === option.value
            return (
              <Pressable
                key={option.value}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected, disabled: !ready }}
                disabled={!ready}
                onPress={() => updatePreference('theme', option.value)}
                style={[styles.themeOption, selected && styles.selectedOption, !ready && styles.disabledOption]}
              >
                <Ionicons name={option.icon} size={19} color={selected ? colors.primary : colors.muted} />
                <Text style={[styles.optionLabel, selected && styles.selectedLabel]}>{option.label}</Text>
              </Pressable>
            )
          })}
        </View>

        <Text style={styles.subsectionTitle}>Couleur principale</Text>
        <View style={styles.paletteRow}>
          {accentOptions.map((option) => {
            const selected = preferences.accent === option.value
            return (
              <Pressable
                key={option.value}
                accessibilityRole="radio"
                accessibilityLabel={t(option.label)}
                accessibilityState={{ checked: selected, disabled: !ready }}
                disabled={!ready}
                onPress={() => updatePreference('accent', option.value)}
                style={[styles.paletteOption, selected && styles.selectedPaletteOption, !ready && styles.disabledOption]}
              >
                <View style={[styles.swatch, { backgroundColor: option.color }]}>
                  {selected ? <Ionicons name="checkmark" size={17} color="#FFFFFF" /> : null}
                </View>
                <Text style={[styles.optionLabel, selected && styles.selectedLabel]}>{option.label}</Text>
              </Pressable>
            )
          })}
        </View>
      </View>

      {storageError ? (
        <View accessibilityRole="alert" style={styles.errorCard}>
          <Ionicons name="warning-outline" size={19} color={colors.primary} />
          <Text style={styles.errorText}>{storageError}</Text>
        </View>
      ) : null}

      <View style={styles.section}>
        <SectionHeading icon="help-buoy-outline" title="Aide et assistance" />
        <Pressable accessibilityRole="button" onPress={onOpenSupport} style={styles.linkCard}>
          <View style={styles.linkIcon}><Ionicons name="chatbubbles-outline" size={20} color={colors.primary} /></View>
          <View style={styles.linkCopy}>
            <Text style={styles.linkTitle}>Centre d’aide</Text>
            <Text style={styles.linkDescription}>Consultez les réponses ou contactez Wednora.</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.outline} />
        </Pressable>
      </View>

      <View style={styles.section}>
        <SectionHeading icon="document-text-outline" title="Documents légaux" />
        <Text style={styles.sectionDescription}>Les documents sont mis à jour depuis Wednora.</Text>
        <Pressable accessibilityRole="button" onPress={() => onOpenLegal('privacy')} style={styles.legalLink}>
          <Text style={styles.legalLinkText}>Confidentialité</Text>
          <Ionicons name="chevron-forward" size={16} color={colors.primary} />
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => onOpenLegal('terms')} style={styles.legalLink}>
          <Text style={styles.legalLinkText}>Conditions d’utilisation</Text>
          <Ionicons name="chevron-forward" size={16} color={colors.primary} />
        </Pressable>
      </View>

      {onLogout ? (
        <Pressable accessibilityRole="button" onPress={onLogout} style={styles.logoutButton}>
          <Ionicons name="log-out-outline" size={20} color="#A22F22" />
          <Text style={styles.logoutText}>Se déconnecter</Text>
        </Pressable>
      ) : null}

      {!ready ? <Text style={styles.loadingText}>Chargement des préférences…</Text> : null}
    </ScrollView>
  )
}

function SectionHeading({ icon, title }: { icon: keyof typeof Ionicons.glyphMap; title: string }) {
  return (
    <View style={styles.sectionHeading}>
      <Ionicons name={icon} size={19} color={colors.primary} />
      <Text style={styles.sectionTitle}>{title}</Text>
    </View>
  )
}

function ChoiceCard({
  label,
  selected,
  disabled,
  onPress,
}: {
  label: string
  selected: boolean
  disabled: boolean
  onPress: () => void
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.choiceCard, selected && styles.selectedOption, disabled && styles.disabledOption]}
    >
      <Text style={[styles.optionLabel, selected && styles.selectedLabel]}>{label}</Text>
      {selected ? <Ionicons name="checkmark-circle" size={18} color={colors.primary} /> : null}
    </Pressable>
  )
}

const styles = createThemedStyles(() => StyleSheet.create({
  content: { width: '100%', maxWidth: 760, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 16, paddingBottom: 28, gap: 14 },
  introCard: { alignItems: 'center', borderRadius: 22, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.outlineSoft, padding: 20, gap: 8 },
  introIcon: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 24, backgroundColor: colors.surface },
  eyebrow: { color: colors.primary, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 9, letterSpacing: 1.4 },
  title: { color: colors.ink, fontFamily: 'PlayfairDisplay_600SemiBold', fontSize: 28 },
  description: { color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 12, lineHeight: 18, textAlign: 'center' },
  section: { gap: 12, borderRadius: 18, borderWidth: 1, borderColor: colors.outlineSoft, backgroundColor: colors.white, padding: 16 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  sectionTitle: { color: colors.ink, fontFamily: 'PlayfairDisplay_600SemiBold', fontSize: 19 },
  sectionDescription: { color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 11, lineHeight: 17 },
  subsectionTitle: { color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 12, marginTop: 4 },
  optionRow: { flexDirection: 'row', gap: 10 },
  choiceCard: { flex: 1, minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: 14, borderWidth: 1, borderColor: colors.outlineSoft, backgroundColor: colors.white, paddingHorizontal: 14 },
  themeRow: { flexDirection: 'row', gap: 8 },
  themeOption: { flex: 1, minHeight: 72, alignItems: 'center', justifyContent: 'center', gap: 7, borderRadius: 14, borderWidth: 1, borderColor: colors.outlineSoft, backgroundColor: colors.white, paddingHorizontal: 5 },
  selectedOption: { borderColor: colors.primary, backgroundColor: colors.roseLight },
  disabledOption: { opacity: 0.55 },
  optionLabel: { color: colors.muted, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 11 },
  selectedLabel: { color: colors.primary },
  paletteRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  paletteOption: { minWidth: '46%', flexGrow: 1, minHeight: 65, flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 14, borderWidth: 1, borderColor: colors.outlineSoft, backgroundColor: colors.white, paddingHorizontal: 12 },
  selectedPaletteOption: { borderColor: colors.primary },
  swatch: { width: 31, height: 31, alignItems: 'center', justifyContent: 'center', borderRadius: 16 },
  errorCard: { flexDirection: 'row', alignItems: 'center', gap: 9, borderRadius: 13, borderWidth: 1, borderColor: colors.outlineSoft, backgroundColor: colors.white, padding: 13 },
  errorText: { flex: 1, color: colors.primary, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 11, lineHeight: 16 },
  linkCard: { minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 15, borderWidth: 1, borderColor: colors.outlineSoft, backgroundColor: colors.white, paddingHorizontal: 13 },
  linkIcon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: colors.surface },
  linkCopy: { flex: 1, gap: 3 },
  linkTitle: { color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 12 },
  linkDescription: { color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 10, lineHeight: 15 },
  legalLink: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.outlineSoft, paddingHorizontal: 4 },
  legalLinkText: { color: colors.ink, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 12 },
  logoutButton: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 16, borderWidth: 1, borderColor: '#E6B8B2', backgroundColor: '#FFF7F5', paddingHorizontal: 16 },
  logoutText: { color: '#A22F22', fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 12 },
  loadingText: { alignSelf: 'center', color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 11 },
}))
