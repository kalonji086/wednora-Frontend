import { useEffect, useState } from 'react'
import {
  ActivityIndicator,
  Image,
  Keyboard,
  Modal,
  Pressable,
  Platform,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  StatusBar as NativeStatusBar,
  View,
} from 'react-native'
import { LocalizedText as Text, LocalizedTextInput as TextInput } from '../components/LocalizedText'
import { Ionicons } from '@expo/vector-icons'
import { DatePickerField } from '../components/DateTimeFields'
import ThemeStatusBar from '../components/ThemeStatusBar'
import { adminColors as colors, createThemedStyles } from '../theme'
import { apiRequest } from '../lib/api'
import { supabase } from '../lib/supabase'

export type AuthMode = 'login' | 'signup'
export type ProviderCategory = 'hair_salon' | 'caterer' | 'vehicle_rental'

const countryOptions = [
  ['République démocratique du Congo', 'CDF'],
  ['Cameroun', 'XAF'],
  ['Côte d’Ivoire', 'XOF'],
  ['Sénégal', 'XOF'],
  ['France', 'EUR'],
  ['Belgique', 'EUR'],
  ['Suisse', 'CHF'],
  ['Canada', 'CAD'],
  ['États-Unis', 'USD'],
  ['Royaume-Uni', 'GBP'],
  ['Maroc', 'MAD'],
  ['Algérie', 'DZD'],
  ['Tunisie', 'TND'],
  ['Nigeria', 'NGN'],
  ['Ghana', 'GHS'],
  ['Kenya', 'KES'],
  ['Rwanda', 'RWF'],
  ['Afrique du Sud', 'ZAR'],
  ['Burundi', 'BIF'],
  ['Émirats arabes unis', 'AED'],
  ['Arabie saoudite', 'SAR'],
] as const

export default function AuthScreen({
  mode,
  onModeChange,
  onGuestCode,
  guestAccessExpired,
  guestLockoutUntil,
  guestContactAvailable,
  onContactCouple,
  onOpenSupport,
  onSubmit,
  loading,
  error,
  guestError,
  notice,
  missingSettings,
  onLegal,
}: {
  mode: AuthMode;
  onModeChange: (mode: AuthMode) => void;
  onGuestCode: (email: string, code: string) => void;
  guestAccessExpired: boolean;
  guestLockoutUntil: number | null;
  guestContactAvailable: boolean;
  onContactCouple: () => void;
  onOpenSupport: () => void;
  onLegal: (slug: 'terms' | 'privacy') => void;
  onSubmit: (values: {
    mode: AuthMode;
    email: string;
    password: string;
    termsAccepted: boolean;
    privacyAccepted: boolean;
    weddingName: string;
    eventDate: string;
    brideName: string;
    groomName: string;
    phone: string;
    country: string;
    currency: string;
    venue: string;
    address: string;
    city: string;
    district: string;
    streetNumber: string;
    accountType: 'couple' | 'provider' | null;
    providerProfile: {
      category: ProviderCategory;
      businessName: string;
      managerName: string;
      phone: string;
      country: string;
      currency: string;
      city: string;
      district: string;
      streetNumber: string;
      serviceArea: string;
      yearsExperience: number;
      description: string;
      categoryDetails: Record<string, string | number | boolean>;
    } | null;
  }) => void;
  loading: boolean;
  error: string;
  guestError: string;
  notice: string;
  missingSettings: string[];
}) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [passwordVisible, setPasswordVisible] = useState(false)
  const [weddingName, setWeddingName] = useState('')
  const [eventDate, setEventDate] = useState('')
  const [brideName, setBrideName] = useState('')
  const [groomName, setGroomName] = useState('')
  const [phone, setPhone] = useState('')
  const [country, setCountry] = useState('')
  const [currency, setCurrency] = useState('EUR')
  const [venue, setVenue] = useState('')
  const [countryPickerVisible, setCountryPickerVisible] = useState(false)
  const [countrySearch, setCountrySearch] = useState('')
  const [signupStep, setSignupStep] = useState(0)
  const [city, setCity] = useState('')
  const [district, setDistrict] = useState('')
  const [streetNumber, setStreetNumber] = useState('')
  const [accountType, setAccountType] = useState<'couple' | 'provider' | null>(null)
  const [providerCategory, setProviderCategory] = useState<ProviderCategory | null>(null)
  const [businessName, setBusinessName] = useState('')
  const [managerName, setManagerName] = useState('')
  const [serviceArea, setServiceArea] = useState('')
  const [yearsExperience, setYearsExperience] = useState('')
  const [description, setDescription] = useState('')
  const [specialties, setSpecialties] = useState('')
  const [maxClientsPerDay, setMaxClientsPerDay] = useState('')
  const [onSiteService, setOnSiteService] = useState<boolean | null>(null)
  const [trialService, setTrialService] = useState<boolean | null>(null)
  const [acceptedTerms, setAcceptedTerms] = useState(false)
  const [acceptedPrivacy, setAcceptedPrivacy] = useState(false)
  const [cuisineTypes, setCuisineTypes] = useState('')
  const [maxGuests, setMaxGuests] = useState('')
  const [dietaryOptions, setDietaryOptions] = useState('')
  const [staffIncluded, setStaffIncluded] = useState<boolean | null>(null)
  const [vehicleTypes, setVehicleTypes] = useState('')
  const [fleetSize, setFleetSize] = useState('')
  const [withDriver, setWithDriver] = useState<boolean | null>(null)
  const [serviceRadiusKm, setServiceRadiusKm] = useState('')
  const [guestCodeOpen, setGuestCodeOpen] = useState(false)
  const [guestEmail, setGuestEmail] = useState('')
  const [guestCode, setGuestCode] = useState('')
  const [lockoutNow, setLockoutNow] = useState(Date.now())
  const [passwordResetStep, setPasswordResetStep] = useState<0 | 1 | 2 | 3>(0)
  const [passwordResetEmail, setPasswordResetEmail] = useState('')
  const [passwordResetOtp, setPasswordResetOtp] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmedNewPassword, setConfirmedNewPassword] = useState('')
  const [passwordResetLoading, setPasswordResetLoading] = useState(false)
  const [passwordResetVerifying, setPasswordResetVerifying] = useState(false)
  const [passwordResetError, setPasswordResetError] = useState('')
  const [passwordResetNotice, setPasswordResetNotice] = useState('')
  const [newPasswordVisible, setNewPasswordVisible] = useState(false)
  const [confirmedPasswordVisible, setConfirmedPasswordVisible] = useState(false)

  useEffect(() => {
    if (guestError) setGuestCodeOpen(true)
  }, [guestError])

  useEffect(() => {
    if (!guestLockoutUntil) return
    const interval = setInterval(() => setLockoutNow(Date.now()), 1000)
    return () => clearInterval(interval)
  }, [guestLockoutUntil])

  const submit = () => {
    const categoryDetails: Record<string, string | number | boolean> | null = providerCategory === 'hair_salon'
      ? {
          specialties: specialties.trim(),
          maxClientsPerDay: Number(maxClientsPerDay),
          onSiteService: onSiteService === true,
          trialService: trialService === true,
        }
      : providerCategory === 'caterer'
        ? {
            cuisineTypes: cuisineTypes.trim(),
            maxGuests: Number(maxGuests),
            dietaryOptions: dietaryOptions.trim(),
            staffIncluded: staffIncluded === true,
          }
        : providerCategory === 'vehicle_rental'
          ? {
              vehicleTypes: vehicleTypes.trim(),
              fleetSize: Number(fleetSize),
              withDriver: withDriver === true,
              serviceRadiusKm: Number(serviceRadiusKm),
            }
          : null
    onSubmit({
      mode,
      email: email.trim(),
      password,
      termsAccepted: acceptedTerms,
      privacyAccepted: acceptedPrivacy,
      weddingName: weddingName.trim(),
      eventDate: eventDate.trim(),
      brideName: brideName.trim(),
      groomName: groomName.trim(),
      phone: phone.trim(),
      country,
      currency,
      venue: venue.trim(),
      address: [streetNumber, district, city].filter(Boolean).join(', '),
      city: city.trim(),
      district: district.trim(),
      streetNumber: streetNumber.trim(),
      accountType,
      providerProfile: accountType === 'provider' && providerCategory && categoryDetails
        ? {
            category: providerCategory,
            businessName: businessName.trim(),
            managerName: managerName.trim(),
            phone: phone.trim(),
            country,
            currency,
            city: city.trim(),
            district: district.trim(),
            streetNumber: streetNumber.trim(),
            serviceArea: serviceArea.trim(),
            yearsExperience: Number(yearsExperience),
            description: description.trim(),
            categoryDetails,
          }
        : null,
    })
  }

  const switchMode = (nextMode: AuthMode) => {
    setSignupStep(0)
    setAccountType(null)
    setProviderCategory(null)
    setAcceptedTerms(false)
    setAcceptedPrivacy(false)
    setCountrySearch('')
    setPasswordVisible(false)
    setPasswordResetStep(0)
    setPasswordResetOtp('')
    setPasswordResetError('')
    setPasswordResetNotice('')
    onModeChange(nextMode)
  }

  const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
  const validPhone = phone.trim().replace(/[^\d+]/g, '').length >= 7
  const firstStepValid = weddingName.trim() && brideName.trim() && groomName.trim() && validPhone
  const secondStepValid = country && currency && eventDate && venue.trim()
  const finalStepValid = city.trim() && district.trim() && streetNumber.trim() && validEmail && password.length >= 8
  const normalizedGuestCode = guestCode.replace(/\s/g, '').toUpperCase()
  const validGuestEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guestEmail.trim())
  const validGuestCode = /^[A-Z0-9-]{8,64}$/.test(normalizedGuestCode)
  const lockoutRemaining = guestLockoutUntil ? Math.max(0, guestLockoutUntil - lockoutNow) : 0
  const guestAccessLocked = lockoutRemaining > 0
  const lockoutCountdown = `${String(Math.floor(lockoutRemaining / 60_000)).padStart(2, '0')}:${String(Math.floor((lockoutRemaining % 60_000) / 1000)).padStart(2, '0')}`
  const experienceValue = Number(yearsExperience)
  const validExperience = yearsExperience.trim().length > 0
    && Number.isInteger(experienceValue) && experienceValue >= 0 && experienceValue <= 80
  const providerBusinessValid =
    businessName.trim().length > 0
    && managerName.trim().length > 0
    && validPhone
    && country.length > 0
  const providerActivityValid =
    city.trim().length > 0
    && district.trim().length > 0
    && streetNumber.trim().length > 0
    && serviceArea.trim().length > 0
    && validExperience
    && description.trim().length >= 20
  const providerCategoryValid = providerCategory === 'hair_salon'
    ? specialties.trim().length > 0
      && Number.isInteger(Number(maxClientsPerDay)) && Number(maxClientsPerDay) > 0
      && onSiteService !== null && trialService !== null
    : providerCategory === 'caterer'
      ? cuisineTypes.trim().length > 0
        && Number.isInteger(Number(maxGuests)) && Number(maxGuests) > 0
        && dietaryOptions.trim().length > 0 && staffIncluded !== null
      : providerCategory === 'vehicle_rental'
        ? vehicleTypes.trim().length > 0
          && Number.isInteger(Number(fleetSize)) && Number(fleetSize) > 0
          && withDriver !== null
          && Number.isFinite(Number(serviceRadiusKm)) && Number(serviceRadiusKm) > 0
        : false
  const signupLastStep = accountType === 'provider' ? 4 : 3
  const submitDisabled =
    loading
    || missingSettings.length > 0
    || (mode === 'signup' && signupStep === signupLastStep && !(acceptedTerms && acceptedPrivacy))
    || (mode === 'login'
      ? !(validEmail && password.length >= 8)
      : signupStep === 0
        ? accountType === null
        : accountType === 'provider'
          ? signupStep === 1
            ? !providerBusinessValid
            : signupStep === 2
              ? !providerActivityValid
              : signupStep === 3
                ? !providerCategoryValid
                : !(validEmail && password.length >= 8)
          : signupStep === 1
        ? !firstStepValid
        : signupStep === 2
          ? !secondStepValid
          : !finalStepValid)
  const passwordInput = (autoComplete: 'password' | 'new-password', placeholder: string) => (
    <View style={styles.passwordInputContainer}>
      <TextInput
        autoCapitalize="none"
        autoComplete={autoComplete}
        onChangeText={setPassword}
        placeholder={placeholder}
        placeholderTextColor={colors.outline}
        secureTextEntry={!passwordVisible}
        style={styles.passwordInput}
        value={password}
      />
      <Pressable
        accessibilityLabel={passwordVisible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
        accessibilityRole="button"
        hitSlop={8}
        onPress={() => setPasswordVisible((visible) => !visible)}
        style={styles.passwordToggle}
      >
        <Ionicons name={passwordVisible ? 'eye-off-outline' : 'eye-outline'} size={21} color={colors.muted} />
      </Pressable>
    </View>
  )
  const passwordResetInput = (
    value: string,
    onChangeText: (value: string) => void,
    visible: boolean,
    onToggleVisibility: () => void,
    accessibilityLabel: string,
  ) => (
    <View style={styles.passwordInputContainer}>
      <TextInput
        accessibilityLabel={accessibilityLabel}
        autoCapitalize="none"
        autoComplete="new-password"
        onChangeText={onChangeText}
        placeholder="8 caractères minimum"
        placeholderTextColor={colors.outline}
        secureTextEntry={!visible}
        style={styles.passwordInput}
        value={value}
      />
      <Pressable
        accessibilityLabel={visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
        accessibilityRole="button"
        hitSlop={8}
        onPress={onToggleVisibility}
        style={styles.passwordToggle}
      >
        <Ionicons name={visible ? 'eye-off-outline' : 'eye-outline'} size={21} color={colors.muted} />
      </Pressable>
    </View>
  )

  const startPasswordReset = () => {
    setPasswordResetEmail(email.trim().toLowerCase())
    setPasswordResetOtp('')
    setPasswordResetError('')
    setPasswordResetNotice('')
    setPasswordResetStep(1)
    onModeChange('login')
  }

  const returnToLogin = async () => {
    if (passwordResetStep === 3 && supabase) {
      setPasswordResetLoading(true)
      try {
        const { error: signOutError } = await supabase.auth.signOut({ scope: 'local' })
        if (signOutError) {
          console.error('Impossible de fermer la session de récupération du mot de passe.', signOutError)
          setPasswordResetError('La session de récupération n’a pas pu être fermée. Réessayez.')
          return
        }
      } catch (error) {
        console.error('Impossible de fermer la session de récupération du mot de passe.', error)
        setPasswordResetError('La session de récupération n’a pas pu être fermée. Réessayez.')
        return
      } finally {
        setPasswordResetLoading(false)
      }
    }
    setPasswordResetStep(0)
    setPasswordResetOtp('')
    setNewPassword('')
    setConfirmedNewPassword('')
    setPasswordResetError('')
    setPasswordResetNotice('')
    onModeChange('login')
  }

  const sendPasswordResetCode = async () => {
    const normalizedEmail = passwordResetEmail.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setPasswordResetError('Saisissez une adresse e-mail valide.')
      return
    }
    if (!supabase) {
      setPasswordResetError('Le service de compte est momentanément indisponible.')
      return
    }
    setPasswordResetLoading(true)
    setPasswordResetError('')
    setPasswordResetNotice('')
    try {
      await apiRequest<{ accepted: boolean }>('/api/auth/password-reset/request', {
        method: 'POST',
        body: { email: normalizedEmail },
      })
      setPasswordResetEmail(normalizedEmail)
      setPasswordResetOtp('')
      setPasswordResetStep(2)
      setPasswordResetNotice('Si cette adresse correspond à un compte, un code de récupération a été envoyé.')
    } catch (error) {
      console.error('Impossible de demander un code de récupération.', error)
      setPasswordResetError(
        error instanceof Error
          ? error.message
          : 'La récupération du mot de passe est momentanément indisponible. Réessayez plus tard.',
      )
    } finally {
      setPasswordResetLoading(false)
    }
  }

  const verifyPasswordResetOtp = async (otp: string) => {
    if (!supabase || passwordResetVerifying || !/^\d{8}$/.test(otp)) return
    setPasswordResetVerifying(true)
    setPasswordResetError('')
    try {
      const { data, error: verifyError } = await supabase.auth.verifyOtp({
        email: passwordResetEmail,
        token: otp,
        type: 'recovery',
      })
      if (verifyError || !data.session) {
        if (verifyError) console.error('Code de récupération invalide ou expiré.', verifyError)
        setPasswordResetOtp('')
        setPasswordResetError('Code invalide ou expiré. Vérifiez le code ou demandez-en un nouveau.')
        return
      }
      setPasswordResetStep(3)
      setPasswordResetNotice('')
    } catch (error) {
      console.error('Échec de la vérification du code de récupération.', error)
      setPasswordResetOtp('')
      setPasswordResetError('Impossible de vérifier le code. Vérifiez votre connexion et réessayez.')
    } finally {
      setPasswordResetVerifying(false)
    }
  }

  const updatePassword = async () => {
    if (newPassword.length < 8) {
      setPasswordResetError('Le mot de passe doit contenir au moins 8 caractères.')
      return
    }
    if (newPassword !== confirmedNewPassword) {
      setPasswordResetError('Les deux mots de passe ne correspondent pas.')
      return
    }
    if (!supabase) {
      setPasswordResetError('Le service de compte est momentanément indisponible.')
      return
    }
    setPasswordResetLoading(true)
    setPasswordResetError('')
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password: newPassword })
      if (updateError) {
        console.error('Impossible de mettre à jour le mot de passe.', updateError)
        setPasswordResetError('Impossible de mettre à jour le mot de passe. Vérifiez le code et réessayez.')
        return
      }
      const { error: signOutError } = await supabase.auth.signOut({ scope: 'local' })
      if (signOutError) {
        console.error('Le mot de passe a été mis à jour, mais la session n’a pas pu être fermée.', signOutError)
        setPasswordResetError('Mot de passe mis à jour, mais la session n’a pas pu être fermée. Réessayez de vous connecter.')
        return
      }
      setPasswordResetStep(0)
      setPasswordResetOtp('')
      setNewPassword('')
      setConfirmedNewPassword('')
      setEmail(passwordResetEmail)
      setPasswordResetNotice('Mot de passe mis à jour. Connectez-vous avec votre nouveau mot de passe.')
      onModeChange('login')
    } catch (error) {
      console.error('Impossible de finaliser la récupération du mot de passe.', error)
      setPasswordResetError('Impossible de mettre à jour le mot de passe. Réessayez.')
    } finally {
      setPasswordResetLoading(false)
    }
  }

  const handlePasswordResetOtpChange = (value: string) => {
    const otp = value.replace(/\D/g, '').slice(0, 8)
    setPasswordResetOtp(otp)
    setPasswordResetError('')
    if (otp.length === 8) void verifyPasswordResetOtp(otp)
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <Image
        resizeMode="cover"
        source={require('../../assets/login-background.png')}
        style={styles.backgroundImage}
      />
      <ThemeStatusBar />
      <View pointerEvents="none" style={styles.backgroundOverlay} />
      <View style={styles.flex}>
        <ScrollView contentContainerStyle={styles.content} keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled">
          <View style={styles.formCard}>
            <Image
              accessibilityLabel="Logo Wednora"
              resizeMode="contain"
              source={require('../../assets/wednora-logo-full.png')}
              style={styles.brandLogo}
            />
            <Text style={styles.eyebrow}>ATELIER NUPTIAL</Text>
            <Text style={styles.title}>
              {passwordResetStep > 0 ? 'Réinitialiser le mot de passe' : mode === 'login' ? 'Connexion' : 'Inscription'}
            </Text>
            <Text style={styles.subtitle}>
              {passwordResetStep > 0
                ? 'Suivez les trois étapes pour définir un nouveau mot de passe.'
                : 'Chaque détail de votre journée, réuni au même endroit.'}
            </Text>

            {missingSettings.length > 0 ? (
              <View style={styles.noticeBox}>
                <Text style={styles.noticeTitle}>Service de compte indisponible</Text>
                <Text style={styles.helper}>
                  La configuration du service de compte manque. Contactez l’assistance pour rétablir l’accès.
                </Text>
              </View>
            ) : null}
            {passwordResetStep === 0 && notice ? <Text style={styles.successMessage}>{notice}</Text> : null}
            {(passwordResetStep === 0 || passwordResetStep === 2) && passwordResetNotice ? <Text style={styles.successMessage}>{passwordResetNotice}</Text> : null}
            {passwordResetStep === 0 && error ? <Text accessibilityRole="alert" style={styles.errorMessage}>{error}</Text> : null}
            {passwordResetStep > 0 && passwordResetError ? <Text accessibilityRole="alert" style={styles.errorMessage}>{passwordResetError}</Text> : null}

            {passwordResetStep > 0 ? (
              <>
                <View style={styles.signupHeader}>
                  <Pressable
                    accessibilityRole="button"
                    disabled={passwordResetLoading}
                    onPress={() => void returnToLogin()}
                    style={styles.signupBack}
                  >
                    <Text style={styles.signupBackText}>‹ Retour à la connexion</Text>
                  </Pressable>
                </View>
                <View style={styles.signupProgress}>
                  {Array.from({ length: 3 }, (_, step) => (
                    <View key={step} style={[styles.progressSegment, step < passwordResetStep && styles.progressSegmentActive]} />
                  ))}
                </View>
                <Text style={styles.stepLabel}>Étape {passwordResetStep} sur 3</Text>

                {passwordResetStep === 1 ? (
                  <>
                    <Text style={styles.sectionTitle}>Adresse e-mail du compte</Text>
                    <Text style={styles.helper}>Saisissez l’adresse associée à votre compte. Un code à 8 chiffres sera envoyé si un compte correspond.</Text>
                    <Text style={styles.label}>Adresse e-mail *</Text>
                    <TextInput
                      accessibilityLabel="Adresse e-mail du compte"
                      autoCapitalize="none"
                      autoComplete="email"
                      autoCorrect={false}
                      editable={!passwordResetLoading}
                      keyboardType="email-address"
                      onChangeText={setPasswordResetEmail}
                      placeholder="vous@exemple.com"
                      placeholderTextColor={colors.outline}
                      style={styles.input}
                      value={passwordResetEmail}
                    />
                    <Pressable
                      accessibilityRole="button"
                      disabled={passwordResetLoading || missingSettings.length > 0 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(passwordResetEmail.trim())}
                      onPress={() => void sendPasswordResetCode()}
                      style={({ pressed }) => [
                        styles.primaryButton,
                        (pressed || passwordResetLoading) && styles.buttonPressed,
                        (passwordResetLoading || missingSettings.length > 0 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(passwordResetEmail.trim())) && styles.buttonDisabled,
                      ]}
                    >
                      {passwordResetLoading ? <ActivityIndicator color={colors.white} /> : null}
                      <Text style={styles.primaryButtonText}>{passwordResetLoading ? 'Envoi…' : 'Envoyer le code'}</Text>
                    </Pressable>
                  </>
                ) : null}

                {passwordResetStep === 2 ? (
                  <>
                    <Text style={styles.sectionTitle}>Vérifier le code</Text>
                    <Text style={styles.helper}>Saisissez le code à 8 chiffres envoyé à l’adresse indiquée. La vérification démarre automatiquement dès que les 8 chiffres sont saisis.</Text>
                    <Text style={styles.resetEmail}>{passwordResetEmail}</Text>
                    <Text style={styles.label}>Code de vérification *</Text>
                    <TextInput
                      accessibilityLabel="Code de vérification à 8 chiffres"
                      autoComplete="one-time-code"
                      autoCorrect={false}
                      editable={!passwordResetVerifying}
                      keyboardType="number-pad"
                      maxLength={8}
                      onChangeText={handlePasswordResetOtpChange}
                      placeholder="00000000"
                      placeholderTextColor={colors.outline}
                      style={styles.codeInput}
                      value={passwordResetOtp}
                    />
                    {passwordResetVerifying ? (
                      <View style={styles.resetVerification}>
                        <ActivityIndicator color={colors.primary} />
                        <Text style={styles.invitationHint}>Vérification du code…</Text>
                      </View>
                    ) : null}
                    <Pressable
                      accessibilityRole="button"
                      disabled={passwordResetLoading || passwordResetVerifying}
                      onPress={() => void sendPasswordResetCode()}
                      style={styles.createAccountButton}
                    >
                      <Text style={styles.createAccountText}>{passwordResetLoading ? 'Envoi…' : 'Renvoyer le code'}</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      disabled={passwordResetLoading || passwordResetVerifying}
                      onPress={() => {
                        setPasswordResetStep(1)
                        setPasswordResetOtp('')
                        setPasswordResetError('')
                        setPasswordResetNotice('')
                      }}
                      style={styles.forgotPasswordLink}
                    >
                      <Text style={styles.forgotPasswordText}>Modifier l’adresse e-mail</Text>
                    </Pressable>
                  </>
                ) : null}

                {passwordResetStep === 3 ? (
                  <>
                    <Text style={styles.sectionTitle}>Choisir un nouveau mot de passe</Text>
                    <Text style={styles.label}>Nouveau mot de passe *</Text>
                    {passwordResetInput(newPassword, setNewPassword, newPasswordVisible, () => setNewPasswordVisible((visible) => !visible), 'Nouveau mot de passe')}
                    <Text style={styles.label}>Confirmer le mot de passe *</Text>
                    {passwordResetInput(confirmedNewPassword, setConfirmedNewPassword, confirmedPasswordVisible, () => setConfirmedPasswordVisible((visible) => !visible), 'Confirmer le nouveau mot de passe')}
                    <Text style={styles.helper}>Le mot de passe doit contenir au moins 8 caractères.</Text>
                    <Pressable
                      accessibilityRole="button"
                      disabled={passwordResetLoading || newPassword.length < 8 || newPassword !== confirmedNewPassword}
                      onPress={() => void updatePassword()}
                      style={({ pressed }) => [
                        styles.primaryButton,
                        (pressed || passwordResetLoading) && styles.buttonPressed,
                        (passwordResetLoading || newPassword.length < 8 || newPassword !== confirmedNewPassword) && styles.buttonDisabled,
                      ]}
                    >
                      {passwordResetLoading ? <ActivityIndicator color={colors.white} /> : null}
                      <Text style={styles.primaryButtonText}>{passwordResetLoading ? 'Mise à jour…' : 'Mettre à jour le mot de passe'}</Text>
                    </Pressable>
                  </>
                ) : null}
              </>
            ) : null}

            {passwordResetStep === 0 && mode === 'signup' ? (
              <>
                <View style={styles.signupHeader}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => signupStep > 0 ? setSignupStep(signupStep - 1) : switchMode('login')}
                    style={styles.signupBack}
                  >
                    <Text style={styles.signupBackText}>‹ Retour</Text>
                  </Pressable>
                  <Text style={styles.signupEyebrow}>CRÉATION DU COMPTE</Text>
                  <Text style={styles.signupTitle}>
                    {accountType === 'provider'
                      ? signupStep === 1 ? 'Votre entreprise' : signupStep === 2 ? 'Votre activité' : signupStep === 3 ? 'Votre spécialité' : signupStep === 4 ? 'Vos accès' : 'Développez votre activité'
                      : 'Votre mariage commence ici'}
                  </Text>
                </View>
                <View style={styles.signupProgress}>
                  {Array.from({ length: accountType === 'provider' ? 5 : 4 }, (_, step) => (
                    <View key={step} style={[styles.progressSegment, step <= signupStep && styles.progressSegmentActive]} />
                  ))}
                </View>
                <Text style={styles.stepLabel}>
                  Étape {signupStep + 1} sur {accountType === 'provider' ? 5 : 4}
                </Text>

                {signupStep === 0 ? (
                  <>
                    <Text style={styles.sectionTitle}>Vous créez ce compte pour ?</Text>
                    <Pressable
                      accessibilityRole="radio"
                      accessibilityState={{ checked: accountType === 'couple' }}
                      onPress={() => setAccountType('couple')}
                      style={[styles.choiceCard, accountType === 'couple' && styles.choiceCardActive]}
                    >
                      <View style={styles.choiceCardCopy}>
                        <Text style={styles.choiceCardTitle}>Mon mariage</Text>
                        <Text style={styles.choiceCardHint}>Organiser votre journée et gérer vos invités.</Text>
                      </View>
                      <Ionicons name={accountType === 'couple' ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={colors.primary} />
                    </Pressable>
                    <Pressable
                      accessibilityRole="radio"
                      accessibilityState={{ checked: accountType === 'provider' }}
                      onPress={() => setAccountType('provider')}
                      style={[styles.choiceCard, accountType === 'provider' && styles.choiceCardActive]}
                    >
                      <View style={styles.choiceCardCopy}>
                        <Text style={styles.choiceCardTitle}>Prestataire</Text>
                        <Text style={styles.choiceCardHint}>Présenter vos services et gérer vos demandes clients.</Text>
                      </View>
                      <Ionicons name={accountType === 'provider' ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={colors.primary} />
                    </Pressable>
                  </>
                ) : null}

                {accountType === 'couple' && signupStep === 1 ? (
                  <>
                    <Text style={styles.sectionTitle}>Les mariés</Text>
                    <Text style={styles.label}>Nom du mariage *</Text>
                    <TextInput autoCapitalize="words" onChangeText={setWeddingName} placeholder="Mariage Marie & Alex" placeholderTextColor={colors.outline} style={styles.input} value={weddingName} />
                    <View style={styles.fieldRow}>
                      <View style={styles.fieldHalf}>
                        <Text style={styles.label}>Prénom de la mariée *</Text>
                        <TextInput autoCapitalize="words" onChangeText={setBrideName} placeholder="Marie" placeholderTextColor={colors.outline} style={styles.input} value={brideName} />
                      </View>
                      <View style={styles.fieldHalf}>
                        <Text style={styles.label}>Prénom du marié *</Text>
                        <TextInput autoCapitalize="words" onChangeText={setGroomName} placeholder="Alex" placeholderTextColor={colors.outline} style={styles.input} value={groomName} />
                      </View>
                    </View>
                    <Text style={styles.label}>Téléphone *</Text>
                    <TextInput keyboardType="phone-pad" onChangeText={setPhone} placeholder="+243..." placeholderTextColor={colors.outline} style={styles.input} value={phone} />
                  </>
                ) : null}

                {accountType === 'couple' && signupStep === 2 ? (
                  <>
                    <Text style={styles.sectionTitle}>Le mariage</Text>
                    <Text style={styles.label}>Pays *</Text>
                    <Pressable accessibilityRole="button" onPress={() => { Keyboard.dismiss(); setCountryPickerVisible(true) }} style={styles.countryPicker}>
                      <Text style={[styles.countryPickerText, !country && styles.placeholderText]}>
                        {country ? `${country} · ${currency}` : 'Sélectionner votre pays'}
                      </Text>
                      <Text style={styles.countryChevron}>⌄</Text>
                    </Pressable>
                    <Text style={styles.label}>Date du mariage *</Text>
                    <DatePickerField onChange={setEventDate} placeholder="Choisir la date du mariage" value={eventDate} />
                    <Text style={styles.label}>Lieu de la cérémonie *</Text>
                    <TextInput onChangeText={setVenue} placeholder="Ex. Hôtel du Fleuve" placeholderTextColor={colors.outline} style={styles.input} value={venue} />
                  </>
                ) : null}

                {accountType === 'couple' && signupStep === 3 ? (
                  <>
                    <Text style={styles.sectionTitle}>Adresse et accès</Text>
                    <Text style={styles.label}>Ville *</Text>
                    <TextInput autoCapitalize="words" onChangeText={setCity} placeholder="Ex. Kinshasa" placeholderTextColor={colors.outline} style={styles.input} value={city} />
                    <Text style={styles.label}>Quartier *</Text>
                    <TextInput autoCapitalize="words" onChangeText={setDistrict} placeholder="Ex. Gombe" placeholderTextColor={colors.outline} style={styles.input} value={district} />
                    <Text style={styles.label}>Numéro / avenue *</Text>
                    <TextInput onChangeText={setStreetNumber} placeholder="Ex. 12 avenue..." placeholderTextColor={colors.outline} style={styles.input} value={streetNumber} />
                    <Text style={styles.label}>Adresse e-mail *</Text>
                    <TextInput autoCapitalize="none" autoComplete="email" keyboardType="email-address" onChangeText={setEmail} placeholder="vous@exemple.com" placeholderTextColor={colors.outline} style={styles.input} value={email} />
                    <Text style={styles.label}>Mot de passe *</Text>
                    {passwordInput('new-password', '8 caractères minimum')}
                  </>
                ) : null}

                {accountType === 'provider' && signupStep === 1 ? (
                  <>
                    <Text style={styles.sectionTitle}>Identité professionnelle</Text>
                    <Text style={styles.label}>Nom commercial *</Text>
                    <TextInput autoCapitalize="words" onChangeText={setBusinessName} placeholder="Ex. Élégance & Co" placeholderTextColor={colors.outline} style={styles.input} value={businessName} />
                    <Text style={styles.label}>Nom du responsable *</Text>
                    <TextInput autoCapitalize="words" onChangeText={setManagerName} placeholder="Votre nom complet" placeholderTextColor={colors.outline} style={styles.input} value={managerName} />
                    <Text style={styles.label}>Téléphone professionnel *</Text>
                    <TextInput keyboardType="phone-pad" onChangeText={setPhone} placeholder="+243..." placeholderTextColor={colors.outline} style={styles.input} value={phone} />
                    <Text style={styles.label}>Pays *</Text>
                    <Pressable accessibilityRole="button" onPress={() => { Keyboard.dismiss(); setCountryPickerVisible(true) }} style={styles.countryPicker}>
                      <Text style={[styles.countryPickerText, !country && styles.placeholderText]}>
                        {country ? `${country} · ${currency}` : 'Sélectionner votre pays'}
                      </Text>
                      <Text style={styles.countryChevron}>⌄</Text>
                    </Pressable>
                  </>
                ) : null}

                {accountType === 'provider' && signupStep === 2 ? (
                  <>
                    <Text style={styles.sectionTitle}>Adresse et zone d’activité</Text>
                    <View style={styles.fieldRow}>
                      <View style={styles.fieldHalf}>
                        <Text style={styles.label}>Ville *</Text>
                        <TextInput autoCapitalize="words" onChangeText={setCity} placeholder="Ex. Kinshasa" placeholderTextColor={colors.outline} style={styles.input} value={city} />
                      </View>
                      <View style={styles.fieldHalf}>
                        <Text style={styles.label}>Quartier *</Text>
                        <TextInput autoCapitalize="words" onChangeText={setDistrict} placeholder="Ex. Gombe" placeholderTextColor={colors.outline} style={styles.input} value={district} />
                      </View>
                    </View>
                    <Text style={styles.label}>Numéro / avenue *</Text>
                    <TextInput onChangeText={setStreetNumber} placeholder="Ex. 12 avenue..." placeholderTextColor={colors.outline} style={styles.input} value={streetNumber} />
                    <Text style={styles.label}>Zone desservie *</Text>
                    <TextInput onChangeText={setServiceArea} placeholder="Ex. Kinshasa et environs" placeholderTextColor={colors.outline} style={styles.input} value={serviceArea} />
                    <Text style={styles.label}>Années d’expérience *</Text>
                    <TextInput keyboardType="number-pad" onChangeText={setYearsExperience} placeholder="Ex. 5" placeholderTextColor={colors.outline} style={styles.input} value={yearsExperience} />
                    <Text style={styles.label}>Présentation de l’activité (20 caractères minimum) *</Text>
                    <TextInput maxLength={2000} multiline onChangeText={setDescription} placeholder="Présentez votre expérience et vos services..." placeholderTextColor={colors.outline} style={[styles.input, styles.multilineInput]} value={description} />
                  </>
                ) : null}

                {accountType === 'provider' && signupStep === 3 ? (
                  <>
                    <Text style={styles.sectionTitle}>Votre spécialité</Text>
                    <Text style={styles.label}>Catégorie de service *</Text>
                    {([
                      ['hair_salon', 'Salon de coiffure'],
                      ['caterer', 'Service traiteur'],
                      ['vehicle_rental', 'Location de véhicules'],
                    ] as const).map(([category, label]) => (
                      <Pressable
                        key={category}
                        accessibilityRole="radio"
                        accessibilityState={{ checked: providerCategory === category }}
                        onPress={() => setProviderCategory(category)}
                        style={[styles.choiceCard, providerCategory === category && styles.choiceCardActive]}
                      >
                        <Text style={styles.choiceCardTitle}>{label}</Text>
                        <Ionicons name={providerCategory === category ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={colors.primary} />
                      </Pressable>
                    ))}
                    {providerCategory === 'hair_salon' ? (
                      <>
                        <Text style={styles.label}>Spécialités (coiffure, tresses…) *</Text>
                        <TextInput onChangeText={setSpecialties} placeholder="Décrivez vos spécialités" placeholderTextColor={colors.outline} style={styles.input} value={specialties} />
                        <Text style={styles.label}>Nombre maximal de clients par jour *</Text>
                        <TextInput keyboardType="number-pad" onChangeText={setMaxClientsPerDay} placeholder="Ex. 12" placeholderTextColor={colors.outline} style={styles.input} value={maxClientsPerDay} />
                        <BooleanChoice label="Service à domicile proposé *" value={onSiteService} onChange={setOnSiteService} />
                        <BooleanChoice label="Séance d’essai proposée *" value={trialService} onChange={setTrialService} />
                      </>
                    ) : null}
                    {providerCategory === 'caterer' ? (
                      <>
                        <Text style={styles.label}>Types de cuisine proposés *</Text>
                        <TextInput onChangeText={setCuisineTypes} placeholder="Ex. Congolaise, française" placeholderTextColor={colors.outline} style={styles.input} value={cuisineTypes} />
                        <Text style={styles.label}>Nombre maximal de convives *</Text>
                        <TextInput keyboardType="number-pad" onChangeText={setMaxGuests} placeholder="Ex. 250" placeholderTextColor={colors.outline} style={styles.input} value={maxGuests} />
                        <Text style={styles.label}>Options alimentaires disponibles *</Text>
                        <TextInput onChangeText={setDietaryOptions} placeholder="Ex. végétarien, halal, sans gluten" placeholderTextColor={colors.outline} style={styles.input} value={dietaryOptions} />
                        <BooleanChoice label="Équipe de service incluse *" value={staffIncluded} onChange={setStaffIncluded} />
                      </>
                    ) : null}
                    {providerCategory === 'vehicle_rental' ? (
                      <>
                        <Text style={styles.label}>Types de véhicules disponibles *</Text>
                        <TextInput onChangeText={setVehicleTypes} placeholder="Ex. berlines, minibus" placeholderTextColor={colors.outline} style={styles.input} value={vehicleTypes} />
                        <Text style={styles.label}>Taille de la flotte (véhicules) *</Text>
                        <TextInput keyboardType="number-pad" onChangeText={setFleetSize} placeholder="Ex. 8" placeholderTextColor={colors.outline} style={styles.input} value={fleetSize} />
                        <Text style={styles.label}>Rayon de service en kilomètres *</Text>
                        <TextInput keyboardType="decimal-pad" onChangeText={setServiceRadiusKm} placeholder="Ex. 120" placeholderTextColor={colors.outline} style={styles.input} value={serviceRadiusKm} />
                        <BooleanChoice label="Chauffeur disponible *" value={withDriver} onChange={setWithDriver} />
                      </>
                    ) : null}
                  </>
                ) : null}

                {accountType === 'provider' && signupStep === 4 ? (
                  <>
                    <Text style={styles.sectionTitle}>Vos identifiants de connexion</Text>
                    <Text style={styles.label}>Adresse e-mail *</Text>
                    <TextInput autoCapitalize="none" autoComplete="email" keyboardType="email-address" onChangeText={setEmail} placeholder="vous@exemple.com" placeholderTextColor={colors.outline} style={styles.input} value={email} />
                    <Text style={styles.label}>Mot de passe *</Text>
                    {passwordInput('new-password', '8 caractères minimum')}
                  </>
                ) : null}
              </>
            ) : null}

            {passwordResetStep === 0 && mode === 'login' ? (
              <>
                <Text style={styles.label}>Adresse e-mail</Text>
                <TextInput autoCapitalize="none" autoComplete="email" keyboardType="email-address" onChangeText={setEmail} placeholder="vous@exemple.com" placeholderTextColor={colors.outline} style={styles.input} value={email} />
                <Text style={styles.label}>Mot de passe</Text>
                {passwordInput('password', 'Votre mot de passe')}
                <Pressable
                  accessibilityRole="button"
                  disabled={missingSettings.length > 0}
                  onPress={startPasswordReset}
                  style={styles.forgotPasswordLink}
                >
                  <Text style={styles.forgotPasswordText}>Mot de passe oublié ?</Text>
                </Pressable>
              </>
            ) : null}

            {passwordResetStep === 0 && mode === 'signup' && signupStep === signupLastStep ? (
              <View style={styles.consentCard}>
                <Text style={styles.consentHeading}>Avant de créer votre compte</Text>
                <Text style={styles.consentHelper}>Les deux accords sont obligatoires pour continuer.</Text>
                <View style={styles.consentOptions}>
                  <View style={styles.consentRow}>
                    <Pressable
                      accessibilityLabel="Accepter les conditions d’utilisation"
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: acceptedTerms }}
                      onPress={() => setAcceptedTerms((accepted) => !accepted)}
                      style={styles.consentCheck}
                    >
                      <Ionicons name={acceptedTerms ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={colors.primary} />
                    </Pressable>
                    <View style={styles.consentCopy}>
                      <Text style={styles.consentText}>J’accepte les Conditions d’utilisation.</Text>
                      <Pressable accessibilityRole="link" onPress={() => onLegal('terms')}>
                        <Text style={styles.consentLink}>Lire les conditions</Text>
                      </Pressable>
                    </View>
                  </View>
                  <View style={styles.consentRow}>
                    <Pressable
                      accessibilityLabel="Accepter la politique de confidentialité"
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: acceptedPrivacy }}
                      onPress={() => setAcceptedPrivacy((accepted) => !accepted)}
                      style={styles.consentCheck}
                    >
                      <Ionicons name={acceptedPrivacy ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={colors.primary} />
                    </Pressable>
                    <View style={styles.consentCopy}>
                      <Text style={styles.consentText}>J’accepte la Politique de confidentialité.</Text>
                      <Pressable accessibilityRole="link" onPress={() => onLegal('privacy')}>
                        <Text style={styles.consentLink}>Lire la politique</Text>
                      </Pressable>
                    </View>
                  </View>
                </View>
              </View>
            ) : null}

            {passwordResetStep === 0 ? <Pressable
              accessibilityRole="button"
              disabled={submitDisabled}
              onPress={() => {
                if (mode === 'login') {
                  submit()
                  return
                }
                if (signupStep < signupLastStep) {
                  setSignupStep(signupStep + 1)
                  return
                }
                submit()
              }}
              style={({ pressed }) => [
                styles.primaryButton,
                (pressed || loading) && styles.buttonPressed,
                submitDisabled && styles.buttonDisabled,
              ]}
            >
              {loading ? <ActivityIndicator color={colors.white} /> : null}
              <Text style={styles.primaryButtonText}>
                {mode === 'login'
                  ? 'Se connecter'
                  : signupStep < signupLastStep
                    ? 'Continuer'
                    : accountType === 'provider' ? 'Créer mon compte prestataire' : 'Créer mon compte'}
              </Text>
            </Pressable> : null}

            {passwordResetStep === 0 && mode === 'login' ? (
              <>
                <View style={styles.separator}>
                  <View style={styles.separatorLine} />
                  <Text style={styles.separatorText}>OU</Text>
                  <View style={styles.separatorLine} />
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: guestCodeOpen }}
                  onPress={() => setGuestCodeOpen((open) => !open)}
                  style={styles.guestButton}
                >
                  <View style={styles.inviteButtonCopy}>
                    <Text style={styles.guestButtonTitle}>Vous êtes invité ou co-organisateur délégué ?</Text>
                    <Text style={styles.guestButtonText}>Entrez votre code pour ouvrir directement votre espace.</Text>
                  </View>
                  <Ionicons name={guestCodeOpen ? 'chevron-up' : 'chevron-down'} size={18} color={colors.primary} />
                </Pressable>
                {guestCodeOpen ? (
                  <View style={styles.invitationCodeCard}>
                    <Text style={styles.label}>Adresse e-mail de l’invitation</Text>
                    <TextInput
                      accessibilityLabel="Adresse e-mail de l’invitation"
                      autoCapitalize="none"
                      autoCorrect={false}
                      editable={!guestAccessLocked}
                      keyboardType="email-address"
                      onChangeText={(value) => setGuestEmail(value.trim().toLowerCase())}
                      placeholder="invite@exemple.com"
                      placeholderTextColor={colors.outline}
                      style={styles.input}
                      value={guestEmail}
                    />
                    <Text style={styles.label}>Code reçu par e-mail</Text>
                    <TextInput
                      accessibilityLabel="Code d’invitation"
                      autoCapitalize="characters"
                      autoCorrect={false}
                      editable={!guestAccessLocked}
                      maxLength={64}
                      onChangeText={(value) => setGuestCode(value.replace(/\s/g, '').toUpperCase())}
                      placeholder="CODE D’INVITATION"
                      placeholderTextColor={colors.outline}
                      style={styles.codeInput}
                      value={guestCode}
                    />
                    <Text style={styles.invitationHint}>Aucun compte n’est nécessaire. Seuls les modules attribués seront accessibles.</Text>
                    {guestError ? <Text accessibilityRole="alert" style={styles.errorMessage}>{guestError}</Text> : null}
                    {guestAccessLocked ? (
                      <>
                        <Text style={styles.invitationHint}>Réessayez dans {lockoutCountdown}.</Text>
                        {guestContactAvailable ? (
                          <Pressable accessibilityRole="button" onPress={onContactCouple} style={styles.createAccountButton}>
                            <Text style={styles.createAccountText}>Contacter les mariés sur WhatsApp</Text>
                          </Pressable>
                        ) : (
                          <Text style={styles.invitationHint}>Contactez les mariés avec les coordonnées de l’invitation reçue.</Text>
                        )}
                      </>
                    ) : null}
                    <Pressable
                      accessibilityRole="button"
                      disabled={loading || guestAccessLocked || !validGuestEmail || !validGuestCode}
                      onPress={() => onGuestCode(guestEmail.trim().toLowerCase(), normalizedGuestCode)}
                      style={({ pressed }) => [
                        styles.primaryButton,
                        (pressed || loading) && styles.buttonPressed,
                        (loading || guestAccessLocked || !validGuestEmail || !validGuestCode) && styles.buttonDisabled,
                      ]}
                    >
                      {loading ? <ActivityIndicator color={colors.white} /> : null}
                      <Text style={styles.primaryButtonText}>{loading ? 'Vérification…' : 'Ouvrir mon espace invité'}</Text>
                    </Pressable>
                  </View>
                ) : null}
                <Pressable
                  accessibilityRole="button"
                  onPress={() => switchMode('signup')}
                  style={styles.createAccountButton}
                >
                  <Text style={styles.createAccountText}>
                    {guestAccessExpired ? 'Créer un compte mariés' : 'Créer un nouveau compte'}
                  </Text>
                </Pressable>
              </>
            ) : null}
            <View style={styles.legalLinks}>
              <Pressable accessibilityRole="link" onPress={() => onLegal('terms')} style={styles.legalLinkButton}>
                <Text style={styles.legalLinkText}>Conditions d’utilisation</Text>
              </Pressable>
              <Text style={styles.legalLinkSeparator}>·</Text>
              <Pressable accessibilityRole="link" onPress={() => onLegal('privacy')} style={styles.legalLinkButton}>
                <Text style={styles.legalLinkText}>Politique de confidentialité</Text>
              </Pressable>
            </View>
            <Pressable accessibilityRole="button" onPress={onOpenSupport} style={styles.supportLink}>
              <Ionicons name="help-circle-outline" size={17} color={colors.primary} />
              <Text style={styles.supportLinkText}>Centre d’aide</Text>
            </Pressable>
          </View>
        </ScrollView>
      </View>
      <Modal
        animationType="slide"
        onRequestClose={() => setCountryPickerVisible(false)}
        transparent
        visible={countryPickerVisible}
      >
        <View style={styles.countryModalRoot}>
          <Pressable accessibilityLabel="Fermer la sélection du pays" onPress={() => setCountryPickerVisible(false)} style={styles.countryBackdrop} />
          <View style={styles.countrySheet}>
            <View style={styles.countryHandle} />
            <View style={styles.countryTitleRow}>
              <View>
                <Text style={styles.countryEyebrow}>
                  {accountType === 'provider' ? 'PAYS DE L’ACTIVITÉ' : 'PAYS DU MARIAGE'}
                </Text>
                <Text style={styles.countryTitle}>Sélectionner votre pays</Text>
              </View>
              <Pressable accessibilityRole="button" onPress={() => setCountryPickerVisible(false)} style={styles.countryClose}>
                <Text style={styles.countryCloseText}>×</Text>
              </Pressable>
            </View>
            <TextInput
              autoCapitalize="none"
              onChangeText={setCountrySearch}
              placeholder="Rechercher un pays"
              placeholderTextColor={colors.outline}
              style={styles.countrySearch}
              value={countrySearch}
            />
            <ScrollView style={styles.countryList} contentContainerStyle={styles.countryListContent} keyboardShouldPersistTaps="handled">
              {countryOptions
                .filter(([name]) => name.toLowerCase().includes(countrySearch.trim().toLowerCase()))
                .map(([name, code]) => (
                  <Pressable
                    key={name}
                    accessibilityRole="button"
                    onPress={() => {
                      setCountry(name)
                      setCurrency(code)
                      setCountrySearch('')
                      setCountryPickerVisible(false)
                    }}
                    style={[styles.countryOption, country === name && styles.countryOptionActive]}
                  >
                    <View style={styles.countryOptionCopy}>
                      <Text style={styles.countryOptionName}>{name}</Text>
                      <Text style={styles.countryOptionCurrency}>{code}</Text>
                    </View>
                    {country === name ? <Text style={styles.countryCheck}>✓</Text> : null}
                  </Pressable>
                ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  )
}

function BooleanChoice({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean | null;
  onChange: (value: boolean) => void;
}) {
  return (
    <View style={styles.booleanChoice}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.booleanChoiceOptions}>
        {([['yes', 'Oui', true], ['no', 'Non', false]] as const).map(([key, title, nextValue]) => (
          <Pressable
            key={key}
            accessibilityRole="radio"
            accessibilityState={{ checked: value === nextValue }}
            onPress={() => onChange(nextValue)}
            style={[styles.booleanChoiceButton, value === nextValue && styles.choiceCardActive]}
          >
            <Text style={[styles.choiceCardTitle, value === nextValue && styles.booleanChoiceActiveText]}>
              {title}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  )
}

function ModeButton({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={[styles.modeButton, active && styles.modeButtonActive]}>
      <Text style={[styles.modeButtonText, active && styles.modeButtonTextActive]}>{label}</Text>
    </Pressable>
  )
}

const styles = createThemedStyles(() => StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
    paddingTop: Platform.OS === 'android' ? NativeStatusBar.currentHeight ?? 0 : 0,
  },
  backgroundImage: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, opacity: 0.18 },
  backgroundOverlay: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(234, 237, 237, 0.82)' },
  flex: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 16, paddingTop: 16, paddingBottom: 24 },
  formCard: { width: '100%', maxWidth: 480, alignSelf: 'center', backgroundColor: colors.surface, borderRadius: 18, paddingHorizontal: 22, paddingVertical: 24, gap: 12, borderWidth: 1, borderColor: colors.outlineSoft },
  brandLogo: { alignSelf: 'center', width: 142, height: 142, marginBottom: -3 },
  eyebrow: { color: colors.primary, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 10, letterSpacing: 2, textAlign: 'center' },
  title: { color: colors.ink, fontFamily: 'PlayfairDisplay_600SemiBold', fontSize: 35, textAlign: 'center' },
  subtitle: { color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 13, lineHeight: 20, textAlign: 'center', marginBottom: 8 },
  modeSwitcher: { flexDirection: 'row', backgroundColor: colors.surfaceHigh, padding: 4, borderRadius: 25, marginVertical: 8 },
  modeButton: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 11, borderRadius: 22 },
  modeButtonActive: { backgroundColor: colors.white },
  modeButtonText: { color: colors.muted, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 11 },
  modeButtonTextActive: { color: colors.primary, fontFamily: 'PlusJakartaSans_600SemiBold' },
  noticeBox: { backgroundColor: colors.roseLight, padding: 13, borderRadius: 16, gap: 4 },
  noticeTitle: { color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 12 },
  helper: { color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 11, lineHeight: 17 },
  successMessage: { color: colors.sage, backgroundColor: colors.sageLight, borderRadius: 12, padding: 11, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 11 },
  errorMessage: { color: '#A22F22', backgroundColor: '#FCE8E5', borderRadius: 12, padding: 11, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 11 },
  label: { color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 12, marginTop: 4 },
  input: { minHeight: 52, borderRadius: 16, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.outlineSoft, paddingHorizontal: 14, color: colors.ink, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 14 },
  passwordInputContainer: { minHeight: 52, flexDirection: 'row', alignItems: 'center', borderRadius: 12, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.outlineSoft, paddingLeft: 14, paddingRight: 4 },
  passwordInput: { flex: 1, minHeight: 50, paddingVertical: 10, paddingRight: 8, color: colors.ink, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 14 },
  passwordToggle: { width: 42, height: 46, alignItems: 'center', justifyContent: 'center' },
  primaryButton: { minHeight: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 12, backgroundColor: colors.primary, marginTop: 8 },
  buttonPressed: { opacity: 0.82 },
  buttonDisabled: { opacity: 0.45 },
  primaryButtonText: { color: colors.white, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 13 },
  createAccountButton: { minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 24, borderWidth: 1, borderColor: colors.primary, backgroundColor: colors.surface, marginTop: 2 },
  createAccountText: { color: colors.primary, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 12 },
  forgotPasswordLink: { alignSelf: 'flex-end', minHeight: 34, justifyContent: 'center', paddingHorizontal: 4 },
  forgotPasswordText: { color: colors.primary, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 11, textDecorationLine: 'underline' },
  resetVerification: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 6 },
  resetEmail: { color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 12, textAlign: 'center' },
  legalLinks: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 4, marginTop: 4 },
  consentCard: { borderWidth: 1, borderColor: colors.outlineSoft, borderRadius: 14, padding: 13, backgroundColor: colors.surfaceHigh, gap: 5 },
  consentHeading: { color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 12 },
  consentHelper: { color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 10, lineHeight: 15 },
  consentOptions: { gap: 8, marginTop: 4 },
  consentRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  consentCheck: { minWidth: 32, minHeight: 36, alignItems: 'center', justifyContent: 'center' },
  consentCopy: { flex: 1, gap: 2 },
  consentText: { color: colors.ink, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 10, lineHeight: 15 },
  consentLink: { color: colors.primary, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 10, textDecorationLine: 'underline' },
  legalLinkButton: { minHeight: 32, justifyContent: 'center' },
  legalLinkText: { color: colors.primary, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 10, textDecorationLine: 'underline' },
  legalLinkSeparator: { color: colors.outline, fontSize: 10 },
  signupHeader: { gap: 4, marginBottom: 4 },
  signupBack: { alignSelf: 'flex-start', minHeight: 38, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 19, backgroundColor: colors.surfaceHigh, marginBottom: 6 },
  signupBackText: { color: colors.primary, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 11 },
  signupEyebrow: { color: colors.primary, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 9, letterSpacing: 1.4 },
  signupTitle: { color: colors.ink, fontFamily: 'PlayfairDisplay_600SemiBold', fontSize: 24, lineHeight: 30 },
  fieldRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  fieldHalf: { flex: 1, minWidth: 138 },
  signupProgress: { flexDirection: 'row', gap: 6, marginTop: 2 },
  progressSegment: { flex: 1, height: 5, borderRadius: 3, backgroundColor: colors.surfaceHighest },
  progressSegmentActive: { backgroundColor: colors.primary },
  stepLabel: { color: colors.muted, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 9, textAlign: 'right' },
  sectionTitle: { color: colors.ink, fontFamily: 'PlayfairDisplay_600SemiBold', fontSize: 20, marginBottom: 2 },
  choiceCard: { minHeight: 66, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, borderRadius: 16, borderWidth: 1, borderColor: colors.outlineSoft, backgroundColor: colors.white, padding: 14 },
  choiceCardActive: { borderColor: colors.primary, backgroundColor: colors.roseLight },
  choiceCardCopy: { flex: 1, gap: 4 },
  choiceCardTitle: { color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 13 },
  choiceCardHint: { color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 10, lineHeight: 15 },
  booleanChoice: { gap: 4 },
  booleanChoiceOptions: { flexDirection: 'row', gap: 8 },
  booleanChoiceButton: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 14, borderWidth: 1, borderColor: colors.outlineSoft, backgroundColor: colors.white },
  booleanChoiceActiveText: { color: colors.primary },
  multilineInput: { minHeight: 100, paddingTop: 12, textAlignVertical: 'top' },
  countryPicker: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: 16, borderWidth: 1, borderColor: colors.outlineSoft, backgroundColor: colors.white, paddingHorizontal: 14 },
  countryPickerText: { flex: 1, color: colors.ink, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 13 },
  placeholderText: { color: colors.outline },
  countryChevron: { color: colors.outline, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 18 },
  separator: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 7 },
  separatorLine: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: colors.outlineSoft },
  separatorText: { color: colors.outline, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 9, letterSpacing: 1 },
  guestButton: { minHeight: 62, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderRadius: 18, padding: 15, gap: 10 },
  inviteButtonCopy: { flex: 1, gap: 3 },
  guestButtonTitle: { color: colors.primary, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 12 },
  guestButtonText: { color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 10 },
  invitationCodeCard: { borderRadius: 16, borderWidth: 1, borderColor: colors.outlineSoft, backgroundColor: colors.surface, padding: 13, gap: 9 },
  codeInput: { minHeight: 52, borderRadius: 14, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.outlineSoft, paddingHorizontal: 14, color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 16, letterSpacing: 2, textAlign: 'center' },
  invitationHint: { color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 10, lineHeight: 15, textAlign: 'center' },
  supportLink: { minHeight: 38, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 4 },
  supportLinkText: { color: colors.primary, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 11 },
  footer: { color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 9, lineHeight: 15, textAlign: 'center', paddingHorizontal: 12 },
  countryModalRoot: { flex: 1, justifyContent: 'flex-end' },
  countryBackdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(29,27,25,0.42)' },
  countrySheet: { maxHeight: '78%', borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: colors.background, paddingHorizontal: 18, paddingTop: 10, paddingBottom: 24, gap: 12 },
  countryHandle: { width: 42, height: 4, alignSelf: 'center', borderRadius: 2, backgroundColor: colors.outlineSoft },
  countryTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  countryEyebrow: { color: colors.primary, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 9, letterSpacing: 1.2 },
  countryTitle: { color: colors.ink, fontFamily: 'PlayfairDisplay_600SemiBold', fontSize: 23 },
  countryClose: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 20, backgroundColor: colors.surfaceHigh },
  countryCloseText: { color: colors.muted, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 24, lineHeight: 27 },
  countrySearch: { minHeight: 50, borderRadius: 16, borderWidth: 1, borderColor: colors.outlineSoft, backgroundColor: colors.white, paddingHorizontal: 14, color: colors.ink, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 13 },
  countryList: { maxHeight: 400 },
  countryListContent: { gap: 8, paddingBottom: 8 },
  countryOption: { minHeight: 58, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: 16, borderWidth: 1, borderColor: colors.outlineSoft, backgroundColor: colors.white, paddingHorizontal: 14 },
  countryOptionActive: { borderColor: colors.primary, backgroundColor: colors.roseLight },
  countryOptionCopy: { flex: 1, gap: 2 },
  countryOptionName: { color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 12 },
  countryOptionCurrency: { color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 10 },
  countryCheck: { color: colors.primary, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 16 },
}));
