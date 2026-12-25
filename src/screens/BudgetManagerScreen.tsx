import { useCallback, useEffect, useState } from 'react'
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native'
import { LocalizedText as Text, LocalizedTextInput as TextInput } from '../components/LocalizedText'
import { apiRequest } from '../lib/api'
import { getRuntimeLocale } from '../i18n'
import { DatePickerField } from '../components/DateTimeFields'
import type { WeddingBudget, WeddingExpense } from '../lib/types'
import { colors, createThemedStyles } from '../theme'

const currencyOptions = [
  { country: 'Afrique du Sud', currency: 'ZAR', symbol: 'R' },
  { country: 'Algérie', currency: 'DZD', symbol: 'د.ج' },
  { country: 'Arabie saoudite', currency: 'SAR', symbol: '﷼' },
  { country: 'Burundi', currency: 'BIF', symbol: 'FBu' },
  { country: 'Cameroun', currency: 'XAF', symbol: 'FCFA' },
  { country: 'Canada', currency: 'CAD', symbol: '$' },
  { country: 'République démocratique du Congo', currency: 'CDF', symbol: 'FC' },
  { country: 'République du Congo', currency: 'XAF', symbol: 'FCFA' },
  { country: 'Côte d’Ivoire', currency: 'XOF', symbol: 'FCFA' },
  { country: 'Égypte', currency: 'EGP', symbol: '£' },
  { country: 'Émirats arabes unis', currency: 'AED', symbol: 'د.إ' },
  { country: 'États-Unis', currency: 'USD', symbol: '$' },
  { country: 'Ghana', currency: 'GHS', symbol: 'GH₵' },
  { country: 'Inde', currency: 'INR', symbol: '₹' },
  { country: 'Japon', currency: 'JPY', symbol: '¥' },
  { country: 'Kenya', currency: 'KES', symbol: 'KSh' },
  { country: 'Maroc', currency: 'MAD', symbol: 'DH' },
  { country: 'Nigeria', currency: 'NGN', symbol: '₦' },
  { country: 'Royaume-Uni', currency: 'GBP', symbol: '£' },
  { country: 'Rwanda', currency: 'RWF', symbol: 'FRw' },
  { country: 'Sénégal', currency: 'XOF', symbol: 'FCFA' },
  { country: 'Suisse', currency: 'CHF', symbol: 'CHF' },
  { country: 'Tunisie', currency: 'TND', symbol: 'DT' },
  { country: 'Zone euro', currency: 'EUR', symbol: '€' },
  { country: 'Brésil', currency: 'BRL', symbol: 'R$' },
  { country: 'Chine', currency: 'CNY', symbol: '¥' },
]

export default function BudgetManagerScreen({
  weddingId,
  accessToken,
}: {
  weddingId: string
  accessToken: string
}) {
  const [budget, setBudget] = useState<WeddingBudget | null>(null)
  const [totalDraft, setTotalDraft] = useState('')
  const [currencyDraft, setCurrencyDraft] = useState('EUR')
  const [category, setCategory] = useState('')
  const [vendor, setVendor] = useState('')
  const [amount, setAmount] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [paymentDrafts, setPaymentDrafts] = useState<Record<string, string>>({})
  const [calendarView, setCalendarView] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const result = await apiRequest<WeddingBudget>(`/api/weddings/${weddingId}/budget`, {
        token: accessToken,
      })
      setBudget(result)
      setTotalDraft(String(result.summary.totalAmount))
      setCurrencyDraft(result.currencyCode)
    } catch (requestError) {
      setError(errorMessage(requestError))
    } finally {
      setLoading(false)
    }
  }, [accessToken, weddingId])

  useEffect(() => {
    void load()
  }, [load])

  const saveBudget = async () => {
    const totalAmount = Number(totalDraft)
    if (!Number.isFinite(totalAmount) || totalAmount < 0) {
      setError('Saisissez un budget positif ou nul.')
      return
    }
    if (!currencyOptions.some((option) => option.currency === currencyDraft)) {
      setError('Sélectionnez la devise correspondant à votre pays.')
      return
    }
    await perform(async () => {
      await apiRequest(`/api/weddings/${weddingId}/budget`, {
        method: 'PUT',
        token: accessToken,
        body: { totalAmount, currencyCode: currencyDraft.trim().toUpperCase() },
      })
      await load()
    })
  }

  const createExpense = async () => {
    const parsedAmount = Number(amount)
    if (!category.trim() || !vendor.trim() || !Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('Renseignez la catégorie, le prestataire et un montant supérieur à zéro.')
      return
    }
    await perform(async () => {
      await apiRequest(`/api/weddings/${weddingId}/expenses`, {
        method: 'POST',
        token: accessToken,
        body: {
          category: category.trim(),
          vendorName: vendor.trim(),
          amount: parsedAmount,
          dueDate: dueDate.trim() || null,
        },
      })
      setCategory('')
      setVendor('')
      setAmount('')
      setDueDate('')
      await load()
    })
  }

  const recordPayment = async (expense: WeddingExpense) => {
    const paymentAmount = Number(paymentDrafts[expense.id])
    if (!Number.isFinite(paymentAmount) || paymentAmount <= 0) {
      setError('Saisissez un montant de paiement supérieur à zéro.')
      return
    }
    await perform(async () => {
      await apiRequest(`/api/weddings/${weddingId}/expenses/${expense.id}/payments`, {
        method: 'POST',
        token: accessToken,
        body: { amount: paymentAmount },
      })
      setPaymentDrafts((drafts) => ({ ...drafts, [expense.id]: '' }))
      await load()
    })
  }

  const deleteExpense = (expense: WeddingExpense) => {
    Alert.alert(
      'Supprimer cette dépense ?',
      `${expense.vendorName} · ${formatMoney(expense.amount, budget?.currencyCode ?? 'EUR')}`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer',
          style: 'destructive',
          onPress: () => {
            void perform(async () => {
              await apiRequest(`/api/weddings/${weddingId}/expenses/${expense.id}`, {
                method: 'DELETE',
                token: accessToken,
              })
              await load()
            })
          },
        },
      ],
    )
  }

  const perform = async (action: () => Promise<void>) => {
    setSaving(true)
    setError('')
    try {
      await action()
    } catch (requestError) {
      setError(errorMessage(requestError))
    } finally {
      setSaving(false)
    }
  }

  const expenses = budget?.expenses ?? []
  const displayedExpenses = calendarView
    ? expenses.filter((expense) => expense.dueDate)
    : expenses

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled">
      <View style={styles.intro}>
        <Text style={styles.eyebrow}>PILOTAGE DU MARIAGE</Text>
        <Text style={styles.title}>Budget & prestataires</Text>
        <Text style={styles.description}>Suivez les dépenses, les échéances et les paiements réels de votre événement.</Text>
      </View>

      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      {loading ? (
        <ActivityIndicator color={colors.primary} style={styles.loader} />
      ) : (
        <>
          <View style={styles.summaryCard}>
            <Text style={styles.eyebrow}>ENVELOPPE MARIAGE</Text>
            <Text style={styles.total}>{formatMoney(budget?.summary.totalAmount ?? 0, budget?.currencyCode ?? 'EUR')}</Text>
            <View style={styles.summaryRow}>
              <SummaryItem label="Engagé" value={budget?.summary.committedAmount ?? 0} currency={budget?.currencyCode ?? 'EUR'} />
              <SummaryItem label="Déjà payé" value={budget?.summary.paidAmount ?? 0} currency={budget?.currencyCode ?? 'EUR'} />
              <SummaryItem label="Disponible" value={budget?.summary.availableAmount ?? 0} currency={budget?.currencyCode ?? 'EUR'} />
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Enveloppe totale</Text>
            <View style={styles.inputRow}>
              <TextInput
                accessibilityLabel="Budget total"
                keyboardType="decimal-pad"
                onChangeText={setTotalDraft}
                placeholder="Montant"
                style={[styles.input, styles.amountInput]}
                value={totalDraft}
              />
              <CurrencyPicker
                value={currencyDraft}
                onChange={setCurrencyDraft}
              />
            </View>
            <ActionButton label="Enregistrer le budget" disabled={saving} onPress={() => void saveBudget()} />
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Ajouter un prestataire</Text>
            <TextInput onChangeText={setCategory} placeholder="Catégorie (ex. Traiteur)" style={styles.input} value={category} />
            <TextInput onChangeText={setVendor} placeholder="Nom du prestataire" style={styles.input} value={vendor} />
            <TextInput
              keyboardType="decimal-pad"
              onChangeText={setAmount}
              placeholder="Montant total"
              style={styles.input}
              value={amount}
            />
            <Text style={styles.label}>Échéance (facultative)</Text>
            <DatePickerField
              onChange={setDueDate}
              placeholder="Choisir une date"
              value={dueDate}
            />
            <ActionButton label="Ajouter la dépense" disabled={saving} onPress={() => void createExpense()} />
          </View>

          <View style={styles.listHeader}>
            <View>
              <Text style={styles.sectionTitle}>{calendarView ? 'Échéances' : 'Dépenses'}</Text>
              <Text style={styles.description}>{expenses.length} prestataire(s)</Text>
            </View>
            <Pressable accessibilityRole="button" onPress={() => setCalendarView((value) => !value)}>
              <Text style={styles.toggleText}>{calendarView ? 'Toutes les dépenses' : 'Voir les échéances'}</Text>
            </Pressable>
          </View>

          {displayedExpenses.length ? displayedExpenses.map((expense) => (
            <View key={expense.id} style={styles.expenseCard}>
              <View style={styles.expenseHeader}>
                <View style={styles.expenseCopy}>
                  <Text style={styles.category}>{expense.category}</Text>
                  <Text style={styles.vendor}>{expense.vendorName}</Text>
                  <Text style={styles.detail}>
                    {expense.dueDate ? `Échéance : ${formatDate(expense.dueDate)} · ` : ''}
                    {formatMoney(expense.remainingAmount, budget?.currencyCode ?? 'EUR')} restant
                  </Text>
                </View>
                <Pressable accessibilityLabel={`Supprimer ${expense.vendorName}`} accessibilityRole="button" onPress={() => deleteExpense(expense)}>
                  <Text style={styles.delete}>Supprimer</Text>
                </Pressable>
              </View>
              <View style={styles.paymentRow}>
                <Text style={styles.amountLabel}>Total : {formatMoney(expense.amount, budget?.currencyCode ?? 'EUR')}</Text>
                <Text style={styles.amountLabel}>Payé : {formatMoney(expense.paidAmount, budget?.currencyCode ?? 'EUR')}</Text>
              </View>
              {expense.remainingAmount > 0 ? (
                <View style={styles.paymentForm}>
                  <TextInput
                    accessibilityLabel={`Paiement pour ${expense.vendorName}`}
                    keyboardType="decimal-pad"
                    onChangeText={(value) => setPaymentDrafts((drafts) => ({ ...drafts, [expense.id]: value }))}
                    placeholder="Montant du paiement"
                    style={[styles.input, styles.paymentInput]}
                    value={paymentDrafts[expense.id] ?? ''}
                  />
                  <Pressable
                    accessibilityRole="button"
                    disabled={saving}
                    onPress={() => void recordPayment(expense)}
                    style={[styles.smallButton, saving && styles.disabled]}
                  >
                    <Text style={styles.smallButtonText}>Payer</Text>
                  </Pressable>
                </View>
              ) : null}
            </View>
          )) : (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyText}>
                {calendarView ? 'Aucune échéance renseignée.' : 'Aucune dépense enregistrée pour le moment.'}
              </Text>
            </View>
          )}
        </>
      )}
    </ScrollView>
  )
}

function SummaryItem({ label, value, currency }: { label: string; value: number; currency: string }) {
  return (
    <View style={styles.summaryItem}>
      <Text style={styles.summaryLabel}>{label}</Text>
      <Text numberOfLines={1} adjustsFontSizeToFit style={styles.summaryValue}>{formatMoney(value, currency)}</Text>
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
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[styles.primaryButton, disabled && styles.disabled]}>
      <Text style={styles.primaryButtonText}>{label}</Text>
    </Pressable>
  )
}

function CurrencyPicker({
  value,
  onChange,
}: {
  value: string
  onChange: (currency: string) => void
}) {
  const [visible, setVisible] = useState(false)
  const [search, setSearch] = useState('')
  const selected = currencyOptions.find((option) => option.currency === value) ?? currencyOptions[currencyOptions.length - 2]
  const normalizedSearch = search.trim().toLocaleLowerCase(getRuntimeLocale())
  const filtered = currencyOptions.filter((option) =>
    `${option.country} ${option.currency}`.toLocaleLowerCase(getRuntimeLocale()).includes(normalizedSearch),
  )

  const open = () => {
    Keyboard.dismiss()
    setVisible(true)
  }

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Pays et devise : ${selected.country}, ${selected.currency}`}
        onPress={open}
        style={styles.currencyPicker}
      >
        <View style={styles.currencyCode}>
          <Text style={styles.currencyCodeText}>{selected.currency}</Text>
        </View>
        <View style={styles.currencyCopy}>
          <Text numberOfLines={1} style={styles.currencyCountry}>{selected.country}</Text>
          <Text style={styles.currencyName}>{selected.symbol} · {selected.currency}</Text>
        </View>
        <Text style={styles.currencyChevron}>⌄</Text>
      </Pressable>

      <Modal
        animationType="slide"
        onRequestClose={() => setVisible(false)}
        transparent
        visible={visible}
      >
        <View style={styles.currencyModalRoot}>
          <Pressable
            accessibilityLabel="Fermer la sélection de devise"
            onPress={() => setVisible(false)}
            style={styles.currencyBackdrop}
          />
          <View style={styles.currencySheet}>
            <View style={styles.currencyHandle} />
            <View style={styles.currencyTitleRow}>
              <View>
                <Text style={styles.currencyEyebrow}>MONNAIE DU MARIAGE</Text>
                <Text style={styles.currencyTitle}>Choisir selon le pays</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Fermer"
                onPress={() => setVisible(false)}
                style={styles.currencyClose}
              >
                <Text style={styles.currencyCloseText}>×</Text>
              </Pressable>
            </View>
            <TextInput
              autoCapitalize="none"
              onChangeText={setSearch}
              placeholder="Rechercher un pays ou une devise"
              placeholderTextColor={colors.outline}
              style={styles.currencySearch}
              value={search}
            />
            <ScrollView
              keyboardShouldPersistTaps="handled"
              style={styles.currencyList}
              contentContainerStyle={styles.currencyListContent}
            >
              {filtered.map((option) => {
                const active = option.currency === value
                return (
                  <Pressable
                    key={`${option.country}-${option.currency}`}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => {
                      onChange(option.currency)
                      setVisible(false)
                      setSearch('')
                    }}
                    style={[styles.currencyOption, active && styles.currencyOptionActive]}
                  >
                    <View style={styles.currencyOptionCode}>
                      <Text style={styles.currencyOptionCodeText}>
                        {option.symbol}
                      </Text>
                    </View>
                    <View style={styles.currencyOptionCopy}>
                      <Text style={[styles.currencyOptionCountry, active && styles.currencyOptionCountryActive]}>
                        {option.country}
                      </Text>
                      <Text style={styles.currencyOptionName}>
                        {option.currency}
                      </Text>
                    </View>
                    {active ? <Text style={styles.currencyCheck}>✓</Text> : null}
                  </Pressable>
                )
              })}
              {!filtered.length ? (
                <Text style={styles.currencyEmpty}>Aucun pays ou devise trouvé.</Text>
              ) : null}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  )
}

function formatMoney(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat(getRuntimeLocale(), { style: 'currency', currency }).format(amount)
  } catch {
    return `${amount.toLocaleString(getRuntimeLocale())} ${currency}`
  }
}

function formatDate(value: string): string {
  const date = new Date(`${value}T00:00:00`)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString(getRuntimeLocale())
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Une erreur inattendue est survenue.'
}

const styles = createThemedStyles(() => StyleSheet.create({
  content: { width: '100%', maxWidth: 900, alignSelf: 'center', padding: 16, paddingBottom: 40, gap: 16 },
  intro: { gap: 4 },
  eyebrow: { color: colors.primary, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 10, letterSpacing: 1.4 },
  title: { color: colors.ink, fontFamily: 'PlayfairDisplay_600SemiBold', fontSize: 28 },
  description: { color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 12, lineHeight: 18 },
  summaryCard: { backgroundColor: colors.primary, borderRadius: 25, padding: 19, gap: 10 },
  total: { color: colors.white, fontFamily: 'PlayfairDisplay_600SemiBold', fontSize: 31 },
  summaryRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 4 },
  summaryItem: { flex: 1, minWidth: 78, gap: 4 },
  summaryLabel: { color: '#F5DED5', fontFamily: 'PlusJakartaSans_400Regular', fontSize: 10 },
  summaryValue: { color: colors.white, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 13 },
  card: { backgroundColor: colors.white, borderRadius: 22, borderWidth: 1, borderColor: colors.outlineSoft, padding: 16, gap: 11 },
  cardTitle: { color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 14 },
  inputRow: { flexDirection: 'row', gap: 8 },
  input: { minHeight: 50, borderRadius: 15, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.outlineSoft, paddingHorizontal: 13, color: colors.ink, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 14 },
  amountInput: { flex: 1 },
  currencyPicker: { flex: 1.15, minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 16, borderWidth: 1, borderColor: colors.outlineSoft, backgroundColor: colors.white, paddingHorizontal: 8 },
  currencyCode: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22, backgroundColor: colors.roseLight },
  currencyCodeText: { color: colors.primary, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 10 },
  currencyCopy: { flex: 1, minWidth: 0, gap: 2 },
  currencyCountry: { color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 10 },
  currencyName: { color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 9 },
  currencyChevron: { color: colors.outline, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 16 },
  currencyModalRoot: { flex: 1, justifyContent: 'flex-end' },
  currencyBackdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(29,27,25,0.42)' },
  currencySheet: { maxHeight: '82%', borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: colors.background, paddingHorizontal: 18, paddingTop: 10, paddingBottom: 24, gap: 14 },
  currencyHandle: { width: 42, height: 4, alignSelf: 'center', borderRadius: 2, backgroundColor: colors.outlineSoft },
  currencyTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  currencyEyebrow: { color: colors.primary, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 9, letterSpacing: 1.2 },
  currencyTitle: { color: colors.ink, fontFamily: 'PlayfairDisplay_600SemiBold', fontSize: 23 },
  currencyClose: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 20, backgroundColor: colors.surfaceHigh },
  currencyCloseText: { color: colors.muted, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 24, lineHeight: 27 },
  currencySearch: { minHeight: 50, borderRadius: 16, borderWidth: 1, borderColor: colors.outlineSoft, backgroundColor: colors.white, paddingHorizontal: 14, color: colors.ink, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 13 },
  currencyList: { maxHeight: 390 },
  currencyListContent: { gap: 8, paddingBottom: 8 },
  currencyOption: { minHeight: 66, flexDirection: 'row', alignItems: 'center', gap: 11, borderRadius: 18, borderWidth: 1, borderColor: colors.outlineSoft, backgroundColor: colors.white, paddingHorizontal: 12 },
  currencyOptionActive: { borderColor: colors.primary, backgroundColor: '#FFF7F2' },
  currencyOptionCode: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22, backgroundColor: colors.surfaceHigh },
  currencyOptionCodeText: { color: colors.primary, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 12 },
  currencyOptionCopy: { flex: 1, gap: 3 },
  currencyOptionCountry: { color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 12 },
  currencyOptionCountryActive: { color: colors.primary },
  currencyOptionName: { color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 10 },
  currencyCheck: { color: colors.primary, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 16 },
  currencyEmpty: { color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 12, textAlign: 'center', paddingVertical: 20 },
  primaryButton: { minHeight: 50, borderRadius: 25, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  primaryButtonText: { color: colors.white, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 12 },
  disabled: { opacity: 0.5 },
  error: { color: '#A22F22', backgroundColor: '#FCE8E5', borderRadius: 14, padding: 12, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 12 },
  loader: { marginVertical: 28 },
  listHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 4 },
  sectionTitle: { color: colors.ink, fontFamily: 'PlayfairDisplay_500Medium', fontSize: 22 },
  toggleText: { color: colors.primary, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 11 },
  expenseCard: { backgroundColor: colors.white, borderRadius: 20, borderWidth: 1, borderColor: colors.outlineSoft, padding: 15, gap: 11 },
  expenseHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  expenseCopy: { flex: 1, gap: 3 },
  category: { color: colors.primary, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 10, textTransform: 'uppercase', letterSpacing: 0.6 },
  vendor: { color: colors.ink, fontFamily: 'PlayfairDisplay_600SemiBold', fontSize: 19 },
  detail: { color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 11, lineHeight: 16 },
  delete: { color: '#A22F22', fontFamily: 'PlusJakartaSans_500Medium', fontSize: 11, padding: 6 },
  paymentRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 },
  amountLabel: { color: colors.muted, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 11 },
  paymentForm: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  paymentInput: { flex: 1 },
  smallButton: { minHeight: 44, borderRadius: 22, backgroundColor: colors.sage, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  smallButtonText: { color: colors.white, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 11 },
  emptyCard: { alignItems: 'center', backgroundColor: colors.surface, borderRadius: 20, padding: 24 },
  emptyText: { color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 12, textAlign: 'center' },
  label: { color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 12 },
}));
