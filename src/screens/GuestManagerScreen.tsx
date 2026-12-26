import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Alert,
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native'
import { LocalizedText as Text, LocalizedTextInput as TextInput } from '../components/LocalizedText'
import { getRuntimeLocale } from '../i18n'
import { colors, createThemedStyles } from '../theme'
import { DatePickerField, TimePickerField } from '../components/DateTimeFields'
import { apiRequest } from '../lib/api'
import type { BeverageStock, GuestListEntry } from '../lib/types'

type InvitationRecipientDraft = {
  key: number
  fullName: string
  email: string
  tableNumber: string
  tableName: string
}

export default function GuestManagerScreen({
  weddingId,
  accessToken,
}: {
  weddingId: string;
  accessToken: string;
}) {
  const [guests, setGuests] = useState<GuestListEntry[]>([])
  const [beverages, setBeverages] = useState<BeverageStock[]>([])
  const [movements, setMovements] = useState<Array<{ id: string; beverageName: string; movementType: string; quantity: number; note: string; createdAt: string }>>([])
  const [movementOptionId, setMovementOptionId] = useState('')
  const [movementType, setMovementType] = useState<'entry' | 'exit' | 'adjustment'>('entry')
  const [movementQuantity, setMovementQuantity] = useState('')
  const [movementNote, setMovementNote] = useState('')
  const [stockDrafts, setStockDrafts] = useState<Record<string, string>>({})
  const recipientKey = useRef(0)
  const createRecipientDraft = (): InvitationRecipientDraft => ({
    key: recipientKey.current++,
    fullName: '',
    email: '',
    tableNumber: '',
    tableName: '',
  })
  const [recipients, setRecipients] = useState<InvitationRecipientDraft[]>(() => [createRecipientDraft()])
  const [activeTab, setActiveTab] = useState<'guests' | 'beverages'>('guests')
  const [invitationStep, setInvitationStep] = useState(0)
  const [newBeverage, setNewBeverage] = useState('')
  const [newBeverageStock, setNewBeverageStock] = useState('')
  const [newBeverageStep, setNewBeverageStep] = useState(0)
  const [movementStep, setMovementStep] = useState(0)
  const [sendDate, setSendDate] = useState(getDefaultSchedule().date)
  const [sendTime, setSendTime] = useState(getDefaultSchedule().time)
  const [sendImmediately, setSendImmediately] = useState(false)
  const [emailSubject, setEmailSubject] = useState('Votre invitation au mariage de {{mariage}}')
  const [emailMessage, setEmailMessage] = useState(
    'Bonjour {{nom}},\n\nVous êtes invité(e) au mariage de {{mariage}}.\n\nOuvrez Wednora avec votre adresse e-mail et saisissez le code unique : {{code}}\n\nÀ bientôt !',
  )
  const [editingGuestId, setEditingGuestId] = useState('')
  const [editingProfileId, setEditingProfileId] = useState('')
  const [profileFullName, setProfileFullName] = useState('')
  const [profileEmail, setProfileEmail] = useState('')
  const [profileTableNumber, setProfileTableNumber] = useState('')
  const [profileTableName, setProfileTableName] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const dirtyStockIds = useRef(new Set<string>())
  const loadingRef = useRef(false)
  const queuedRefresh = useRef(false)
  const loadRef = useRef<(silent?: boolean) => Promise<void>>(async () => {})

  const load = useCallback(async (silent = false) => {
    if (loadingRef.current) {
      queuedRefresh.current = true
      return
    }
    loadingRef.current = true
    if (!silent) setLoading(true)
    try {
      const [guestResult, beverageResult, movementResult] = await Promise.allSettled([
        apiRequest<{ guests: GuestListEntry[] }>(`/api/weddings/${weddingId}/guests`, {
          token: accessToken,
        }),
        apiRequest<{ beverages: BeverageStock[] }>(`/api/weddings/${weddingId}/beverages`, {
          token: accessToken,
        }),
        apiRequest<{ movements: typeof movements }>(`/api/weddings/${weddingId}/beverages/movements`, {
          token: accessToken,
        }),
      ])
      const errors: string[] = []
      if (guestResult.status === 'fulfilled') {
        setGuests(guestResult.value.guests)
      } else {
        errors.push(`Invités : ${errorMessage(guestResult.reason)}`)
      }
      if (beverageResult.status === 'fulfilled') {
        setBeverages(beverageResult.value.beverages)
        setStockDrafts((drafts) => Object.fromEntries(
          beverageResult.value.beverages.map((beverage) => [
            beverage.id,
            dirtyStockIds.current.has(beverage.id)
              ? drafts[beverage.id] ?? String(beverage.stockQuantity)
              : String(beverage.stockQuantity),
          ]),
        ))
      } else {
        errors.push(`Boissons : ${errorMessage(beverageResult.reason)}`)
      }
      if (movementResult.status === 'fulfilled') {
        setMovements(movementResult.value.movements)
      } else {
        errors.push(`Historique des mouvements : ${errorMessage(movementResult.reason)}`)
      }
      setError(errors.join(' '))
    } catch (requestError) {
      setError(errorMessage(requestError))
    } finally {
      loadingRef.current = false
      if (!silent) setLoading(false)
      if (queuedRefresh.current) {
        queuedRefresh.current = false
        void loadRef.current(true)
      }
    }
  }, [accessToken, weddingId])

  loadRef.current = load

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    const interval = setInterval(() => void load(true), 5_000)
    return () => clearInterval(interval)
  }, [load])

  const createInvitation = async () => {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      if (!emailMessage.includes('{{code}}')) {
        throw new Error('Le message doit conserver le repère {{code}} pour transmettre le code unique.')
      }
      const scheduledAt = sendImmediately ? undefined : toIsoSchedule(sendDate, sendTime)
      const normalizedRecipients = recipients.map((recipient) => {
        const parsedTable = recipient.tableNumber.trim() ? Number(recipient.tableNumber) : null
        if (!editingGuestId && parsedTable !== null && (!Number.isSafeInteger(parsedTable) || parsedTable < 1)) {
          throw new Error(`Le numéro de table de ${recipient.fullName || 'chaque invité'} doit être un nombre positif.`)
        }
        const emailAddress = recipient.email.trim().toLowerCase()
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailAddress)) {
          throw new Error(`Saisissez une adresse e-mail valide pour ${recipient.fullName || 'chaque invité'}.`)
        }
        return {
          fullName: recipient.fullName.trim(),
          email: emailAddress,
          tableNumber: parsedTable,
          tableName: recipient.tableName.trim(),
        }
      })
      const body = {
        sendImmediately,
        ...(scheduledAt ? { scheduledAt } : {}),
        subject: emailSubject.trim(),
        textContent: emailMessage.trim(),
      }
      const result = editingGuestId
        ? await apiRequest<{ guest: GuestListEntry; message: string }>(
          `/api/weddings/${weddingId}/guests/${editingGuestId}/invitation-email`,
          {
            method: 'PATCH',
            token: accessToken,
            body: { ...body, email: normalizedRecipients[0].email },
          },
        )
        : await apiRequest<{ guests: GuestListEntry[]; message: string }>(
          `/api/weddings/${weddingId}/guests/invitations/bulk`,
          {
            method: 'POST',
            token: accessToken,
            body: { ...body, guests: normalizedRecipients },
          },
        )
      setNotice(result.message)
      setEditingGuestId('')
      setSendImmediately(false)
      setRecipients([createRecipientDraft()])
      setInvitationStep(0)
      setEmailSubject('Votre invitation au mariage de {{mariage}}')
      setEmailMessage(
        'Bonjour {{nom}},\n\nVous êtes invité(e) au mariage de {{mariage}}.\n\nOuvrez Wednora avec votre adresse e-mail et saisissez le code unique : {{code}}\n\nÀ bientôt !',
      )
      const nextSchedule = getDefaultSchedule()
      setSendDate(nextSchedule.date)
      setSendTime(nextSchedule.time)
      await load()
    } catch (requestError) {
      setError(errorMessage(requestError))
    } finally {
      setSaving(false)
    }
  }

  const updateRecipient = (key: number, field: keyof Omit<InvitationRecipientDraft, 'key'>, value: string) => {
    setRecipients((current) => current.map((recipient) => (
      recipient.key === key ? { ...recipient, [field]: value } : recipient
    )))
  }

  const nextInvitationStep = () => {
    setError('')
    if (invitationStep === 0) {
      if (recipients.length === 0 || recipients.length > 100) {
        setError('Ajoutez entre 1 et 100 invités.')
        return
      }
      const emails = new Set<string>()
      for (const recipient of recipients) {
        if (!editingGuestId && !recipient.fullName.trim()) {
          setError('Saisissez le nom de chaque invité.')
          return
        }
        const email = recipient.email.trim().toLowerCase()
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          setError(`Vérifiez l’adresse e-mail de ${recipient.fullName || 'chaque invité'}.`)
          return
        }
        if (emails.has(email)) {
          setError(`L’adresse ${email} apparaît plusieurs fois.`)
          return
        }
        emails.add(email)
        const tableNumber = recipient.tableNumber.trim() ? Number(recipient.tableNumber) : null
        if (!editingGuestId && tableNumber !== null && (!Number.isSafeInteger(tableNumber) || tableNumber < 1)) {
          setError(`Le numéro de table de ${recipient.fullName} doit être un nombre positif.`)
          return
        }
      }
    }
    if (invitationStep === 1 && !sendImmediately) {
      try {
        toIsoSchedule(sendDate, sendTime)
      } catch (scheduleError) {
        setError(errorMessage(scheduleError))
        return
      }
    }
    setInvitationStep((step) => Math.min(step + 1, 2))
  }

  const editGuestInvitation = (guest: GuestListEntry) => {
    const beginEdit = () => {
      const savedSchedule = guest.invitation_email_scheduled_at
        ? new Date(guest.invitation_email_scheduled_at)
        : null
      const schedule = savedSchedule && savedSchedule.getTime() > Date.now() + 60_000
        ? savedSchedule
        : null
      setEditingGuestId(guest.id)
      setSendImmediately(false)
      setRecipients([{
        ...createRecipientDraft(),
        fullName: guest.full_name,
        email: guest.email ?? '',
        tableNumber: guest.table_number === null ? '' : String(guest.table_number),
        tableName: guest.table_name,
      }])
      setInvitationStep(0)
      setEmailSubject(guest.invitation_email_subject || 'Votre invitation au mariage de {{mariage}}')
      setEmailMessage(
        guest.invitation_email_text
        || 'Bonjour {{nom}},\n\nVous êtes invité(e) au mariage de {{mariage}}.\n\nOuvrez Wednora avec votre adresse e-mail et saisissez le code unique : {{code}}\n\nÀ bientôt !',
      )
      const nextSchedule = schedule
        ? { date: formatDateInput(schedule), time: formatTimeInput(schedule) }
        : getDefaultSchedule()
      setSendDate(nextSchedule.date)
      setSendTime(nextSchedule.time)
      setNotice('')
      setError('')
    }

    if (guest.invitation_email_status === 'not_scheduled') {
      beginEdit()
      return
    }
    Alert.alert(
      'Reprogrammer l’invitation',
      'Un nouveau code unique sera généré et l’ancien code sera invalidé.',
      [
        { text: 'Annuler', style: 'cancel' },
        { text: 'Continuer', onPress: beginEdit },
      ],
    )
  }

  const cancelEdit = () => {
    setEditingGuestId('')
    setSendImmediately(false)
    setRecipients([createRecipientDraft()])
    setInvitationStep(0)
    setError('')
    const nextSchedule = getDefaultSchedule()
    setSendDate(nextSchedule.date)
    setSendTime(nextSchedule.time)
  }

  const beginProfileEdit = (guest: GuestListEntry) => {
    setEditingProfileId(guest.id)
    setProfileFullName(guest.full_name)
    setProfileEmail(guest.email ?? '')
    setProfileTableNumber(guest.table_number === null ? '' : String(guest.table_number))
    setProfileTableName(guest.table_name)
    setError('')
  }

  const saveGuestProfile = async (guestId: string) => {
    const fullName = profileFullName.trim()
    const email = profileEmail.trim().toLowerCase()
    const tableNumber = profileTableNumber.trim() ? Number(profileTableNumber) : null
    if (!fullName) {
      setError('Le nom de l’invité est obligatoire.')
      return
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError('Saisissez une adresse e-mail valide.')
      return
    }
    if (tableNumber !== null && (!Number.isSafeInteger(tableNumber) || tableNumber < 1)) {
      setError('Le numéro de table doit être positif.')
      return
    }
    setSaving(true)
    setError('')
    try {
      const result = await apiRequest<{ guest: GuestListEntry }>(
        `/api/weddings/${weddingId}/guests/${guestId}`,
        {
          method: 'PATCH',
          token: accessToken,
          body: { fullName, email: email || null, tableNumber, tableName: profileTableName.trim() },
        },
      )
      setGuests((current) => current.map((guest) => guest.id === guestId ? result.guest : guest))
      setEditingProfileId('')
      setNotice('Les informations de l’invité ont été enregistrées. Reprogrammez son invitation pour envoyer un code à jour à l’adresse enregistrée.')
    } catch (requestError) {
      setError(errorMessage(requestError))
    } finally {
      setSaving(false)
    }
  }

  const toggleGuestInvitation = async (guest: GuestListEntry) => {
    setSaving(true)
    setError('')
    try {
      const result = await apiRequest<{ guest: GuestListEntry }>(
        `/api/weddings/${weddingId}/guests/${guest.id}/invitation-active`,
        {
          method: 'PATCH',
          token: accessToken,
          body: { active: !guest.invitation_active },
        },
      )
      setGuests((current) => current.map((item) => item.id === guest.id ? result.guest : item))
      setNotice(result.guest.invitation_active
        ? `L’invitation de ${guest.full_name} est activée.`
        : `L’invitation de ${guest.full_name} est désactivée.`)
    } catch (requestError) {
      setError(errorMessage(requestError))
    } finally {
      setSaving(false)
    }
  }

  const deleteGuest = (guest: GuestListEntry) => {
    Alert.alert(
      'Supprimer cet invité ?',
      `${guest.full_name} sera retiré de la liste et son accès à l’invitation sera supprimé.`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              setSaving(true)
              setError('')
              try {
                await apiRequest(
                  `/api/weddings/${weddingId}/guests/${guest.id}`,
                  { method: 'DELETE', token: accessToken },
                )
                setGuests((current) => current.filter((item) => item.id !== guest.id))
                if (editingProfileId === guest.id) setEditingProfileId('')
                setNotice(`${guest.full_name} a été supprimé de la liste.`)
              } catch (requestError) {
                setError(errorMessage(requestError))
              } finally {
                setSaving(false)
              }
            })()
          },
        },
      ],
    )
  }

  const saveStock = async (beverage: BeverageStock) => {
    const quantity = Number(stockDrafts[beverage.id])
    if (!Number.isSafeInteger(quantity) || quantity < beverage.reservedQuantity) {
      setError(`Le stock de ${beverage.name} doit couvrir les ${beverage.reservedQuantity} unités déjà réservées.`)
      return
    }

    setSaving(true)
    setError('')
    try {
      await apiRequest(`/api/weddings/${weddingId}/beverages/${beverage.id}/stock`, {
        method: 'PUT',
        token: accessToken,
        body: { stockQuantity: quantity },
      })
      dirtyStockIds.current.delete(beverage.id)
      await load()
    } catch (requestError) {
      setError(errorMessage(requestError))
    } finally {
      setSaving(false)
    }
  }

  const recordStockMovement = async () => {
    const quantity = Number(movementQuantity)
    if (!movementOptionId) {
      setError('Sélectionnez une boisson.')
      return
    }
    if (!Number.isSafeInteger(quantity) || quantity < 1) {
      setError('La quantité du mouvement doit être supérieure à zéro.')
      return
    }
    setSaving(true)
    setError('')
    try {
      await apiRequest(`/api/weddings/${weddingId}/beverages/${movementOptionId}/movement`, {
        method: 'POST',
        token: accessToken,
        body: { movementType, quantity, note: movementNote.trim() },
      })
      setMovementQuantity('')
      setMovementNote('')
      setMovementStep(0)
      setNotice('Mouvement de stock enregistré en temps réel.')
      await load()
    } catch (requestError) {
      setError(errorMessage(requestError))
    } finally {
      setSaving(false)
    }
  }

  const confirmGuestPreferences = async (guest: GuestListEntry, confirmed: boolean) => {
    setSaving(true)
    setError('')
    try {
      const result = await apiRequest<{ guest: GuestListEntry }>(
        `/api/weddings/${weddingId}/guests/${guest.id}/rsvp-confirm`,
        {
          method: 'PATCH',
          token: accessToken,
          body: { confirmed },
        },
      )
      setGuests((current) => current.map((item) => item.id === guest.id ? result.guest : item))
      setNotice(confirmed
        ? `Préférences de ${guest.full_name} confirmées et maintenues.`
        : `Confirmation des préférences de ${guest.full_name} annulée.`)
    } catch (requestError) {
      setError(errorMessage(requestError))
    } finally {
      setSaving(false)
    }
  }

  const addBeverage = async () => {
    const stockQuantity = newBeverageStock.trim() ? Number(newBeverageStock) : 0
    if (!Number.isSafeInteger(stockQuantity) || stockQuantity < 0) {
      setError('Saisissez une quantité de stock nulle ou positive.')
      return
    }
    setSaving(true)
    setError('')
    try {
      await apiRequest(`/api/weddings/${weddingId}/beverages`, {
        method: 'POST',
        token: accessToken,
        body: { name: newBeverage.trim(), stockQuantity },
      })
      setNewBeverage('')
      setNewBeverageStock('')
      setNewBeverageStep(0)
      await load()
    } catch (requestError) {
      setError(errorMessage(requestError))
    } finally {
      setSaving(false)
    }
  }

  const continueBeverageSetup = () => {
    setError('')
    if (!newBeverage.trim()) {
      setError('Saisissez le nom de la boisson.')
      return
    }
    setNewBeverageStep(1)
  }

  const continueMovementSetup = () => {
    setError('')
    if (!movementOptionId) {
      setError('Sélectionnez une boisson.')
      return
    }
    setMovementStep(1)
  }

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled">
      <View style={styles.intro}>
        <Text style={styles.eyebrow}>ESPACE MARIÉS</Text>
        <Text style={styles.title}>Invités & boissons</Text>
        <Text style={styles.body}>
          Envoyez les invitations par e-mail immédiatement ou programmez-les. Gérez aussi les tables et les stocks disponibles.
        </Text>
      </View>

      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      {notice ? (
        <View style={styles.noticeCard}>
          <Text style={styles.noticeText}>{notice}</Text>
        </View>
      ) : null}

      <View style={styles.overviewRow}>
        <View style={styles.overviewCard}>
          <Text style={styles.overviewValue}>{guests.length}</Text>
          <Text style={styles.overviewLabel}>Invités</Text>
        </View>
        <View style={styles.overviewCard}>
          <Text style={styles.overviewValue}>{beverages.length}</Text>
          <Text style={styles.overviewLabel}>Boissons</Text>
        </View>
        <View style={styles.overviewCard}>
          <Text style={styles.overviewValue}>{guests.filter((guest) => guest.invitation_email_status === 'sent').length}</Text>
          <Text style={styles.overviewLabel}>Envoyées</Text>
        </View>
      </View>

      <View style={styles.tabSwitch}>
        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: activeTab === 'guests' }}
          onPress={() => setActiveTab('guests')}
          style={[styles.tabButton, activeTab === 'guests' && styles.tabButtonActive]}
        >
          <Text style={[styles.tabButtonText, activeTab === 'guests' && styles.tabButtonTextActive]}>Invités</Text>
        </Pressable>
        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: activeTab === 'beverages' }}
          onPress={() => setActiveTab('beverages')}
          style={[styles.tabButton, activeTab === 'beverages' && styles.tabButtonActive]}
        >
          <Text style={[styles.tabButtonText, activeTab === 'beverages' && styles.tabButtonTextActive]}>Boissons</Text>
        </Pressable>
      </View>

      {activeTab === 'guests' ? (
      <View style={styles.card}>
        <View style={styles.wizardHeading}>
          <View>
            <Text style={styles.cardTitle}>{editingGuestId ? 'Reprogrammer l’invitation' : 'Inviter des proches'}</Text>
            <Text style={styles.small}>{editingGuestId ? 'Modifiez le destinataire et les détails de l’envoi.' : `${recipients.length} destinataire(s) dans cet envoi`}</Text>
          </View>
          {!editingGuestId ? <Text style={styles.batchBadge}>Jusqu’à 100</Text> : null}
        </View>
        <StepIndicator
          currentStep={invitationStep}
          labels={['Invités', 'Envoi', 'Message']}
        />

        {invitationStep === 0 ? (
          <>
            {recipients.map((recipient, index) => (
              <View key={recipient.key} style={styles.recipientCard}>
                <View style={styles.recipientHeading}>
                  <Text style={styles.label}>Invité {index + 1}</Text>
                  {!editingGuestId && recipients.length > 1 ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Retirer l’invité ${index + 1}`}
                      onPress={() => setRecipients((current) => current.filter((item) => item.key !== recipient.key))}
                    >
                      <Text style={styles.removeRecipientText}>Retirer</Text>
                    </Pressable>
                  ) : null}
                </View>
                <TextInput
                  editable={!editingGuestId}
                  onChangeText={(value) => updateRecipient(recipient.key, 'fullName', value)}
                  placeholder="Nom complet"
                  placeholderTextColor={colors.outline}
                  style={styles.input}
                  value={recipient.fullName}
                />
                <TextInput
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="email-address"
                  onChangeText={(value) => updateRecipient(recipient.key, 'email', value)}
                  placeholder="Adresse e-mail"
                  placeholderTextColor={colors.outline}
                  style={styles.input}
                  value={recipient.email}
                />
                {!editingGuestId ? (
                  <View style={styles.recipientTableRow}>
                    <TextInput
                      keyboardType="number-pad"
                      onChangeText={(value) => updateRecipient(recipient.key, 'tableNumber', value)}
                      placeholder="N° table"
                      placeholderTextColor={colors.outline}
                      style={[styles.input, styles.tableNumberInput]}
                      value={recipient.tableNumber}
                    />
                    <TextInput
                      onChangeText={(value) => updateRecipient(recipient.key, 'tableName', value)}
                      placeholder="Nom de table (facultatif)"
                      placeholderTextColor={colors.outline}
                      style={[styles.input, styles.tableNameInput]}
                      value={recipient.tableName}
                    />
                  </View>
                ) : null}
              </View>
            ))}
            {!editingGuestId ? (
              <Pressable
                accessibilityRole="button"
                disabled={recipients.length >= 100}
                onPress={() => setRecipients((current) => [...current, createRecipientDraft()])}
                style={[styles.addRecipientButton, recipients.length >= 100 && styles.disabled]}
              >
                <Text style={styles.addRecipientText}>+ Ajouter un destinataire</Text>
              </Pressable>
            ) : null}
          </>
        ) : null}

        {invitationStep === 1 ? (
          <>
            <Text style={styles.label}>Quand envoyer les invitations ?</Text>
            <View style={styles.sendModeRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: sendImmediately }}
                onPress={() => setSendImmediately(true)}
                style={[styles.sendMode, sendImmediately && styles.sendModeActive]}
              >
                <Text style={[styles.sendModeText, sendImmediately && styles.sendModeTextActive]}>Dès maintenant</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: !sendImmediately }}
                onPress={() => setSendImmediately(false)}
                style={[styles.sendMode, !sendImmediately && styles.sendModeActive]}
              >
                <Text style={[styles.sendModeText, !sendImmediately && styles.sendModeTextActive]}>Programmer</Text>
              </Pressable>
            </View>
            {!sendImmediately ? (
              <View style={styles.scheduleCard}>
                <Text style={styles.label}>Date et heure communes à toute la liste</Text>
                <DatePickerField
                  minimumDate={formatDateInput(new Date())}
                  onChange={setSendDate}
                  value={sendDate}
                />
                <TimePickerField onChange={setSendTime} value={sendTime} />
                <Text style={styles.small}>Les e-mails seront mis en file d’attente pour cette date et heure locales.</Text>
              </View>
            ) : (
              <Text style={styles.small}>Les e-mails seront mis en file d’envoi dès validation et traités en arrière-plan.</Text>
            )}
          </>
        ) : null}

        {invitationStep === 2 ? (
          <>
            <View style={styles.reviewCard}>
              <Text style={styles.label}>Récapitulatif · {recipients.length} destinataire(s)</Text>
              {recipients.slice(0, 4).map((recipient) => (
                <Text key={recipient.key} style={styles.small}>{recipient.fullName} · {recipient.email}</Text>
              ))}
              {recipients.length > 4 ? <Text style={styles.small}>et {recipients.length - 4} autre(s)…</Text> : null}
              <Text style={styles.small}>
                {sendImmediately ? 'Envoi dès maintenant' : `Envoi prévu le ${sendDate} à ${sendTime}`}
              </Text>
            </View>
            <Text style={styles.label}>Sujet du courriel</Text>
            <TextInput
              onChangeText={setEmailSubject}
              placeholder="Votre invitation au mariage de {{mariage}}"
              placeholderTextColor={colors.outline}
              style={styles.input}
              value={emailSubject}
            />
            <Text style={styles.label}>Message personnalisé</Text>
            <TextInput
              multiline
              onChangeText={setEmailMessage}
              placeholder="Bonjour {{nom}}… Code : {{code}}"
              placeholderTextColor={colors.outline}
              style={styles.messageInput}
              textAlignVertical="top"
              value={emailMessage}
            />
            <Text style={styles.small}>
              Variables disponibles : {'{{nom}}'}, {'{{mariage}}'}, {'{{email}}'}, {'{{code}}'}.
              Le code unique doit rester dans le message.
            </Text>
          </>
        ) : null}

        <View style={styles.wizardActions}>
          {invitationStep > 0 ? (
            <Pressable
              accessibilityRole="button"
              disabled={saving}
              onPress={() => setInvitationStep((step) => Math.max(0, step - 1))}
              style={styles.secondaryButton}
            >
              <Text style={styles.secondaryButtonText}>Retour</Text>
            </Pressable>
          ) : null}
          {invitationStep < 2 ? (
            <ActionButton label="Continuer" onPress={nextInvitationStep} disabled={saving} />
          ) : (
            <ActionButton
              label={saving ? 'Envoi en cours…' : sendImmediately ? `Envoyer à ${recipients.length} personne(s)` : 'Programmer les invitations'}
              onPress={() => void createInvitation()}
              disabled={saving}
            />
          )}
        </View>
        {editingGuestId ? (
          <Pressable accessibilityRole="button" disabled={saving} onPress={cancelEdit} style={styles.cancelButton}>
            <Text style={styles.cancelText}>Annuler</Text>
          </Pressable>
        ) : null}
      </View>
      ) : null}

      {activeTab === 'beverages' ? (
      <>
      <View style={styles.sectionHeader}>
        <View>
          <Text style={styles.sectionTitle}>Stocks de boissons</Text>
          <Text style={styles.small}>Les quantités réservées ne peuvent pas dépasser le stock.</Text>
        </View>
      </View>
      <View style={styles.card}>
        {loading ? (
          <ActivityIndicator color={colors.primary} />
        ) : beverages.length ? (
          beverages.map((beverage) => (
            <View key={beverage.id} style={styles.stockRow}>
              <View style={styles.stockInfo}>
                <Text style={styles.cardTitle}>{beverage.name}</Text>
                <Text style={styles.small}>
                  Réservé : {beverage.reservedQuantity} · Disponible : {beverage.availableQuantity}
                </Text>
              </View>
              <TextInput
                accessibilityLabel={`Stock ${beverage.name}`}
                keyboardType="number-pad"
                onChangeText={(value) => {
                  dirtyStockIds.current.add(beverage.id)
                  setStockDrafts((drafts) => ({ ...drafts, [beverage.id]: value }))
                }}
                style={styles.stockInput}
                value={stockDrafts[beverage.id] ?? ''}
              />
              <Pressable
                accessibilityRole="button"
                disabled={saving}
                onPress={() => saveStock(beverage)}
                style={styles.saveStock}
              >
                <Text style={styles.saveStockText}>OK</Text>
              </Pressable>
            </View>
          ))
        ) : (
          <Text style={styles.small}>Aucune boisson configurée.</Text>
        )}
        <View style={styles.beverageWizard}>
          <Text style={styles.cardTitle}>Ajouter une boisson</Text>
          <StepIndicator currentStep={newBeverageStep} labels={['Boisson', 'Stock']} />
          {newBeverageStep === 0 ? (
            <TextInput
              onChangeText={setNewBeverage}
              placeholder="Nom de la boisson"
              placeholderTextColor={colors.outline}
              style={styles.input}
              value={newBeverage}
            />
          ) : (
            <>
              <Text style={styles.small}>{newBeverage.trim()}</Text>
              <Text style={styles.label}>Quantité initiale en stock</Text>
              <TextInput
                keyboardType="number-pad"
                onChangeText={setNewBeverageStock}
                placeholder="0"
                placeholderTextColor={colors.outline}
                style={styles.input}
                value={newBeverageStock}
              />
            </>
          )}
          <View style={styles.wizardActions}>
            {newBeverageStep > 0 ? (
              <Pressable accessibilityRole="button" disabled={saving} onPress={() => setNewBeverageStep(0)} style={styles.secondaryButton}>
                <Text style={styles.secondaryButtonText}>Retour</Text>
              </Pressable>
            ) : null}
            {newBeverageStep === 0 ? (
              <ActionButton label="Continuer" onPress={continueBeverageSetup} disabled={saving} />
            ) : (
              <ActionButton
                label={saving ? 'Enregistrement…' : 'Créer la boisson'}
                onPress={() => void addBeverage()}
                disabled={saving}
              />
            )}
          </View>
          {newBeverageStep === 1 ? (
            <Pressable accessibilityRole="button" disabled={saving} onPress={() => {
              setNewBeverage('')
              setNewBeverageStock('')
              setNewBeverageStep(0)
            }} style={styles.cancelButton}>
              <Text style={styles.cancelText}>Annuler</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Entrée, sortie ou ajustement</Text>
        <StepIndicator currentStep={movementStep} labels={['Mouvement', 'Quantité']} />
        {movementStep === 0 ? (
          <>
            <View style={styles.sendModeRow}>
              {(['entry', 'exit', 'adjustment'] as const).map((type) => (
                <Pressable
                  key={type}
                  accessibilityRole="button"
                  onPress={() => setMovementType(type)}
                  style={[styles.sendMode, movementType === type && styles.sendModeActive]}
                >
                  <Text style={[styles.sendModeText, movementType === type && styles.sendModeTextActive]}>
                    {type === 'entry' ? 'Entrée' : type === 'exit' ? 'Sortie' : 'Ajuster'}
                  </Text>
                </Pressable>
              ))}
            </View>
            <Text style={styles.label}>Choisir une boisson</Text>
            <View style={styles.sendModeRow}>
              {beverages.map((beverage) => (
                <Pressable
                  key={beverage.id}
                  accessibilityRole="button"
                  onPress={() => setMovementOptionId(beverage.id)}
                  style={[styles.sendMode, movementOptionId === beverage.id && styles.sendModeActive]}
                >
                  <Text style={[styles.sendModeText, movementOptionId === beverage.id && styles.sendModeTextActive]}>
                    {beverage.name}
                  </Text>
                </Pressable>
              ))}
            </View>
          </>
        ) : (
          <>
            <Text style={styles.small}>
              {beverages.find((beverage) => beverage.id === movementOptionId)?.name} · {movementType === 'entry' ? 'Entrée' : movementType === 'exit' ? 'Sortie' : 'Ajustement'}
            </Text>
            <TextInput
              keyboardType="number-pad"
              onChangeText={setMovementQuantity}
              placeholder={movementType === 'adjustment' ? 'Nouveau stock total' : 'Quantité'}
              style={styles.input}
              value={movementQuantity}
            />
            <TextInput
              onChangeText={setMovementNote}
              placeholder="Note (achat, service, casse, livraison…)"
              style={styles.input}
              value={movementNote}
            />
          </>
        )}
        <View style={styles.wizardActions}>
          {movementStep > 0 ? (
            <Pressable accessibilityRole="button" disabled={saving} onPress={() => setMovementStep(0)} style={styles.secondaryButton}>
              <Text style={styles.secondaryButtonText}>Retour</Text>
            </Pressable>
          ) : null}
          {movementStep === 0 ? (
            <ActionButton label="Continuer" onPress={continueMovementSetup} disabled={saving || beverages.length === 0} />
          ) : (
            <ActionButton
              label={saving ? 'Enregistrement…' : 'Confirmer le mouvement'}
              onPress={() => void recordStockMovement()}
              disabled={saving}
            />
          )}
        </View>
        {movementStep > 0 ? (
          <Pressable accessibilityRole="button" disabled={saving} onPress={() => {
            setMovementStep(0)
            setMovementQuantity('')
            setMovementNote('')
          }} style={styles.cancelButton}>
            <Text style={styles.cancelText}>Annuler</Text>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Historique des mouvements</Text>
        {movements.length ? movements.slice(0, 20).map((movement) => (
          <View key={movement.id} style={styles.movementRow}>
            <View style={styles.movementIcon}>
              <Text style={styles.movementIconText}>
                {movement.movementType === 'entry' ? '+' : movement.movementType === 'exit' ? '−' : '='}
              </Text>
            </View>
            <View style={styles.stockInfo}>
              <Text style={styles.cardTitle}>{movement.beverageName || 'Boisson'}</Text>
              <Text style={styles.small}>
                {movement.movementType === 'entry' ? 'Entrée' : movement.movementType === 'exit' ? 'Sortie' : 'Ajustement'} · {movement.quantity}
                {movement.note ? ` · ${movement.note}` : ''}
              </Text>
              <Text style={styles.small}>{new Date(movement.createdAt).toLocaleString(getRuntimeLocale())}</Text>
            </View>
          </View>
        )) : <Text style={styles.small}>Aucun mouvement enregistré.</Text>}
      </View>

      </>
      ) : null}

      {activeTab === 'guests' ? (
      <>
      <View style={styles.sectionHeader}>
        <View>
          <Text style={styles.sectionTitle}>Liste des invités</Text>
          <Text style={styles.small}>{guests.length} invitation(s)</Text>
        </View>
      </View>
      <View style={styles.card}>
        {loading ? (
          <ActivityIndicator color={colors.primary} />
        ) : guests.length ? (
          guests.map((guest) => (
            <View key={guest.id} style={styles.guestRow}>
              {editingProfileId === guest.id ? (
                <View style={styles.profileEditor}>
                  <Text style={styles.label}>Nom complet</Text>
                  <TextInput value={profileFullName} onChangeText={setProfileFullName} style={styles.input} />
                  <Text style={styles.label}>Adresse e-mail</Text>
                  <TextInput
                    autoCapitalize="none"
                    keyboardType="email-address"
                    value={profileEmail}
                    onChangeText={setProfileEmail}
                    style={styles.input}
                  />
                  <Text style={styles.label}>Numéro de table</Text>
                  <TextInput
                    keyboardType="number-pad"
                    value={profileTableNumber}
                    onChangeText={setProfileTableNumber}
                    style={styles.input}
                  />
                  <Text style={styles.label}>Nom de la table</Text>
                  <TextInput
                    value={profileTableName}
                    onChangeText={setProfileTableName}
                    style={styles.input}
                  />
                  <View style={styles.profileActions}>
                    <Pressable accessibilityRole="button" disabled={saving} onPress={() => setEditingProfileId('')} style={styles.cancelProfileButton}>
                      <Text style={styles.cancelProfileText}>Annuler</Text>
                    </Pressable>
                    <Pressable accessibilityRole="button" disabled={saving} onPress={() => void saveGuestProfile(guest.id)} style={styles.saveProfileButton}>
                      <Text style={styles.saveProfileText}>Enregistrer</Text>
                    </Pressable>
                  </View>
                </View>
              ) : (
                <>
                  <View style={styles.avatar}>
                    <Text style={styles.avatarText}>
                      {guest.full_name.split(' ').slice(0, 2).map((part) => part[0]).join('')}
                    </Text>
                  </View>
                  <View style={styles.stockInfo}>
                    <Text style={styles.cardTitle}>{guest.full_name}</Text>
                    <Text style={styles.small}>
                      {guest.table_number ? `Table ${guest.table_number} · ` : ''}
                      {guest.attending === null ? 'En attente' : guest.attending ? 'Présence confirmée' : 'Absent'}
                    </Text>
                    <Text style={styles.small}>{guest.email || 'E-mail manquant'}</Text>
                    <Text style={styles.small}>
                      {invitationStatus(guest.invitation_email_status)}
                      {guest.invitation_email_scheduled_at
                        ? ` · ${new Date(guest.invitation_email_scheduled_at).toLocaleString(getRuntimeLocale())}`
                        : ''}
                      {guest.invitation_email_error_code
                        ? ` · ${guest.invitation_email_error_code}`
                        : ''}
                    </Text>
                  </View>
                  <View style={styles.guestControlColumn}>
                    <View style={styles.invitationToggleRow}>
                      <Text style={styles.toggleLabel}>{guest.invitation_active ? 'Invitation active' : 'Invitation désactivée'}</Text>
                      <Pressable
                        accessibilityRole="switch"
                        accessibilityState={{ checked: guest.invitation_active }}
                        accessibilityLabel={`Activer ou désactiver l’invitation de ${guest.full_name}`}
                        disabled={saving}
                        onPress={() => void toggleGuestInvitation(guest)}
                        style={[styles.toggleTrack, guest.invitation_active && styles.toggleTrackActive]}
                      >
                        <View style={[styles.toggleKnob, guest.invitation_active && styles.toggleKnobActive]} />
                      </Pressable>
                    </View>
                    {guest.attending !== null ? (
                      <View style={styles.preferenceCard}>
                        <Text style={styles.preferenceTitle}>
                          {guest.attending ? 'Réponse confirmée — présence acceptée' : 'Réponse confirmée — absence'}
                        </Text>
                        {guest.attending ? (
                          <>
                            <Text style={styles.small}>
                              Repas : {guest.meal_choice === 'beef' ? 'Bœuf' : guest.meal_choice === 'fish' ? 'Poisson' : 'Végétarien'}
                              {guest.brunch_attending ? ' · Brunch accepté' : ' · Sans brunch'}
                            </Text>
                            {guest.dietary_notes ? (
                              <Text style={styles.small}>Nourriture / allergies : {guest.dietary_notes}</Text>
                            ) : null}
                            {guest.song_request ? (
                              <Text style={styles.small}>Chanson demandée : {guest.song_request}</Text>
                            ) : null}
                          </>
                        ) : guest.rsvp_decline_reason ? (
                          <Text style={styles.small}>Motif du refus : {guest.rsvp_decline_reason}</Text>
                        ) : null}
                        {!guest.attending && guest.rsvp_decision_deadline_at ? (
                          <Text style={styles.small}>
                            Modification du refus jusqu’au {new Date(guest.rsvp_decision_deadline_at).toLocaleString(getRuntimeLocale())}
                          </Text>
                        ) : null}
                        {guest.rsvp_updated_at ? (
                          <Text style={styles.small}>
                            Mise à jour : {new Date(guest.rsvp_updated_at).toLocaleString(getRuntimeLocale())}
                          </Text>
                        ) : null}
                        <View style={styles.preferenceActions}>
                          <Pressable
                            accessibilityRole="button"
                            disabled={saving}
                            onPress={() => void confirmGuestPreferences(guest, !Boolean(guest.rsvp_confirmed_at))}
                            style={[styles.confirmPreferenceButton, guest.rsvp_confirmed_at ? styles.confirmPreferenceButtonDone : null]}
                          >
                            <Text style={styles.confirmPreferenceText}>
                              {guest.rsvp_confirmed_at ? 'Préférences maintenues ✓' : 'Maintenir cette demande'}
                            </Text>
                          </Pressable>
                        </View>
                      </View>
                    ) : null}
                    <View style={styles.guestActionRow}>
                      <Pressable
                        accessibilityRole="button"
                        disabled={saving || guest.invitation_email_status === 'sending'}
                        onPress={() => editGuestInvitation(guest)}
                        style={[styles.inviteAgainButton, (saving || guest.invitation_email_status === 'sending') && styles.disabled]}
                      >
                        <Text style={styles.inviteAgainText}>
                          {guest.invitation_email_status === 'not_scheduled'
                            ? 'Programmer'
                            : guest.invitation_email_status === 'sending'
                              ? 'Envoi…'
                              : 'Reprogrammer'}
                        </Text>
                      </Pressable>
                      <Pressable accessibilityRole="button" disabled={saving} onPress={() => beginProfileEdit(guest)} style={styles.editGuestButton}>
                        <Text style={styles.editGuestText}>Modifier</Text>
                      </Pressable>
                      <Pressable accessibilityRole="button" disabled={saving} onPress={() => deleteGuest(guest)} style={styles.deleteGuestButton}>
                        <Text style={styles.deleteGuestText}>Supprimer</Text>
                      </Pressable>
                    </View>
                  </View>
                </>
              )}
            </View>
          ))
        ) : (
          <Text style={styles.small}>Aucun invité pour le moment.</Text>
        )}
      </View>
      <Pressable accessibilityRole="button" onPress={() => void load()} style={styles.refreshButton}>
        <Text style={styles.refreshText}>Actualiser les données</Text>
      </Pressable>
      </>
      ) : null}
    </ScrollView>
  )
}

function ActionButton({
  label,
  onPress,
  disabled,
}: {
  label: string;
  onPress: () => void;
  disabled: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={[styles.primaryButton, disabled && styles.disabled]}
    >
      <Text style={styles.primaryButtonText}>{label}</Text>
    </Pressable>
  )
}

function StepIndicator({ currentStep, labels }: { currentStep: number; labels: string[] }) {
  return (
    <View style={styles.stepIndicator}>
      {labels.map((label, index) => {
        const complete = index < currentStep
        const active = index === currentStep
        return (
          <View key={label} style={styles.stepItem}>
            <View style={[styles.stepNumber, (active || complete) && styles.stepNumberActive]}>
              <Text style={[styles.stepNumberText, (active || complete) && styles.stepNumberTextActive]}>
                {complete ? '✓' : index + 1}
              </Text>
            </View>
            <Text style={[styles.stepLabel, active && styles.stepLabelActive]}>{label}</Text>
          </View>
        )
      })}
    </View>
  )
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Une erreur inattendue est survenue.'
}

function getDefaultSchedule(): { date: string; time: string } {
  const date = new Date()
  date.setDate(date.getDate() + 1)
  date.setHours(9, 0, 0, 0)
  return { date: formatDateInput(date), time: formatTimeInput(date) }
}

function formatDateInput(date: Date): string {
  const year = String(date.getFullYear()).padStart(4, '0')
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function formatTimeInput(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

function toIsoSchedule(date: string, time: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(time)) {
    throw new Error('Saisissez la date au format AAAA-MM-JJ et l’heure au format HH:MM.')
  }
  const scheduledAt = new Date(`${date}T${time}:00`)
  if (!Number.isFinite(scheduledAt.getTime()) || formatDateInput(scheduledAt) !== date || formatTimeInput(scheduledAt) !== time) {
    throw new Error('La date et l’heure d’envoi ne sont pas valides.')
  }
  if (scheduledAt.getTime() < Date.now() + 60_000) {
    throw new Error('Programmez l’envoi au moins une minute à l’avance.')
  }
  return scheduledAt.toISOString()
}

function invitationStatus(status: GuestListEntry['invitation_email_status']): string {
  if (status === 'not_scheduled') return 'E-mail à programmer'
  if (status === 'scheduled') return 'E-mail programmé'
  if (status === 'sending') return 'Envoi en cours'
  if (status === 'sent') return 'E-mail envoyé'
  return 'Échec — reprogrammez l’invitation'
}

const styles = createThemedStyles(() => StyleSheet.create({
  content: { width: '100%', maxWidth: 900, alignSelf: 'center', padding: 16, paddingBottom: 40, gap: 16 },
  intro: { gap: 6 },
  eyebrow: { color: colors.primary, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 10, letterSpacing: 1.4 },
  title: { color: colors.ink, fontFamily: 'PlayfairDisplay_600SemiBold', fontSize: 27 },
  body: { color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 12, lineHeight: 19 },
  overviewRow: { flexDirection: 'row', gap: 9 },
  overviewCard: { flex: 1, minHeight: 78, borderRadius: 18, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.outlineSoft, padding: 12, justifyContent: 'center', gap: 2 },
  overviewValue: { color: colors.primary, fontFamily: 'PlayfairDisplay_600SemiBold', fontSize: 22 },
  overviewLabel: { color: colors.muted, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 10 },
  tabSwitch: { flexDirection: 'row', padding: 4, borderRadius: 22, backgroundColor: colors.surfaceHigh, gap: 4 },
  tabButton: { flex: 1, minHeight: 44, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  tabButtonActive: { backgroundColor: colors.white, shadowColor: colors.ink, shadowOpacity: 0.08, shadowRadius: 6, elevation: 2 },
  tabButtonText: { color: colors.muted, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 12 },
  tabButtonTextActive: { color: colors.primary },
  card: { backgroundColor: colors.white, borderRadius: 22, borderWidth: 1, borderColor: colors.outlineSoft, padding: 16, gap: 12 },
  wizardHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  batchBadge: { overflow: 'hidden', borderRadius: 14, backgroundColor: colors.sageLight, color: colors.sage, paddingHorizontal: 10, paddingVertical: 7, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 10 },
  stepIndicator: { flexDirection: 'row', justifyContent: 'space-between', gap: 8, paddingVertical: 6 },
  stepItem: { flex: 1, alignItems: 'center', gap: 5 },
  stepNumber: { width: 28, height: 28, borderRadius: 14, borderWidth: 1, borderColor: colors.outlineSoft, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  stepNumberActive: { borderColor: colors.primary, backgroundColor: colors.primary },
  stepNumberText: { color: colors.muted, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 10 },
  stepNumberTextActive: { color: colors.white },
  stepLabel: { color: colors.muted, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 10 },
  stepLabelActive: { color: colors.primary, fontFamily: 'PlusJakartaSans_600SemiBold' },
  recipientCard: { borderRadius: 17, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.outlineSoft, padding: 12, gap: 9 },
  recipientHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  removeRecipientText: { color: '#A22F22', fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 11 },
  recipientTableRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tableNumberInput: { flex: 0.7, minWidth: 85 },
  tableNameInput: { flex: 1.3, minWidth: 150 },
  addRecipientButton: { minHeight: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 15, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.primary },
  addRecipientText: { color: colors.primary, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 12 },
  scheduleCard: { backgroundColor: colors.surface, borderRadius: 16, padding: 12, gap: 10 },
  reviewCard: { backgroundColor: colors.sageLight, borderRadius: 16, padding: 14, gap: 5 },
  wizardActions: { gap: 8, alignItems: 'stretch' },
  secondaryButton: { minHeight: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 23, backgroundColor: colors.surfaceHigh, paddingHorizontal: 16 },
  secondaryButtonText: { color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 12 },
  beverageWizard: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.outlineSoft, paddingTop: 12, gap: 10 },
  noticeCard: { backgroundColor: colors.sageLight, borderRadius: 16, padding: 14 },
  noticeText: { color: colors.sage, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 12, lineHeight: 18 },
  cardTitle: { color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 14 },
  small: { color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 11, lineHeight: 16 },
  label: { color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 12 },
  input: { minHeight: 50, borderRadius: 15, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.outlineSoft, paddingHorizontal: 13, paddingVertical: 10, color: colors.ink, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 14 },
  messageInput: { minHeight: 150, borderRadius: 16, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.outlineSoft, padding: 14, color: colors.ink, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 14, lineHeight: 20 },
  primaryButton: { minHeight: 50, borderRadius: 25, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  primaryButtonText: { color: colors.white, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 12, textAlign: 'center' },
  sendModeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sendMode: { flex: 1, minWidth: 125, minHeight: 46, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10, borderRadius: 23, borderWidth: 1, borderColor: colors.outlineSoft, backgroundColor: colors.white },
  sendModeActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  sendModeText: { color: colors.muted, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 11, textAlign: 'center' },
  sendModeTextActive: { color: colors.white },
  error: { color: '#A22F22', backgroundColor: '#FCE8E5', borderRadius: 14, padding: 12, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 12 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  sectionTitle: { color: colors.ink, fontFamily: 'PlayfairDisplay_500Medium', fontSize: 21 },
  stockRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 9, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.outlineSoft },
  stockInfo: { flex: 1, minWidth: 130, gap: 4 },
  stockInput: { width: 62, height: 44, borderRadius: 14, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.outlineSoft, color: colors.ink, textAlign: 'center', fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 13 },
  saveStock: { minWidth: 44, height: 44, borderRadius: 22, backgroundColor: colors.sage, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  saveStockText: { color: colors.white, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 11 },
  disabled: { opacity: 0.45 },
  guestRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, paddingVertical: 9, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.outlineSoft },
  profileEditor: { width: '100%', gap: 9, backgroundColor: colors.surface, borderRadius: 16, padding: 12 },
  profileActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 2 },
  cancelProfileButton: { minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22, backgroundColor: colors.surfaceHigh, paddingHorizontal: 14 },
  cancelProfileText: { color: colors.muted, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 11 },
  saveProfileButton: { minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22, backgroundColor: colors.primary, paddingHorizontal: 14 },
  saveProfileText: { color: colors.white, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 11 },
  guestControlColumn: { width: '100%', gap: 8 },
  invitationToggleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: 14, backgroundColor: colors.surface, paddingHorizontal: 12, paddingVertical: 9 },
  toggleLabel: { color: colors.ink, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 11 },
  toggleTrack: { width: 48, height: 28, borderRadius: 14, backgroundColor: colors.surfaceHighest, padding: 3, justifyContent: 'center' },
  toggleTrackActive: { backgroundColor: colors.sage },
  toggleKnob: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.white },
  toggleKnobActive: { alignSelf: 'flex-end' },
  guestActionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  movementRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.outlineSoft, paddingVertical: 8 },
  movementIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.roseLight },
  movementIconText: { color: colors.primary, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 16 },
  preferenceCard: { borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.outlineSoft, padding: 12, gap: 5 },
  preferenceTitle: { color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 11 },
  preferenceActions: { marginTop: 4 },
  confirmPreferenceButton: { minHeight: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 21, backgroundColor: colors.primary, paddingHorizontal: 12 },
  confirmPreferenceButtonDone: { backgroundColor: colors.sage },
  confirmPreferenceText: { color: colors.white, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 10, textAlign: 'center' },
  editGuestButton: { minHeight: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 21, backgroundColor: colors.surfaceHigh, paddingHorizontal: 12 },
  editGuestText: { color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 10 },
  deleteGuestButton: { minHeight: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 21, backgroundColor: '#FCE8E5', paddingHorizontal: 12 },
  deleteGuestText: { color: '#A22F22', fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 10 },
  avatar: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.sageLight, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: colors.sage, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 11 },
  cancelButton: { alignItems: 'center', padding: 8 },
  cancelText: { color: colors.muted, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 10 },
  inviteAgainButton: { minHeight: 42, justifyContent: 'center', borderRadius: 21, backgroundColor: colors.primary, paddingHorizontal: 13, paddingVertical: 9 },
  inviteAgainText: { color: colors.white, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 10 },
  refreshButton: { alignItems: 'center', padding: 12 },
  refreshText: { color: colors.primary, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 12 },
}));
