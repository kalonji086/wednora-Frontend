import { useMemo, useState } from 'react'
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native'
import { LocalizedText as Text, LocalizedTextInput as TextInput } from '../components/LocalizedText'
import { Ionicons } from '@expo/vector-icons'
import { apiRequest } from '../lib/api'
import { useAppPreferences } from '../preferences/AppPreferencesContext'
import { colors, createThemedStyles } from '../theme'

const faqItems = [
  {
    question: 'Comment créer mon compte Wednora ?',
    answer: 'Choisissez « Créer un nouveau compte », complétez les informations des mariés, du mariage et votre adresse, puis validez. Votre e-mail et votre mot de passe vous serviront à vous reconnecter.',
  },
  {
    question: 'Comment ajouter ou inviter des invités ?',
    answer: 'Depuis votre tableau de bord, ouvrez « Invités & invitations ». Ajoutez les coordonnées des invités, puis préparez ou envoyez leur invitation.',
  },
  {
    question: 'Comment un invité confirme-t-il sa présence ?',
    answer: 'L’invité ouvre « Vous êtes invité ? » sur l’écran de connexion, saisit l’adresse e-mail de l’invitation et le code personnel reçu par e-mail, puis renseigne sa réponse.',
  },
  {
    question: 'Comment rejoindre un mariage comme co-organisateur ?',
    answer: 'Sur l’écran de connexion, ouvrez « Vous êtes invité ou co-organisateur délégué ? », puis saisissez l’adresse e-mail et le code reçus. Aucun compte n’est nécessaire : votre espace affiche directement les modules qui vous sont attribués.',
  },
  {
    question: 'J’ai perdu mon code d’invitation, que faire ?',
    answer: 'Demandez aux mariés de renvoyer votre invitation depuis la gestion des invités. Le code est personnel et ne peut être remplacé que par les organisateurs.',
  },
  {
    question: 'Où suivre mon budget de mariage ?',
    answer: 'Ouvrez « Budget & prestataires » depuis le tableau de bord pour enregistrer les dépenses, paiements et montants restants.',
  },
  {
    question: 'Comment modifier les informations de mon mariage ?',
    answer: 'Depuis le tableau de bord, ouvrez le module correspondant : invités, budget ou studio de faire-part. Pour une information qui ne peut pas être modifiée, envoyez-nous une demande ci-dessous.',
  },
]

export default function SupportScreen({
  accessToken,
  isGuest = false,
  onBack,
  backLabel = 'Retour au tableau de bord',
}: {
  accessToken?: string
  isGuest?: boolean
  onBack: () => void
  backLabel?: string
}) {
  const [query, setQuery] = useState('')
  const [expandedFaq, setExpandedFaq] = useState<string | null>(null)
  const [subject, setSubject] = useState('')
  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const { preferences, t } = useAppPreferences()
  const filteredFaqs = useMemo(() => {
    const locale = preferences.language === 'en' ? 'en' : 'fr'
    const normalizedQuery = query.trim().toLocaleLowerCase(locale)
    if (!normalizedQuery) return faqItems
    return faqItems.filter(({ question, answer }) =>
      `${t(question)} ${t(answer)}`.toLocaleLowerCase(locale).includes(normalizedQuery),
    )
  }, [preferences.language, query, t])
  const canSubmit = Boolean(accessToken) && subject.trim().length >= 4 && message.trim().length >= 20

  const submitRequest = async () => {
    if (!accessToken || !canSubmit || sending) return
    setSending(true)
    setError('')
    setSubmitted(false)
    try {
      await apiRequest('/api/support/requests', {
        method: 'POST',
        token: accessToken,
        body: { subject: subject.trim(), message: message.trim() },
      })
      setSubject('')
      setMessage('')
      setSubmitted(true)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'La demande n’a pas pu être envoyée.')
    } finally {
      setSending(false)
    }
  }

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.introCard}>
        <View style={styles.introIcon}>
          <Ionicons name="chatbubbles-outline" size={23} color={colors.primary} />
        </View>
        <Text style={styles.eyebrow}>NOUS SOMMES LÀ POUR VOUS</Text>
        <Text style={styles.title}>Centre d’aide</Text>
        <Text style={styles.description}>
          {accessToken
            ? 'Consultez les réponses rapides ou envoyez une demande à l’équipe Wednora.'
              : isGuest
                ? 'Consultez les réponses rapides. Pour une question sur votre invitation, contactez les mariés.'
                : 'Consultez les réponses rapides. Connectez-vous pour contacter l’équipe Wednora.'}
        </Text>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Questions fréquentes</Text>
        <View style={styles.searchBox}>
          <Ionicons name="search-outline" size={18} color={colors.outline} />
          <TextInput
            accessibilityLabel="Rechercher dans les questions fréquentes"
            onChangeText={setQuery}
            placeholder="Rechercher une réponse"
            placeholderTextColor={colors.outline}
            style={styles.searchInput}
            value={query}
          />
        </View>
        {filteredFaqs.length ? filteredFaqs.map(({ question, answer }) => {
          const expanded = expandedFaq === question
          return (
            <Pressable
              key={question}
              accessibilityRole="button"
              accessibilityState={{ expanded }}
              onPress={() => setExpandedFaq(expanded ? null : question)}
              style={styles.faqCard}
            >
              <View style={styles.faqQuestionRow}>
                <Text style={styles.faqQuestion}>{question}</Text>
                <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={18} color={colors.primary} />
              </View>
              {expanded ? <Text style={styles.faqAnswer}>{answer}</Text> : null}
            </Pressable>
          )
        }) : (
          <View style={styles.emptyFaq}>
            <Text style={styles.emptyFaqText}>
              {accessToken
                ? 'Aucune réponse trouvée. Envoyez-nous votre question ci-dessous.'
                : isGuest
                  ? 'Aucune réponse trouvée. Contactez les mariés pour une question sur votre invitation.'
                  : 'Aucune réponse trouvée. Connectez-vous pour contacter l’équipe Wednora.'}
            </Text>
          </View>
        )}
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Contacter le support</Text>
        {accessToken ? (
          <>
            <Text style={styles.sectionDescription}>Votre demande sera transmise à l’équipe d’assistance.</Text>
            <View style={styles.formCard}>
              <Text style={styles.label}>Sujet *</Text>
              <TextInput
                accessibilityLabel="Sujet de la demande d’aide"
                maxLength={120}
                onChangeText={setSubject}
                placeholder="Ex. Problème avec une invitation"
                placeholderTextColor={colors.outline}
                style={styles.input}
                value={subject}
              />
              <Text style={styles.label}>Votre question ou problème *</Text>
              <TextInput
                accessibilityLabel="Message de la demande d’aide"
                maxLength={5000}
                multiline
                onChangeText={setMessage}
                placeholder="Décrivez votre demande (20 caractères minimum)"
                placeholderTextColor={colors.outline}
                style={[styles.input, styles.messageInput]}
                textAlignVertical="top"
                value={message}
              />
              {error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : null}
              {submitted ? (
                <View style={styles.successCard}>
                  <Ionicons name="checkmark-circle-outline" size={19} color={colors.sage} />
                  <Text style={styles.successText}>Votre demande a bien été envoyée à l’équipe Wednora.</Text>
                </View>
              ) : null}
              <Pressable
                accessibilityRole="button"
                disabled={!canSubmit || sending}
                onPress={() => void submitRequest()}
                style={({ pressed }) => [
                  styles.submitButton,
                  (!canSubmit || sending) && styles.buttonDisabled,
                  pressed && canSubmit && styles.buttonPressed,
                ]}
              >
                {sending ? <ActivityIndicator color={colors.white} /> : <Ionicons name="send-outline" size={17} color={colors.white} />}
                <Text style={styles.submitButtonText}>{sending ? 'Envoi…' : 'Envoyer ma demande'}</Text>
              </Pressable>
            </View>
          </>
        ) : (
          <View style={styles.publicSupportNote}>
            <Ionicons name="information-circle-outline" size={20} color={colors.primary} />
            <Text style={styles.publicSupportText}>
              {isGuest
                ? 'Les demandes à l’équipe Wednora sont réservées aux comptes connectés. Pour une question sur votre invitation, contactez les mariés.'
                : 'Connectez-vous à votre compte pour envoyer une demande à l’équipe Wednora.'}
            </Text>
          </View>
        )}
      </View>

      <Pressable accessibilityRole="button" onPress={onBack} style={styles.backButton}>
        <Ionicons name="arrow-back" size={17} color={colors.primary} />
        <Text style={styles.backText}>{backLabel}</Text>
      </Pressable>
    </ScrollView>
  )
}

const styles = createThemedStyles(() => StyleSheet.create({
  content: { width: '100%', maxWidth: 760, alignSelf: 'center', padding: 16, paddingBottom: 36, gap: 20 },
  introCard: { alignItems: 'center', borderRadius: 22, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.outlineSoft, padding: 22, gap: 8 },
  introIcon: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 24, backgroundColor: colors.surface },
  eyebrow: { color: colors.primary, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 9, letterSpacing: 1.4 },
  title: { color: colors.ink, fontFamily: 'PlayfairDisplay_600SemiBold', fontSize: 28 },
  description: { color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 12, lineHeight: 18, textAlign: 'center' },
  section: { gap: 10 },
  sectionTitle: { color: colors.ink, fontFamily: 'PlayfairDisplay_600SemiBold', fontSize: 21 },
  sectionDescription: { color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 11 },
  publicSupportNote: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, borderWidth: 1, borderColor: colors.outlineSoft, backgroundColor: colors.white, padding: 14 },
  publicSupportText: { flex: 1, color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 11, lineHeight: 17 },
  searchBox: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 9, borderRadius: 14, borderWidth: 1, borderColor: colors.outlineSoft, backgroundColor: colors.white, paddingHorizontal: 13 },
  searchInput: { flex: 1, minHeight: 46, color: colors.ink, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 12 },
  faqCard: { borderRadius: 15, borderWidth: 1, borderColor: colors.outlineSoft, backgroundColor: colors.white, padding: 14 },
  faqQuestionRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  faqQuestion: { flex: 1, color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 12, lineHeight: 18 },
  faqAnswer: { marginTop: 10, color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 11, lineHeight: 18 },
  emptyFaq: { borderRadius: 14, backgroundColor: colors.surface, padding: 14 },
  emptyFaqText: { color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 11, lineHeight: 17 },
  formCard: { borderRadius: 18, borderWidth: 1, borderColor: colors.outlineSoft, backgroundColor: colors.white, padding: 16, gap: 9 },
  label: { color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 11, marginTop: 4 },
  input: { minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: colors.outlineSoft, backgroundColor: colors.white, paddingHorizontal: 12, color: colors.ink, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 12 },
  messageInput: { minHeight: 125, paddingTop: 12 },
  errorText: { color: '#A22F22', fontFamily: 'PlusJakartaSans_500Medium', fontSize: 11, lineHeight: 16 },
  successCard: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 12, backgroundColor: colors.sageLight, padding: 11 },
  successText: { flex: 1, color: colors.sage, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 11, lineHeight: 16 },
  submitButton: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 12, backgroundColor: colors.primary, marginTop: 4 },
  submitButtonText: { color: colors.white, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 12 },
  buttonDisabled: { opacity: 0.45 },
  buttonPressed: { opacity: 0.82 },
  backButton: { minHeight: 42, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  backText: { color: colors.primary, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 11 },
}));
