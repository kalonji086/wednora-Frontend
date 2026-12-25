import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { LocalizedText as Text, LocalizedTextInput as TextInput } from './LocalizedText'
import { apiRequest } from '../lib/api'
import { adminColors as colors, createThemedStyles } from '../theme'

type ProviderCategory = 'hair_salon' | 'caterer' | 'vehicle_rental'
type ProviderProfile = {
  category: ProviderCategory
  businessName: string
  managerName: string
  email: string
  phone: string
  country: string
  currency: string
  city: string
  district: string
  streetNumber: string
  serviceArea: string
  yearsExperience: number
  description: string
  categoryDetails: Record<string, string | number | boolean>
}
type ProviderProfileDraft = {
  businessName: string
  managerName: string
  phone: string
  country: string
  currency: string
  city: string
  district: string
  streetNumber: string
  serviceArea: string
  yearsExperience: string
  description: string
  categoryDetails: Record<string, string | boolean>
}

const categoryLabels: Record<ProviderCategory, string> = {
  hair_salon: 'Salon de coiffure',
  caterer: 'Service traiteur',
  vehicle_rental: 'Location de véhicules',
}

export default function ProviderProfileSettings({ accessToken }: { accessToken: string }) {
  const [profile, setProfile] = useState<ProviderProfile | null>(null)
  const [draft, setDraft] = useState<ProviderProfileDraft | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const requestId = useRef(0)

  const loadProfile = useCallback(async () => {
    const currentRequestId = ++requestId.current
    setLoading(true)
    setError('')
    try {
      const result = await apiRequest<{ provider: ProviderProfile }>('/api/providers/me', { token: accessToken })
      if (currentRequestId !== requestId.current) return
      setProfile(result.provider)
      setDraft(createDraft(result.provider))
    } catch (loadError) {
      if (currentRequestId === requestId.current) setError(getErrorMessage(loadError))
    } finally {
      if (currentRequestId === requestId.current) setLoading(false)
    }
  }, [accessToken])

  useEffect(() => {
    void loadProfile()
    return () => {
      requestId.current += 1
    }
  }, [loadProfile])

  const updateField = (field: keyof Omit<ProviderProfileDraft, 'categoryDetails'>, value: string) => {
    setDraft((current) => current ? { ...current, [field]: value } : current)
    setNotice('')
  }
  const updateCategoryDetail = (field: string, value: string | boolean) => {
    setDraft((current) => current
      ? { ...current, categoryDetails: { ...current.categoryDetails, [field]: value } }
      : current)
    setNotice('')
  }

  const saveProfile = async () => {
    if (!profile || !draft) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const result = await apiRequest<{ provider: ProviderProfile }>('/api/providers/me', {
        token: accessToken,
        method: 'PATCH',
        body: createPayload(profile.category, draft),
      })
      setProfile(result.provider)
      setDraft(createDraft(result.provider))
      setNotice('Profil professionnel mis à jour.')
    } catch (saveError) {
      setError(getErrorMessage(saveError))
    } finally {
      setSaving(false)
    }
  }

  if (loading && !profile) {
    return (
      <View style={styles.card}>
        <Text style={styles.title}>Profil professionnel</Text>
        <ActivityIndicator color={colors.primary} />
      </View>
    )
  }

  if (!profile || !draft) {
    return (
      <View style={styles.card}>
        <Text style={styles.title}>Profil professionnel</Text>
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        <ActionButton label="Réessayer" disabled={loading} onPress={() => void loadProfile()} />
      </View>
    )
  }

  return (
    <View style={styles.card}>
      <View style={styles.heading}>
        <View style={styles.icon}><Ionicons name="briefcase-outline" size={20} color={colors.primary} /></View>
        <View style={styles.headingCopy}>
          <Text style={styles.title}>Profil professionnel</Text>
          <Text style={styles.description}>Modifiez les informations de votre activité et vos spécialités.</Text>
        </View>
      </View>
      <View style={styles.readOnlyRow}>
        <Text style={styles.readOnlyLabel}>Catégorie</Text>
        <Text style={styles.readOnlyValue}>{categoryLabels[profile.category]}</Text>
      </View>
      <View style={styles.readOnlyRow}>
        <Text style={styles.readOnlyLabel}>Adresse e-mail</Text>
        <Text style={styles.readOnlyValue}>{profile.email}</Text>
      </View>

      <ProfileField label="Nom commercial" value={draft.businessName} onChangeText={(value) => updateField('businessName', value)} />
      <ProfileField label="Nom du responsable" value={draft.managerName} onChangeText={(value) => updateField('managerName', value)} />
      <ProfileField label="Téléphone professionnel" value={draft.phone} onChangeText={(value) => updateField('phone', value)} keyboardType="phone-pad" />
      <View style={styles.fieldRow}>
        <ProfileField label="Pays" value={draft.country} onChangeText={(value) => updateField('country', value)} />
        <ProfileField label="Devise (code)" value={draft.currency} onChangeText={(value) => updateField('currency', value)} autoCapitalize="characters" />
      </View>
      <View style={styles.fieldRow}>
        <ProfileField label="Ville" value={draft.city} onChangeText={(value) => updateField('city', value)} />
        <ProfileField label="Quartier" value={draft.district} onChangeText={(value) => updateField('district', value)} />
      </View>
      <ProfileField label="Numéro / avenue" value={draft.streetNumber} onChangeText={(value) => updateField('streetNumber', value)} />
      <ProfileField label="Zone desservie" value={draft.serviceArea} onChangeText={(value) => updateField('serviceArea', value)} />
      <ProfileField label="Années d’expérience" value={draft.yearsExperience} onChangeText={(value) => updateField('yearsExperience', value)} keyboardType="number-pad" />
      <ProfileField label="Présentation de l’activité" value={draft.description} onChangeText={(value) => updateField('description', value)} multiline />

      <View style={styles.subsection}>
        <Text style={styles.subsectionTitle}>Activité et spécialités</Text>
        {profile.category === 'hair_salon' ? (
          <>
            <ProfileField label="Spécialités" value={detailText(draft, 'specialties')} onChangeText={(value) => updateCategoryDetail('specialties', value)} multiline />
            <ProfileField label="Nombre maximal de clients par jour" value={detailText(draft, 'maxClientsPerDay')} onChangeText={(value) => updateCategoryDetail('maxClientsPerDay', value)} keyboardType="number-pad" />
            <ProfileBooleanField label="Service à domicile proposé" value={detailBoolean(draft, 'onSiteService')} onChange={(value) => updateCategoryDetail('onSiteService', value)} />
            <ProfileBooleanField label="Séance d’essai proposée" value={detailBoolean(draft, 'trialService')} onChange={(value) => updateCategoryDetail('trialService', value)} />
          </>
        ) : profile.category === 'caterer' ? (
          <>
            <ProfileField label="Types de cuisine proposés" value={detailText(draft, 'cuisineTypes')} onChangeText={(value) => updateCategoryDetail('cuisineTypes', value)} multiline />
            <ProfileField label="Nombre maximal de convives" value={detailText(draft, 'maxGuests')} onChangeText={(value) => updateCategoryDetail('maxGuests', value)} keyboardType="number-pad" />
            <ProfileField label="Options alimentaires disponibles" value={detailText(draft, 'dietaryOptions')} onChangeText={(value) => updateCategoryDetail('dietaryOptions', value)} multiline />
            <ProfileBooleanField label="Équipe de service incluse" value={detailBoolean(draft, 'staffIncluded')} onChange={(value) => updateCategoryDetail('staffIncluded', value)} />
          </>
        ) : (
          <>
            <ProfileField label="Types de véhicules disponibles" value={detailText(draft, 'vehicleTypes')} onChangeText={(value) => updateCategoryDetail('vehicleTypes', value)} multiline />
            <ProfileField label="Taille de la flotte (véhicules)" value={detailText(draft, 'fleetSize')} onChangeText={(value) => updateCategoryDetail('fleetSize', value)} keyboardType="number-pad" />
            <ProfileBooleanField label="Chauffeur disponible" value={detailBoolean(draft, 'withDriver')} onChange={(value) => updateCategoryDetail('withDriver', value)} />
            <ProfileField label="Rayon de service en kilomètres" value={detailText(draft, 'serviceRadiusKm')} onChangeText={(value) => updateCategoryDetail('serviceRadiusKm', value)} keyboardType="decimal-pad" />
          </>
        )}
      </View>

      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      {notice ? <Text style={styles.notice}>{notice}</Text> : null}
      <ActionButton label={saving ? 'Enregistrement…' : 'Enregistrer les modifications'} disabled={saving || loading} onPress={() => void saveProfile()} />
    </View>
  )
}

function createDraft(profile: ProviderProfile): ProviderProfileDraft {
  const categoryDetails: Record<string, string | boolean> = {}
  for (const [key, value] of Object.entries(profile.categoryDetails)) {
    categoryDetails[key] = typeof value === 'number' ? String(value) : value
  }
  return {
    businessName: profile.businessName,
    managerName: profile.managerName,
    phone: profile.phone,
    country: profile.country,
    currency: profile.currency,
    city: profile.city,
    district: profile.district,
    streetNumber: profile.streetNumber,
    serviceArea: profile.serviceArea,
    yearsExperience: String(profile.yearsExperience),
    description: profile.description,
    categoryDetails,
  }
}

function createPayload(category: ProviderCategory, draft: ProviderProfileDraft) {
  const numericDetailKeys = category === 'hair_salon'
    ? ['maxClientsPerDay']
    : category === 'caterer'
      ? ['maxGuests']
      : ['fleetSize', 'serviceRadiusKm']
  const categoryDetails: Record<string, string | number | boolean> = {}
  for (const [key, value] of Object.entries(draft.categoryDetails)) {
    categoryDetails[key] = numericDetailKeys.includes(key)
      ? parseNumber(typeof value === 'string' ? value : '', key !== 'serviceRadiusKm')
      : value
  }
  return {
    category,
    businessName: draft.businessName.trim(),
    managerName: draft.managerName.trim(),
    phone: draft.phone.trim(),
    country: draft.country.trim(),
    currency: draft.currency.trim().toUpperCase(),
    city: draft.city.trim(),
    district: draft.district.trim(),
    streetNumber: draft.streetNumber.trim(),
    serviceArea: draft.serviceArea.trim(),
    yearsExperience: parseNumber(draft.yearsExperience, true),
    description: draft.description.trim(),
    categoryDetails,
  }
}

function parseNumber(value: string, integer: boolean): number {
  if (!value.trim()) throw new Error('Saisissez des nombres valides dans les champs numériques.')
  const parsed = Number(value)
  if (!Number.isFinite(parsed) || (integer && !Number.isSafeInteger(parsed))) {
    throw new Error('Saisissez des nombres valides dans les champs numériques.')
  }
  return parsed
}

function detailText(draft: ProviderProfileDraft, key: string): string {
  const value = draft.categoryDetails[key]
  return typeof value === 'string' ? value : typeof value === 'boolean' ? '' : String(value ?? '')
}

function detailBoolean(draft: ProviderProfileDraft, key: string): boolean {
  return draft.categoryDetails[key] === true
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Une erreur inattendue est survenue.'
}

function ProfileField({
  label,
  value,
  onChangeText,
  keyboardType = 'default',
  multiline = false,
  autoCapitalize = 'sentences',
}: {
  label: string
  value: string
  onChangeText: (value: string) => void
  keyboardType?: 'default' | 'number-pad' | 'decimal-pad' | 'phone-pad'
  multiline?: boolean
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters'
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        autoCapitalize={autoCapitalize}
        keyboardType={keyboardType}
        multiline={multiline}
        onChangeText={onChangeText}
        placeholder={label}
        placeholderTextColor={colors.outline}
        style={[styles.input, multiline && styles.multiline]}
        value={value}
      />
    </View>
  )
}

function ProfileBooleanField({
  label,
  value,
  onChange,
}: {
  label: string
  value: boolean
  onChange: (value: boolean) => void
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <View style={styles.booleanRow}>
        {([['yes', 'Oui', true], ['no', 'Non', false]] as const).map(([id, title, nextValue]) => (
          <Pressable
            key={id}
            accessibilityRole="radio"
            accessibilityState={{ checked: value === nextValue }}
            onPress={() => onChange(nextValue)}
            style={[styles.booleanOption, value === nextValue && styles.booleanOptionActive]}
          >
            <Text style={[styles.booleanText, value === nextValue && styles.booleanTextActive]}>{title}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  )
}

function ActionButton({
  label,
  disabled,
  onPress,
}: {
  label: string
  disabled: boolean
  onPress: () => void
}) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[styles.button, disabled && styles.disabled]}>
      <Text style={styles.buttonText}>{label}</Text>
    </Pressable>
  )
}

const styles = createThemedStyles(() => StyleSheet.create({
  card: { backgroundColor: colors.white, borderRadius: 20, padding: 16, gap: 13, borderWidth: 1, borderColor: colors.outlineSoft },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  headingCopy: { flex: 1, gap: 3 },
  icon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: colors.surface },
  title: { color: colors.ink, fontFamily: 'PlayfairDisplay_600SemiBold', fontSize: 18 },
  description: { color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 10, lineHeight: 15 },
  readOnlyRow: { flexDirection: 'row', gap: 12, paddingVertical: 5, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.outlineSoft },
  readOnlyLabel: { width: 112, color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 10 },
  readOnlyValue: { flex: 1, color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 10 },
  fieldRow: { flexDirection: 'row', gap: 10 },
  field: { flex: 1, gap: 5 },
  fieldLabel: { color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 10 },
  input: { minHeight: 44, borderWidth: 1, borderColor: colors.outlineSoft, borderRadius: 12, paddingHorizontal: 11, color: colors.ink, backgroundColor: colors.white, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 11 },
  multiline: { minHeight: 76, paddingTop: 10, textAlignVertical: 'top' },
  subsection: { gap: 12, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.outlineSoft, paddingTop: 14, marginTop: 2 },
  subsectionTitle: { color: colors.ink, fontFamily: 'PlayfairDisplay_500Medium', fontSize: 16 },
  booleanRow: { flexDirection: 'row', gap: 8 },
  booleanOption: { flex: 1, minHeight: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 10, borderWidth: 1, borderColor: colors.outlineSoft },
  booleanOptionActive: { borderColor: colors.primary, backgroundColor: colors.roseLight },
  booleanText: { color: colors.muted, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 10 },
  booleanTextActive: { color: colors.primary },
  button: { minHeight: 46, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary, paddingHorizontal: 16, borderRadius: 13, marginTop: 2 },
  buttonText: { color: colors.white, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 11 },
  disabled: { opacity: 0.55 },
  error: { color: '#A22F22', backgroundColor: '#FCE8E5', borderRadius: 12, padding: 11, fontSize: 11, lineHeight: 16 },
  notice: { color: '#28714A', backgroundColor: '#E7F3EB', borderRadius: 12, padding: 11, fontSize: 11, lineHeight: 16 },
}))
