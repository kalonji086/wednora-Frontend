import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Alert,
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native'
import { LocalizedText as Text, LocalizedTextInput as TextInput } from '../components/LocalizedText'
import AdminAnnouncements from '../components/AdminAnnouncements'
import NotificationBell from '../components/NotificationBell'
import type { ScrollViewInstance } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { DatePickerField } from '../components/DateTimeFields'
import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio'
import { apiRequest, apiUpload } from '../lib/api'
import { getRuntimeLocale } from '../i18n'
import type {
  DelegatedModule,
  InvitationPortal,
  WeddingChatMessage,
  WeddingCollaborationSummary,
  WeddingTask,
} from '../lib/types'
import { adminColors as colors, createThemedStyles } from '../theme'

const moduleLabels: Record<DelegatedModule, string> = {
  tasks: 'Tâches',
  guest_rsvp: 'Invités, RSVP et boissons',
  budget_suppliers: 'Budget et prestataires',
  invitations_studio: 'Faire-part et Studio',
  guest_checkin: 'Accueil & placement',
}

export function CoupleCollaborationScreen({
  weddingId,
  accessToken,
}: {
  weddingId: string
  accessToken: string
}) {
  const [data, setData] = useState<WeddingCollaborationSummary | null>(null)
  const [moduleDrafts, setModuleDrafts] = useState<Record<string, DelegatedModule[]>>({})
  const dirtyDelegations = useRef(new Set<string>())
  const clearedDelegations = useRef(new Set<string>())
  const [inviteFullName, setInviteFullName] = useState('')
  const [inviteEmail, setInviteEmail] = useState('')
  const [taskTitle, setTaskTitle] = useState('')
  const [taskDescription, setTaskDescription] = useState('')
  const [taskDueDate, setTaskDueDate] = useState('')
  const [assignedGuestId, setAssignedGuestId] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [wizardStep, setWizardStep] = useState<0 | 1 | 2 | 3>(0)
  const [includeFirstTask, setIncludeFirstTask] = useState(true)
  const [wizardModules, setWizardModules] = useState<DelegatedModule[]>(['tasks'])

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true)
    try {
      const result = await apiRequest<WeddingCollaborationSummary>(
        `/api/weddings/${weddingId}/collaboration`,
        { token: accessToken },
      )
      for (const guest of result.guests) {
        if (guest.delegatedModules.length > 0) clearedDelegations.current.delete(guest.id)
      }
      setData(result)
      setModuleDrafts((drafts) => Object.fromEntries(
        result.guests.map((guest) => {
          const defaultModules: DelegatedModule[] = guest.invitationActive && guest.email
            ? ['tasks']
            : []
          return [
            guest.id,
            dirtyDelegations.current.has(guest.id)
              ? drafts[guest.id] ?? guest.delegatedModules
              : guest.delegatedModules.length > 0
                ? guest.delegatedModules
                : clearedDelegations.current.has(guest.id)
                  ? []
                  : defaultModules,
          ]
        }),
      ))
      const taskGuests = result.guests.filter(
        (guest) => guest.invitationActive && guest.delegatedModules.includes('tasks'),
      )
      setAssignedGuestId((current) => taskGuests.some((guest) => guest.id === current)
        ? current
        : taskGuests[0]?.id ?? '')
      setError('')
      return result
    } catch (requestError) {
      setError(errorMessage(requestError))
      return null
    } finally {
      if (!silent) setLoading(false)
    }
  }, [accessToken, weddingId])

  useEffect(() => {
    void load()
    const interval = setInterval(() => void load(true), 6_000)
    return () => clearInterval(interval)
  }, [load])

  const inviteSpouse = async () => {
    const fullName = inviteFullName.trim()
    const email = inviteEmail.trim().toLowerCase()
    if (!fullName) {
      setError('Saisissez le nom de la personne à inviter.')
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError('Saisissez une adresse e-mail valide pour la personne à inviter.')
      return
    }
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const result = await apiRequest<{ message: string }>(
        `/api/weddings/${weddingId}/member-invitations`,
        { method: 'POST', token: accessToken, body: { email, fullName } },
      )
      setInviteFullName('')
      setInviteEmail('')
      setNotice(result.message)
      await load(true)
    } catch (requestError) {
      setError(errorMessage(requestError))
    } finally {
      setSaving(false)
    }
  }

  const toggleModule = (guestId: string, module: DelegatedModule) => {
    dirtyDelegations.current.add(guestId)
    setModuleDrafts((current) => {
      const modules = current[guestId] ?? []
      return {
        ...current,
        [guestId]: modules.includes(module)
          ? modules.filter((value) => value !== module)
          : [...modules, module],
      }
    })
  }

  const saveDelegation = async (guestId: string) => {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const modules = moduleDrafts[guestId] ?? []
      await apiRequest(
        `/api/weddings/${weddingId}/guests/${guestId}/delegation`,
        {
          method: 'PUT',
          token: accessToken,
          body: { modules, canEditSelectedModules: true },
        },
      )
      dirtyDelegations.current.delete(guestId)
      if (modules.length > 0) clearedDelegations.current.delete(guestId)
      else clearedDelegations.current.add(guestId)
      setNotice(modules.length
        ? 'Les accès délégués ont été enregistrés.'
        : 'Les accès délégués de cet invité ont été retirés.')
      await load(true)
    } catch (requestError) {
      setError(errorMessage(requestError))
    } finally {
      setSaving(false)
    }
  }

  const validateWizardStep = () => {
      setError('')
      if (wizardStep === 0) {
        if (!inviteFullName.trim()) {
          setError('Saisissez le nom du co-organisateur.')
          return false
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(inviteEmail.trim())) {
          setError('Saisissez une adresse e-mail valide.')
          return false
        }
      }
      if (wizardStep === 2 && includeFirstTask && !taskTitle.trim()) {
        setError('Ajoutez un titre à la première tâche ou désactivez cette option.')
        return false
      }
      return true
  }

  const submitCoOrganizerWizard = async () => {
      if (!validateWizardStep()) return
      setSaving(true)
      setError('')
      setNotice('')
      try {
        const invitation = await apiRequest<{ message: string }>(
          `/api/weddings/${weddingId}/member-invitations`,
          { method: 'POST', token: accessToken, body: { email: inviteEmail.trim().toLowerCase(), fullName: inviteFullName.trim() } },
        )
        const refreshed = await load(true)
        const invitedGuest = refreshed?.guests.find(
          (guest) => guest.email?.trim().toLowerCase() === inviteEmail.trim().toLowerCase(),
        )
        if (invitedGuest) {
          await apiRequest(
            `/api/weddings/${weddingId}/guests/${invitedGuest.id}/delegation`,
            { method: 'PUT', token: accessToken, body: { modules: wizardModules, canEditSelectedModules: true } },
          )
        }
        if (includeFirstTask && taskTitle.trim()) {
          if (!invitedGuest) throw new Error('L’invité co-organisateur n’est pas encore disponible. Réessayez dans quelques instants.')
          await apiRequest<{ task: WeddingTask }>(`/api/weddings/${weddingId}/tasks`, {
            method: 'POST',
            token: accessToken,
            body: {
              title: taskTitle.trim(),
              description: taskDescription.trim(),
              dueAt: taskDueDate.trim() || null,
              assignedGuestId: invitedGuest.id,
            },
          })
        }
        setNotice(invitation.message)
        setWizardStep(3)
        await load(true)
      } catch (requestError) {
        setError(errorMessage(requestError))
      } finally {
        setSaving(false)
      }
  }

  const createTask = async () => {
    if (!taskTitle.trim()) {
      setError('Ajoutez un titre à la tâche.')
      return
    }
    if (!assignedGuestId) {
      setError('Choisissez un invité qui dispose du module Tâches.')
      return
    }
    setSaving(true)
    setError('')
    setNotice('')
    try {
      await apiRequest<{ task: WeddingTask }>(`/api/weddings/${weddingId}/tasks`, {
        method: 'POST',
        token: accessToken,
        body: {
          title: taskTitle.trim(),
          description: taskDescription.trim(),
          dueAt: taskDueDate.trim() || null,
          assignedGuestId,
        },
      })
      setTaskTitle('')
      setTaskDescription('')
      setTaskDueDate('')
      setNotice('La tâche a été attribuée.')
      await load(true)
    } catch (requestError) {
      setError(errorMessage(requestError))
    } finally {
      setSaving(false)
    }
  }

  const toggleTask = async (task: WeddingTask) => {
    setSaving(true)
    setError('')
    try {
      await apiRequest(`/api/weddings/${weddingId}/tasks/${task.id}`, {
        method: 'PATCH',
        token: accessToken,
        body: { status: task.status === 'completed' ? 'pending' : 'completed' },
      })
      await load(true)
    } catch (requestError) {
      setError(errorMessage(requestError))
    } finally {
      setSaving(false)
    }
  }

  const delegatedTaskGuests = data?.guests.filter(
    (guest) => guest.delegatedModules.includes('tasks') && guest.invitationActive,
  ) ?? []

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.hero}>
        <Text style={styles.eyebrow}>ESPACE MARIÉS</Text>
        <Text style={styles.title}>Co-organisation</Text>
        <Text style={styles.description}>
          Invitez un co-organisateur délégué, choisissez ses modules et suivez les tâches partagées.
        </Text>
      </View>
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      {notice ? <Text style={styles.notice}>{notice}</Text> : null}

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Ajouter un co-organisateur</Text>
        <CoOrganizerStepIndicator currentStep={wizardStep} />
        {wizardStep === 0 ? (
          <>
            <Text style={styles.helper}>Étape 1 · Renseignez l’identité de la personne.</Text>
            <TextInput
              autoCapitalize="words"
              onChangeText={setInviteFullName}
              placeholder="Nom complet"
              placeholderTextColor={colors.outline}
              style={styles.input}
              value={inviteFullName}
            />
            <TextInput
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              onChangeText={setInviteEmail}
              placeholder="adresse@exemple.com"
              placeholderTextColor={colors.outline}
              style={styles.input}
              value={inviteEmail}
            />
          </>
        ) : null}
        {wizardStep === 1 ? (
          <>
            <Text style={styles.helper}>Étape 2 · Choisissez les modules accessibles.</Text>
            {data?.modules.map((module) => (
              <Pressable
                key={module}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: wizardModules.includes(module) }}
                onPress={() => setWizardModules((current) => (
                  current.includes(module)
                    ? current.filter((value) => value !== module)
                    : [...current, module]
                ))}
                style={[styles.moduleOption, wizardModules.includes(module) && styles.moduleOptionSelected]}
              >
                <Text style={styles.moduleText}>{moduleLabels[module]}</Text>
              </Pressable>
            ))}
            <Text style={styles.helper}>Le module Tâches est activé par défaut.</Text>
          </>
        ) : null}
        {wizardStep === 2 ? (
          <>
            <Text style={styles.helper}>Étape 3 · Première tâche (facultative).</Text>
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: includeFirstTask }}
              onPress={() => setIncludeFirstTask((current) => !current)}
              style={styles.moduleOption}
            >
              <Text style={styles.moduleText}>{includeFirstTask ? 'Créer une première tâche' : 'Ne pas créer de tâche'}</Text>
            </Pressable>
            {includeFirstTask ? (
              <>
                <TextInput
                  onChangeText={setTaskTitle}
                  placeholder="Titre de la tâche"
                  placeholderTextColor={colors.outline}
                  style={styles.input}
                  value={taskTitle}
                />
                <TextInput
                  multiline
                  onChangeText={setTaskDescription}
                  placeholder="Détails utiles"
                  placeholderTextColor={colors.outline}
                  style={[styles.input, styles.multiline]}
                  textAlignVertical="top"
                  value={taskDescription}
                />
                <DatePickerField value={taskDueDate} onChange={setTaskDueDate} placeholder="Date limite" />
              </>
            ) : null}
          </>
        ) : null}
        {wizardStep === 3 ? (
          <>
            <Text style={styles.cardTitle}>Étape 4 · Confirmation</Text>
            <Text style={styles.helper}>Invitation préparée pour {inviteFullName} · {inviteEmail}</Text>
            <Text style={styles.helper}>Les accès seront synchronisés après la création.</Text>
          </>
        ) : null}
        {wizardStep < 3 ? (
          <View style={styles.wizardActions}>
            {wizardStep > 0 ? (
              <Pressable accessibilityRole="button" onPress={() => setWizardStep((step) => (step - 1) as 0 | 1 | 2)} style={styles.wizardSecondary}>
                <Text style={styles.moduleText}>Retour</Text>
              </Pressable>
            ) : null}
            {wizardStep < 2 ? (
              <PrimaryButton
                disabled={saving}
                label="Continuer"
                onPress={() => {
                  if (validateWizardStep()) setWizardStep((step) => (step + 1) as 1 | 2)
                }}
              />
            ) : (
              <PrimaryButton
                disabled={saving}
                label={saving ? 'Création…' : 'Créer le co-organisateur'}
                onPress={() => void submitCoOrganizerWizard()}
              />
            )}
          </View>
        ) : (
          <PrimaryButton
            disabled={saving}
            label="Ajouter un autre co-organisateur"
            onPress={() => {
              setInviteFullName('')
              setInviteEmail('')
              setTaskTitle('')
              setTaskDescription('')
              setTaskDueDate('')
              setIncludeFirstTask(true)
              setWizardStep(0)
            }}
          />
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Déléguer des modules</Text>
        <Text style={styles.helper}>
          Activez les modules avec les interrupteurs, puis enregistrez pour appliquer les accès. Tâches est présélectionné pour les nouveaux accès.
        </Text>
        {loading && !data ? <ActivityIndicator color={colors.primary} /> : null}
        {data?.guests.map((guest) => (
          <View key={guest.id} style={styles.guestGrant}>
            <View style={styles.rowBetween}>
              <View style={styles.flexOne}>
                <Text style={styles.guestName}>{guest.fullName}</Text>
                <Text style={styles.helper}>{guest.email ?? 'Adresse e-mail manquante'}</Text>
              </View>
              <Text style={[styles.guestStatus, !guest.invitationActive && styles.inactive]}>
                {guest.invitationActive ? 'Actif' : 'Désactivé'}
              </Text>
            </View>
            <View style={styles.moduleList}>
              {data.modules.map((module) => {
                const selected = (moduleDrafts[guest.id] ?? guest.delegatedModules).includes(module)
                return (
                  <Pressable
                    key={module}
                    accessibilityLabel={`Activer ou désactiver le module ${moduleLabels[module]} pour ${guest.fullName}`}
                    accessibilityRole="switch"
                    accessibilityState={{ checked: selected }}
                    disabled={!guest.invitationActive || saving}
                    onPress={() => toggleModule(guest.id, module)}
                    style={[styles.moduleOption, selected && styles.moduleOptionSelected]}
                  >
                    <Text style={styles.moduleText}>{moduleLabels[module]}</Text>
                    <View style={[styles.moduleToggleTrack, selected && styles.moduleToggleTrackActive]}>
                      <View style={[styles.moduleToggleThumb, selected && styles.moduleToggleThumbActive]} />
                    </View>
                  </Pressable>
                )
              })}
            </View>
            <PrimaryButton
              disabled={saving || !guest.invitationActive}
              label="Enregistrer les accès"
              onPress={() => void saveDelegation(guest.id)}
            />
          </View>
        ))}
        {!loading && !data?.guests.length ? (
          <Text style={styles.helper}>Ajoutez d’abord des invités avec une adresse e-mail dans le module Invités.</Text>
        ) : null}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Attribuer une tâche</Text>
        <TextInput
          onChangeText={setTaskTitle}
          placeholder="Ex. Confirmer le nombre de chaises"
          placeholderTextColor={colors.outline}
          style={styles.input}
          value={taskTitle}
        />
        <TextInput
          multiline
          onChangeText={setTaskDescription}
          placeholder="Détails utiles pour l’invité"
          placeholderTextColor={colors.outline}
          style={[styles.input, styles.multiline]}
          textAlignVertical="top"
          value={taskDescription}
        />
        <DatePickerField
          value={taskDueDate}
          onChange={setTaskDueDate}
          placeholder="Date limite (facultative)"
        />
        <Text style={styles.helper}>Attribuer à</Text>
        <View style={styles.moduleList}>
          {delegatedTaskGuests.map((guest) => (
            <Pressable
              key={guest.id}
              accessibilityRole="radio"
              accessibilityState={{ selected: assignedGuestId === guest.id }}
              onPress={() => setAssignedGuestId(guest.id)}
              style={[styles.moduleOption, assignedGuestId === guest.id && styles.moduleOptionSelected]}
            >
              <Ionicons
                name={assignedGuestId === guest.id ? 'radio-button-on' : 'radio-button-off'}
                size={18}
                color={colors.primary}
              />
              <Text style={styles.moduleText}>{guest.fullName}</Text>
            </Pressable>
          ))}
        </View>
        <PrimaryButton disabled={saving} label="Attribuer la tâche" onPress={() => void createTask()} />
        <Text style={[styles.cardTitle, styles.subheading]}>Tâches en cours</Text>
        {data?.tasks.map((task) => (
          <TaskRow
            key={task.id}
            task={task}
            guestName={data.guests.find((guest) => guest.id === task.assignedGuestId)?.fullName ?? 'Non attribuée'}
            onToggle={() => void toggleTask(task)}
            disabled={saving}
          />
        ))}
        {data && data.tasks.length === 0 ? <Text style={styles.helper}>Aucune tâche attribuée pour le moment.</Text> : null}
      </View>

    </ScrollView>
  )
}

export function GuestCollaborationScreen({
  weddingId,
  accessToken,
  modules,
  canEditSelectedModules,
  onPortalUpdate,
  onOpenModule,
  onOpenChat,
  onOpenInvitation,
  onOpenSettings,
  onLogout,
}: {
  weddingId: string
  accessToken: string
  modules: DelegatedModule[]
  canEditSelectedModules: boolean
  onPortalUpdate: (portal: InvitationPortal) => void
  onOpenModule: (module: 'guests' | 'budget' | 'studio' | 'invitation-builder' | 'checkin') => void
  onOpenChat: () => void
  onOpenInvitation: () => void
  onOpenSettings: () => void
  onLogout: () => void
}) {
  const [tasks, setTasks] = useState<WeddingTask[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [portalError, setPortalError] = useState('')
  const portalLoading = useRef(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const workspaceScroll = useRef<ScrollViewInstance | null>(null)
  const workspaceOffsets = useRef<Record<string, number>>({})

  const navigateTo = (section: string) => {
    setDrawerOpen(false)
    workspaceScroll.current?.scrollTo({ y: workspaceOffsets.current[section] ?? 0, animated: true })
  }

  const refreshPortal = useCallback(async () => {
    if (portalLoading.current) return
    portalLoading.current = true
    try {
      const portal = await apiRequest<InvitationPortal>('/api/invitations/me', { token: accessToken })
      onPortalUpdate(portal)
      setPortalError('')
    } catch (requestError) {
      setPortalError(errorMessage(requestError))
    } finally {
      portalLoading.current = false
    }
  }, [accessToken, onPortalUpdate])

  const loadTasks = useCallback(async (silent = false) => {
    if (!modules.includes('tasks')) {
      setTasks([])
      setLoading(false)
      return
    }
    if (!silent) setLoading(true)
    try {
      const result = await apiRequest<{ tasks: WeddingTask[] }>(
        `/api/weddings/${weddingId}/tasks`,
        { token: accessToken },
      )
      setTasks(result.tasks)
      setError('')
    } catch (requestError) {
      setError(errorMessage(requestError))
    } finally {
      if (!silent) setLoading(false)
    }
  }, [accessToken, modules, weddingId])

  useEffect(() => {
    void loadTasks()
    const interval = setInterval(() => void loadTasks(true), 5_000)
    return () => clearInterval(interval)
  }, [loadTasks])

  useEffect(() => {
    void refreshPortal()
    const interval = setInterval(() => void refreshPortal(), 5_000)
    return () => clearInterval(interval)
  }, [refreshPortal])

  const updateTask = async (task: WeddingTask) => {
    setError('')
    try {
      const result = await apiRequest<{ task: WeddingTask }>(
        `/api/weddings/${weddingId}/tasks/${task.id}`,
        {
          method: 'PATCH',
          token: accessToken,
          body: { status: task.status === 'completed' ? 'pending' : 'completed' },
        },
      )
      setTasks((current) => current.map((item) => item.id === task.id ? result.task : item))
    } catch (requestError) {
      setError(errorMessage(requestError))
    }
  }

  return (
    <View style={styles.workspaceScreen}>
      <View style={styles.workspaceTopbar}>
        <Pressable
          accessibilityLabel="Ouvrir le menu de navigation"
          accessibilityRole="button"
          accessibilityState={{ expanded: drawerOpen }}
          onPress={() => setDrawerOpen(true)}
          style={styles.workspaceMenuButton}
        >
          <Ionicons name="menu-outline" size={24} color={colors.ink} />
        </Pressable>
        <View style={styles.workspaceBrand}>
          <Text style={styles.workspaceBrandName}>Wednora</Text>
          <Text style={styles.workspaceBrandCaption}>ESPACE INVITÉ</Text>
        </View>
        <NotificationBell accessToken={accessToken} />
      </View>
      <ScrollView ref={workspaceScroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View onLayout={(event) => { workspaceOffsets.current.home = event.nativeEvent.layout.y }} style={styles.hero}>
        <Text style={styles.eyebrow}>ESPACE INVITÉ DÉLÉGUÉ</Text>
        <Text style={styles.title}>Merci pour votre aide !</Text>
        <Text style={styles.description}>Vos accès et les tâches qui vous sont confiées sont partagés avec le couple.</Text>
      </View>
      <AdminAnnouncements accessToken={accessToken} />
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      {portalError ? <Text accessibilityRole="alert" style={styles.error}>{portalError}</Text> : null}
      <View onLayout={(event) => { workspaceOffsets.current.modules = event.nativeEvent.layout.y }} style={styles.card}>
        <Text style={styles.cardTitle}>Mes modules</Text>
        {modules.includes('tasks') ? (
          <View style={styles.moduleLink}>
            <Ionicons name="checkbox-outline" size={19} color={colors.primary} />
            <Text style={styles.moduleText}>Tâches assignées</Text>
          </View>
        ) : null}
        {modules.includes('guest_rsvp') ? (
          <ModuleLink icon="people-outline" label="Invités, RSVP et boissons" onPress={() => onOpenModule('guests')} />
        ) : null}
        {modules.includes('guest_checkin') ? (
          <ModuleLink icon="scan-outline" label="Accueil & placement" onPress={() => onOpenModule('checkin')} />
        ) : null}
        {modules.includes('budget_suppliers') ? (
          <ModuleLink icon="wallet-outline" label="Budget et prestataires" onPress={() => onOpenModule('budget')} />
        ) : null}
        {modules.includes('invitations_studio') && modules.includes('guest_rsvp') ? (
          <>
            <ModuleLink icon="mail-open-outline" label="Faire-part" onPress={() => onOpenModule('invitation-builder')} />
          </>
        ) : null}
        {modules.includes('invitations_studio') ? (
          <>
            <ModuleLink icon="color-palette-outline" label="Studio" onPress={() => onOpenModule('studio')} />
          </>
        ) : null}
        <ModuleLink icon="mail-outline" label="Mon invitation et mon RSVP" onPress={onOpenInvitation} />
        <Pressable accessibilityRole="button" onPress={onLogout} style={styles.logoutButton}>
          <Ionicons name="log-out-outline" size={17} color={colors.muted} />
          <Text style={styles.logoutText}>Quitter cet espace</Text>
        </Pressable>
      </View>
      {modules.includes('tasks') ? (
        <View onLayout={(event) => { workspaceOffsets.current.tasks = event.nativeEvent.layout.y }} style={styles.card}>
          <Text style={styles.cardTitle}>Mes tâches</Text>
          {loading ? <ActivityIndicator color={colors.primary} /> : null}
          {tasks.map((task) => (
            <TaskRow
              key={task.id}
              task={task}
              guestName=""
              onToggle={() => void updateTask(task)}
              disabled={!canEditSelectedModules}
            />
          ))}
          {!loading && tasks.length === 0 ? <Text style={styles.helper}>Aucune tâche ne vous est attribuée pour le moment.</Text> : null}
        </View>
      ) : null}
      </ScrollView>
      {drawerOpen ? (
        <View style={styles.workspaceDrawerLayer}>
          <Pressable accessibilityLabel="Fermer le menu" accessibilityRole="button" onPress={() => setDrawerOpen(false)} style={styles.workspaceDrawerScrim} />
          <View style={styles.workspaceDrawer}>
            <View style={styles.workspaceDrawerHeader}>
              <View>
                <Text style={styles.workspaceDrawerBrand}>Wednora</Text>
                <Text style={styles.workspaceDrawerCaption}>VOTRE ESPACE INVITÉ</Text>
              </View>
              <Pressable accessibilityLabel="Fermer le menu" accessibilityRole="button" onPress={() => setDrawerOpen(false)}>
                <Ionicons name="close" size={23} color={colors.white} />
              </Pressable>
            </View>
            <WorkspaceDrawerAction icon="home-outline" label="Tableau de bord" onPress={() => navigateTo('home')} />
            <WorkspaceDrawerAction icon="mail-open-outline" label="Mon invitation et RSVP" onPress={() => {
              setDrawerOpen(false)
              onOpenInvitation()
            }} />
            {modules.includes('tasks') ? (
              <WorkspaceDrawerAction icon="checkbox-outline" label="Tâches assignées" onPress={() => navigateTo('tasks')} />
            ) : null}
            {modules.includes('guest_rsvp') ? (
              <WorkspaceDrawerAction icon="people-outline" label="Invités et boissons" onPress={() => {
                setDrawerOpen(false)
                onOpenModule('guests')
              }} />
            ) : null}
            {modules.includes('guest_checkin') ? (
              <WorkspaceDrawerAction icon="scan-outline" label="Accueil & placement" onPress={() => {
                setDrawerOpen(false)
                onOpenModule('checkin')
              }} />
            ) : null}
            {modules.includes('budget_suppliers') ? (
              <WorkspaceDrawerAction icon="wallet-outline" label="Budget et prestataires" onPress={() => {
                setDrawerOpen(false)
                onOpenModule('budget')
              }} />
            ) : null}
            {modules.includes('invitations_studio') ? (
              <WorkspaceDrawerAction icon="color-palette-outline" label="Studio" onPress={() => {
                setDrawerOpen(false)
                onOpenModule('studio')
              }} />
            ) : null}
            <WorkspaceDrawerAction icon="chatbubbles-outline" label="Messagerie" onPress={() => {
              setDrawerOpen(false)
              onOpenChat()
            }} />
            <WorkspaceDrawerAction icon="people-outline" label="Groupes & communautés" onPress={() => {
              setDrawerOpen(false)
              onOpenChat()
            }} />
            <WorkspaceDrawerAction icon="settings-outline" label="Paramètres" onPress={() => {
              setDrawerOpen(false)
              onOpenSettings()
            }} />
            <View style={styles.workspaceDrawerDivider} />
            <WorkspaceDrawerAction icon="log-out-outline" label="Quitter" onPress={onLogout} />
          </View>
        </View>
      ) : null}
    </View>
  )
}

export function ChatPanel({
  weddingId,
  accessToken,
  senderType = 'couple',
}: {
  weddingId: string
  accessToken: string
  senderType?: 'guest' | 'couple'
}) {
  const [messages, setMessages] = useState<WeddingChatMessage[]>([])
  const [draft, setDraft] = useState('')
  const [loading, setLoading] = useState(true)
  const [recordedUri, setRecordedUri] = useState<string | null>(null)
  const [recordedDurationMs, setRecordedDurationMs] = useState(0)
  const [error, setError] = useState('')
  const [replyTo, setReplyTo] = useState<WeddingChatMessage['replyTo']>(null)
  const [stickerTrayOpen, setStickerTrayOpen] = useState(false)
  const [communities, setCommunities] = useState<Array<{id:string,name:string}>>([])
  const [chatGroups, setChatGroups] = useState<Array<{id:string;community_id:string|null;parent_group_id:string|null;name:string}>>([])
  const [chatMembers, setChatMembers] = useState<Array<{group_id:string;guest_id:string;role:string;can_reply:boolean}>>([])
  const [guests, setGuests] = useState<Array<{id:string;fullName:string;email:string|null}>>([])
  const [selectedGroupId, setSelectedGroupId] = useState('')
  const [communityName, setCommunityName] = useState('')
  const [groupName, setGroupName] = useState('')
  const [channelMode, setChannelMode] = useState<'classic' | 'groups' | 'communities'>('classic')
  const [selectedCommunityId, setSelectedCommunityId] = useState('')
  const [groupCreateOpen, setGroupCreateOpen] = useState(false)
  const [createTarget, setCreateTarget] = useState<'community' | 'group'>('group')
  const inFlight = useRef(false)
  const insets = useSafeAreaInsets()
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY)
  const recorderState = useAudioRecorderState(recorder)

  const load = useCallback(async (silent = false) => {
    if (inFlight.current) return
    inFlight.current = true
    if (!silent) setLoading(true)
    try {
      const result = await apiRequest<{ messages: WeddingChatMessage[] }>(
        `/api/weddings/${weddingId}/messages${selectedGroupId ? `?groupId=${encodeURIComponent(selectedGroupId)}` : ''}`,
        { token: accessToken },
      )
      setMessages((current) => {
        const existingById = new Map(current.map((message) => [message.id, message]))
        const latest = result.messages.map((message) => {
          const existing = existingById.get(message.id)
          return existing?.audioUrl
            && existing.audioUrlExpiresAt
            && existing.audioUrlExpiresAt > Date.now() + 60_000
            && message.audioUrl
            ? {
              ...message,
              audioUrl: existing.audioUrl,
              audioUrlExpiresAt: existing.audioUrlExpiresAt,
            }
            : message
        })
        const pending = current.filter((message) => message.deliveryStatus === 'sending')
        return [...latest, ...pending].slice(-100)
      })
      setError('')
    } catch (requestError) {
      setError(errorMessage(requestError))
    } finally {
      inFlight.current = false
      if (!silent) setLoading(false)
    }
  }, [accessToken, selectedGroupId, weddingId])

  useEffect(() => {
    void load()
    const interval = setInterval(() => void load(true), 2_500)
    return () => clearInterval(interval)
  }, [load])

  const loadChatGroups = useCallback(async () => {
    try {
      const [groupsResult, guestsResult] = await Promise.all([
        apiRequest<{ communities:Array<{id:string;name:string}>; groups:Array<{id:string;community_id:string|null;parent_group_id:string|null;name:string}>; members:Array<{group_id:string;guest_id:string;role:string;can_reply:boolean}> }>(`/api/weddings/${weddingId}/chat/groups`, { token: accessToken }),
        senderType === 'couple'
          ? apiRequest<{ guests:Array<{id:string;full_name:string;email:string|null}> }>(`/api/weddings/${weddingId}/guests`, { token: accessToken })
          : Promise.resolve({ guests: [] } as { guests:Array<{id:string;full_name:string;email:string|null}> }),
      ])
      setCommunities(groupsResult.communities)
      setChatGroups(groupsResult.groups)
      setChatMembers(groupsResult.members)
      setGuests(guestsResult.guests.map((guest) => ({ id: guest.id, fullName: guest.full_name, email: guest.email })))
    } catch (requestError) {
      setError(errorMessage(requestError))
    }
  }, [accessToken, senderType, weddingId])

  useEffect(() => {
    void loadChatGroups()
    const interval = setInterval(() => void loadChatGroups(), 5_000)
    return () => clearInterval(interval)
  }, [loadChatGroups])

  useEffect(() => {
    if (channelMode === 'classic') {
      setSelectedCommunityId('')
      setSelectedGroupId('')
      return
    }
    if (channelMode === 'groups') {
      setSelectedCommunityId('')
      setSelectedGroupId((current) => chatGroups.some((group) => group.id === current)
        ? current
        : chatGroups[0]?.id ?? '')
      return
    }
    if (!communities.length) {
      setSelectedCommunityId('')
      setSelectedGroupId('')
      return
    }
    setSelectedCommunityId((current) => communities.some((community) => community.id === current)
      ? current
      : communities[0].id)
  }, [channelMode, chatGroups, communities])

  useEffect(() => {
    if (channelMode !== 'communities') return
    const communityGroups = chatGroups.filter((group) => group.community_id === selectedCommunityId)
    setSelectedGroupId((current) => communityGroups.some((group) => group.id === current)
      ? current
      : communityGroups[0]?.id ?? '')
  }, [channelMode, selectedCommunityId, chatGroups])

  const createCommunity = async () => {
    if (!communityName.trim()) return
    const result = await apiRequest<{ community: { id:string; name:string } }>(`/api/weddings/${weddingId}/chat/communities`, {
      method: 'POST', token: accessToken, body: { name: communityName.trim() },
    })
    setCommunities((current) => [...current, result.community])
    setChannelMode('communities')
    setSelectedCommunityId(result.community.id)
    setSelectedGroupId('')
    setGroupCreateOpen(false)
    setCommunityName('')
    await loadChatGroups()
  }

  const createGroup = async () => {
    if (!groupName.trim()) return
    const communityId = channelMode === 'communities'
      ? (selectedCommunityId || communities[0]?.id)
      : undefined
    const result = await apiRequest<{ group: { id:string; community_id:string|null; parent_group_id:string|null; name:string } }>(`/api/weddings/${weddingId}/chat/groups`, {
      method: 'POST', token: accessToken, body: { name: groupName.trim(), communityId },
    })
    setChatGroups((current) => [...current, result.group])
    setChannelMode(channelMode === 'communities' ? 'communities' : 'groups')
    setSelectedGroupId(result.group.id)
    setGroupCreateOpen(true)
    setGroupName('')
    await loadChatGroups()
  }

  const addGuestToGroup = async (guestId: string, role = 'member') => {
    if (!selectedGroupId) return
    const groupId = selectedGroupId
    setChatMembers((current) => {
      const others = current.filter((member) => !(member.group_id === groupId && member.guest_id === guestId))
      return [...others, { group_id: groupId, guest_id: guestId, role, can_reply: role !== 'read_only' }]
    })
    try {
      await apiRequest(`/api/weddings/${weddingId}/chat/groups/${groupId}/members`, {
        method: 'POST', token: accessToken, body: { guestId, role, canReply: role !== 'read_only' },
      })
    } catch (requestError) {
      setError(errorMessage(requestError))
      await loadChatGroups()
    }
  }

  const deleteSelectedGroup = async () => {
    if (!selectedGroupId) return
    await apiRequest(`/api/weddings/${weddingId}/chat/groups/${selectedGroupId}`, {
      method: 'DELETE', token: accessToken,
    })
    setSelectedGroupId('')
    await loadChatGroups()
  }

  const removeGuestFromGroup = async (guestId: string) => {
    if (!selectedGroupId) return
    await apiRequest(`/api/weddings/${weddingId}/chat/groups/${selectedGroupId}/members/${guestId}`, {
      method: 'DELETE', token: accessToken,
    })
    await loadChatGroups()
  }

  const transferGuestToGroup = async (guestId: string, toGroupId: string) => {
    if (!selectedGroupId || toGroupId === selectedGroupId) return
    await apiRequest(`/api/weddings/${weddingId}/chat/groups/${selectedGroupId}/members/${guestId}/transfer`, {
      method: 'POST',
      token: accessToken,
      body: { toGroupId, role: 'member', canReply: true },
    })
    await loadChatGroups()
  }

  const send = () => {
    const body = draft.trim()
    if (!body) return
    setError('')
    setDraft('')
    const optimisticId = `local-${Date.now()}-${Math.random().toString(36).slice(2)}`
    const optimisticMessage: WeddingChatMessage = {
      id: optimisticId,
      senderName: 'Vous',
      senderType,
      isMine: true,
      body,
      createdAt: new Date().toISOString(),
      type: 'text',
      stickerKey: null,
      replyTo,
      audioDurationSeconds: null,
      audioUrl: null,
      audioUrlExpiresAt: null,
      deliveryStatus: 'sending',
    }
    setMessages((current) => [...current, optimisticMessage].slice(-100))

    void apiRequest<{ message: WeddingChatMessage }>(
      `/api/weddings/${weddingId}/messages`,
      { method: 'POST', token: accessToken, body: { body, replyToMessageId: replyTo?.id, groupId: selectedGroupId || undefined } },
    ).then(({ message }) => {
      setMessages((current) => current.map((item) => item.id === optimisticId ? message : item))
      setReplyTo(null)
    }).catch((requestError: unknown) => {
      setMessages((current) => current.filter((item) => item.id !== optimisticId))
      setDraft((current) => current || body)
      setError(errorMessage(requestError))
    })
  }

  const sendSticker = (stickerKey: string) => {
    setStickerTrayOpen(false)
    setError('')
    const optimisticId = `local-${Date.now()}-${Math.random().toString(36).slice(2)}`
    const optimisticMessage: WeddingChatMessage = {
      id: optimisticId,
      senderName: 'Vous',
      senderType,
      isMine: true,
      body: stickerKey,
      createdAt: new Date().toISOString(),
      type: 'sticker',
      stickerKey,
      replyTo,
      audioDurationSeconds: null,
      audioUrl: null,
      audioUrlExpiresAt: null,
      deliveryStatus: 'sending',
    }
    setMessages((current) => [...current, optimisticMessage].slice(-100))
    void apiRequest<{ message: WeddingChatMessage }>(
      `/api/weddings/${weddingId}/messages`,
      { method: 'POST', token: accessToken, body: { body: stickerKey, stickerKey, replyToMessageId: replyTo?.id, groupId: selectedGroupId || undefined } },
    ).then(({ message }) => {
      setMessages((current) => current.map((item) => item.id === optimisticId ? message : item))
      setReplyTo(null)
    }).catch((requestError: unknown) => {
      setMessages((current) => current.filter((item) => item.id !== optimisticId))
      setError(errorMessage(requestError))
    })
  }

  const startRecording = async () => {
    setError('')
    setRecordedUri(null)
    setRecordedDurationMs(0)
    try {
      const permission = await AudioModule.requestRecordingPermissionsAsync()
      if (!permission.granted) {
        setError('Autorisez l’accès au microphone pour enregistrer un message vocal.')
        return
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true })
      await recorder.prepareToRecordAsync()
      recorder.record()
    } catch (recordingError) {
      setError(errorMessage(recordingError))
    }
  }

  const stopRecording = async () => {
    try {
      const duration = recorderState.durationMillis
      await recorder.stop()
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true })
      if (!recorder.uri) {
        setError('L’enregistrement vocal n’a pas pu être préparé.')
        return
      }
      setRecordedUri(recorder.uri)
      setRecordedDurationMs(Math.max(1000, duration))
    } catch (recordingError) {
      setError(errorMessage(recordingError))
    }
  }

  useEffect(() => {
    if (recorderState.isRecording && recorderState.durationMillis >= 120_000) {
      void stopRecording()
    }
  }, [recorderState.durationMillis, recorderState.isRecording])

  const sendVoiceMessage = async () => {
    if (!recordedUri || !recordedDurationMs) return
    setError('')
    const optimisticId = `local-${Date.now()}-${Math.random().toString(36).slice(2)}`
    const optimisticMessage: WeddingChatMessage = {
      id: optimisticId,
      senderName: 'Vous',
      senderType,
      isMine: true,
      body: 'Message vocal',
      createdAt: new Date().toISOString(),
      type: 'voice',
      stickerKey: null,
      replyTo,
      audioDurationSeconds: Math.ceil(recordedDurationMs / 1000),
      audioUrl: recordedUri,
      audioUrlExpiresAt: null,
      deliveryStatus: 'sending',
    }
    setMessages((current) => [...current, optimisticMessage].slice(-100))
    const uri = recordedUri
    const durationMs = recordedDurationMs
    setRecordedUri(null)
    setRecordedDurationMs(0)

    try {
      const audioFile = await fetch(uri).then((result) => result.blob())
      const result = await apiUpload<{ message: WeddingChatMessage }>(
        `/api/weddings/${weddingId}/messages/voice`,
        audioFile,
        'audio/mp4',
        accessToken,
        { 'X-Audio-Duration-Ms': String(durationMs), 'X-Chat-Group-Id': selectedGroupId },
      )
      setMessages((current) => current.map((item) => item.id === optimisticId ? result.message : item))
    } catch (requestError) {
      setMessages((current) => current.filter((item) => item.id !== optimisticId))
      setRecordedUri(uri)
      setRecordedDurationMs(durationMs)
      setError(errorMessage(requestError))
    }
  }

  const deleteMessage = (message: WeddingChatMessage) => {
    Alert.alert('Supprimer ce message ?', 'Cette action est définitive.', [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Supprimer',
        style: 'destructive',
        onPress: () => {
          setMessages((current) => current.filter((item) => item.id !== message.id))
          void apiRequest(`/api/weddings/${weddingId}/messages/${message.id}`, {
            method: 'DELETE',
            token: accessToken,
          }).catch((requestError: unknown) => {
            setMessages((current) => [...current, message].sort(
              (left, right) => left.createdAt.localeCompare(right.createdAt),
            ).slice(-100))
            setError(errorMessage(requestError))
          })
        },
      },
    ])
  }

  return (
    <View style={[styles.whatsappScreen, { paddingBottom: Math.max(6, insets.bottom) }]}>
      <View style={styles.whatsappConversationHeader}>
        <View style={styles.whatsappAvatar}>
          <Ionicons name="heart" size={19} color={colors.white} />
        </View>
        <View style={styles.flexOne}>
          <Text style={styles.whatsappContactName}>Mariage</Text>
          <Text style={styles.whatsappPresence}>en ligne</Text>
        </View>
        {senderType === 'couple' ? (
          <View style={styles.headerCreateActions}>
            <Pressable accessibilityRole="button" onPress={() => { setCreateTarget('community'); setGroupCreateOpen((open) => !(open && createTarget === 'community')) }} style={styles.headerCreateButton}>
              <Ionicons name="add" size={18} color={colors.white} />
              <Text style={styles.headerCreateText}>Communauté</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => { setCreateTarget('group'); setGroupCreateOpen((open) => !(open && createTarget === 'group')) }} style={styles.headerCreateButton}>
              <Ionicons name="add" size={18} color={colors.white} />
              <Text style={styles.headerCreateText}>Groupe</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
      <View style={styles.channelSelector}>
        {([
          ['classic', 'Classique'],
          ['groups', 'Groupes'],
          ['communities', 'Communautés'],
        ] as const).map(([mode, label]) => (
          <Pressable
            key={mode}
            accessibilityRole="button"
            onPress={() => {
              setChannelMode(mode)
              setSelectedGroupId(mode === 'classic' ? '' : selectedGroupId)
            }}
            style={[styles.channelOption, channelMode === mode && styles.channelOptionActive]}
          >
            <Text style={[styles.channelOptionText, channelMode === mode && styles.channelOptionTextActive]}>{label}</Text>
          </Pressable>
        ))}
      </View>
      {channelMode === 'communities' && communities.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.groupTabs}>
          {communities.map((community) => (
            <Pressable
              key={community.id}
              accessibilityRole="button"
              onPress={() => {
                setSelectedCommunityId(community.id)
                setSelectedGroupId(chatGroups.find((group) => group.community_id === community.id)?.id ?? '')
              }}
              style={[styles.groupTab, selectedCommunityId === community.id && styles.groupTabActive]}
            >
              <Text style={[styles.groupTabText, selectedCommunityId === community.id && styles.groupTabTextActive]}>{community.name}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
      {channelMode !== 'classic' && chatGroups.filter((group) => channelMode === 'groups' || group.community_id === selectedCommunityId).length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.groupTabs}>
          {chatGroups.filter((group) => channelMode === 'groups' || group.community_id === selectedCommunityId).map((group) => (
            <Pressable
              key={group.id}
              accessibilityRole="button"
              onPress={() => setSelectedGroupId(group.id)}
              style={[styles.groupTab, selectedGroupId === group.id && styles.groupTabActive]}
            >
              <Text style={[styles.groupTabText, selectedGroupId === group.id && styles.groupTabTextActive]}>{group.name}</Text>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
      {senderType === 'couple' && groupCreateOpen ? (
        <View style={styles.groupAdminPanel}>
          {createTarget === 'community' ? (
            <View style={styles.groupCreateRow}>
              <TextInput value={communityName} onChangeText={setCommunityName} placeholder="Nom de la communauté" style={[styles.input, styles.groupCreateInput]} />
              <Pressable accessibilityRole="button" onPress={() => void createCommunity()} style={styles.groupCreateButton}>
                <Text style={styles.groupCreateButtonText}>Créer</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.groupCreateRow}>
              <TextInput value={groupName} onChangeText={setGroupName} placeholder="Nom du groupe" style={[styles.input, styles.groupCreateInput]} />
              <Pressable accessibilityRole="button" onPress={() => void createGroup()} style={styles.groupCreateButton}>
                <Text style={styles.groupCreateButtonText}>Créer</Text>
              </Pressable>
            </View>
          )}
          {selectedGroupId && guests.length ? (
            <ScrollView horizontal contentContainerStyle={styles.memberPicker}>
              {guests.map((guest) => (
                <View key={guest.id} style={styles.memberRoleActions}>
                  <Text style={styles.memberChipText}>{guest.fullName}</Text>
                  <AccessToggle label="Répondre" active={chatMembers.some((member) => member.group_id === selectedGroupId && member.guest_id === guest.id && member.role !== 'read_only')} onPress={() => void addGuestToGroup(guest.id, chatMembers.some((member) => member.group_id === selectedGroupId && member.guest_id === guest.id && member.role !== 'read_only') ? 'read_only' : 'member')} />
                  <AccessToggle label="Lecture seule" active={chatMembers.some((member) => member.group_id === selectedGroupId && member.guest_id === guest.id && (member.role === 'read_only' || member.can_reply === false))} onPress={() => void addGuestToGroup(guest.id, 'read_only')} />
                  <AccessToggle label="Modérateur" active={chatMembers.some((member) => member.group_id === selectedGroupId && member.guest_id === guest.id && member.role === 'moderator')} onPress={() => void addGuestToGroup(guest.id, chatMembers.some((member) => member.group_id === selectedGroupId && member.guest_id === guest.id && member.role === 'moderator') ? 'member' : 'moderator')} />
                </View>
              ))}
            </ScrollView>
          ) : null}
          {selectedGroupId ? (
            <View style={styles.groupManagementActions}>
              <Pressable accessibilityRole="button" onPress={() => void deleteSelectedGroup()} style={styles.deleteGroupButton}>
                <Text style={styles.deleteGroupButtonText}>Supprimer le groupe</Text>
              </Pressable>
              {chatMembers.filter((member) => member.group_id === selectedGroupId).map((member) => {
                const guest = guests.find((item) => item.id === member.guest_id)
                return guest ? (
                  <View key={member.guest_id} style={styles.memberManagementRow}>
                    <Pressable accessibilityRole="button" onPress={() => void removeGuestFromGroup(member.guest_id)} style={styles.removeMemberButton}>
                      <Text style={styles.removeMemberText}>Retirer {guest.fullName}</Text>
                    </Pressable>
                    {chatGroups.filter((group) => group.id !== selectedGroupId).map((group) => (
                      <Pressable key={group.id} accessibilityRole="button" onPress={() => void transferGuestToGroup(member.guest_id, group.id)} style={styles.transferMemberButton}>
                        <Text style={styles.transferMemberText}>→ {group.name}</Text>
                      </Pressable>
                    ))}
                  </View>
                ) : null
              })}
            </View>
          ) : null}
        </View>
      ) : null}
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      <ScrollView
        style={styles.whatsappMessages}
        contentContainerStyle={styles.whatsappMessagesContent}
        nestedScrollEnabled
      >
        {messages.map((message) => (
          <Pressable
            key={message.id}
            onLongPress={() => setReplyTo(message.replyTo ? message.replyTo : { id: message.id, senderName: message.senderName, body: message.type === 'sticker' ? 'Sticker' : message.body })}
            style={[styles.whatsappBubble, message.isMine ? styles.whatsappOwnBubble : styles.whatsappOtherBubble]}
          >
            {message.replyTo ? (
              <View style={styles.replyQuote}>
                <Text style={styles.replyQuoteName}>{message.replyTo.senderName}</Text>
                <Text numberOfLines={2} style={styles.replyQuoteText}>{message.replyTo.body}</Text>
              </View>
            ) : null}
            <View style={styles.rowBetween}>
              {!message.isMine ? <Text style={styles.whatsappSender}>{message.senderName}</Text> : null}
              <View style={styles.messageActions}>
                <Text style={styles.whatsappTime}>{new Date(message.createdAt).toLocaleTimeString(getRuntimeLocale(), { hour: '2-digit', minute: '2-digit' })}</Text>
                {message.isMine && !message.deliveryStatus ? (
                  <Pressable
                    accessibilityLabel="Supprimer mon message"
                    accessibilityRole="button"
                    onPress={() => deleteMessage(message)}
                    style={styles.deleteMessageButton}
                  >
                    <Ionicons name="trash-outline" size={13} color={colors.muted} />
                  </Pressable>
                ) : null}
              </View>
            </View>
            {message.type === 'voice' ? (
              <VoiceMessagePlayer message={message} isOwn={message.isMine} />
            ) : message.type === 'sticker' ? (
              <Text style={styles.stickerMessage}>{message.stickerKey}</Text>
            ) : (
              <Text style={styles.whatsappMessageBody}>{message.body}</Text>
            )}
            {message.deliveryStatus === 'sending' ? <Text style={styles.whatsappDelivery}>Envoi…</Text> : null}
          </Pressable>
        ))}
        {loading && messages.length === 0 ? <ActivityIndicator color={colors.primary} /> : null}
        {!loading && messages.length === 0 ? <Text style={styles.whatsappEmpty}>Aucun message pour le moment.</Text> : null}
      </ScrollView>
      {recorderState.isRecording ? (
        <View style={styles.recordingPreview}>
          <View style={styles.recordingPulse} />
          <Text style={styles.recordingLabel}>Enregistrement · {formatDuration(recorderState.durationMillis)}</Text>
          <Pressable accessibilityLabel="Arrêter l’enregistrement" accessibilityRole="button" onPress={() => void stopRecording()} style={styles.sendButton}>
            <Ionicons name="stop" size={18} color={colors.white} />
          </Pressable>
        </View>
      ) : recordedUri ? (
        <View style={styles.recordingPreview}>
          <Text style={styles.recordingLabel}>Message vocal · {formatDuration(recordedDurationMs)}</Text>
          <Pressable accessibilityLabel="Annuler le message vocal" accessibilityRole="button" onPress={() => setRecordedUri(null)} style={styles.voiceCancelButton}>
            <Ionicons name="close" size={19} color={colors.muted} />
          </Pressable>
          <Pressable accessibilityLabel="Envoyer le message vocal" accessibilityRole="button" onPress={() => void sendVoiceMessage()} style={styles.sendButton}>
            <Ionicons name="send" size={17} color={colors.white} />
          </Pressable>
        </View>
      ) : (
        <>
        {replyTo ? (
          <View style={styles.replyComposer}>
            <View style={styles.flexOne}>
              <Text style={styles.replyQuoteName}>Réponse à {replyTo.senderName}</Text>
              <Text numberOfLines={1} style={styles.replyQuoteText}>{replyTo.body}</Text>
            </View>
            <Pressable accessibilityRole="button" onPress={() => setReplyTo(null)}>
              <Ionicons name="close" size={18} color={colors.muted} />
            </Pressable>
          </View>
        ) : null}
        {stickerTrayOpen ? (
          <View style={styles.stickerTray}>
            {['😊', '❤️', '🎉', '🥂', '😂', '🙏', '💐', '😍'].map((sticker) => (
              <Pressable key={sticker} accessibilityRole="button" onPress={() => sendSticker(sticker)} style={styles.stickerButton}>
                <Text style={styles.stickerEmoji}>{sticker}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        <View style={styles.whatsappComposer}>
          <Pressable accessibilityRole="button" onPress={() => setStickerTrayOpen((open) => !open)} style={styles.whatsappStickerButton}>
            <Ionicons name="happy-outline" size={21} color={colors.primary} />
          </Pressable>
          <TextInput
            accessibilityLabel="Écrire un message"
            maxLength={2000}
            multiline
            onChangeText={setDraft}
            placeholder="Écrire un message…"
            placeholderTextColor={colors.outline}
            style={styles.whatsappInput}
            value={draft}
          />
          <Pressable
            accessibilityLabel={draft.trim() ? 'Envoyer le message' : 'Enregistrer un message vocal'}
            accessibilityRole="button"
            onPress={draft.trim() ? send : () => void startRecording()}
            style={styles.whatsappSendButton}
          >
            <Ionicons name={draft.trim() ? 'send' : 'mic'} size={17} color={colors.white} />
          </Pressable>
        </View>
        </>
      )}
    </View>
  )
}

function VoiceMessagePlayer({ message, isOwn }: { message: WeddingChatMessage; isOwn: boolean }) {
  const player = useAudioPlayer(message.audioUrl)
  const status = useAudioPlayerStatus(player)
  return (
    <View style={styles.voicePlayer}>
      <Pressable
        accessibilityLabel={status.playing ? 'Mettre en pause le message vocal' : 'Écouter le message vocal'}
        accessibilityRole="button"
        disabled={!message.audioUrl}
        onPress={() => status.playing ? player.pause() : player.play()}
        style={[styles.voicePlayButton, isOwn && styles.ownVoicePlayButton]}
      >
        <Ionicons name={status.playing ? 'pause' : 'play'} size={18} color={isOwn ? colors.primary : colors.white} />
      </Pressable>
      <View style={styles.voiceProgress}>
        <View style={[styles.voiceTrack, isOwn && styles.ownVoiceTrack]}>
          <View style={[styles.voiceTrackProgress, isOwn && styles.ownVoiceTrackProgress, { width: `${status.duration > 0 ? Math.min(100, status.currentTime / status.duration * 100) : 0}%` }]} />
        </View>
        <Text style={[styles.voiceDuration, isOwn && styles.ownMessageSubtext]}>
          {formatDuration((message.audioDurationSeconds ?? 0) * 1000)}
        </Text>
      </View>
    </View>
  )
}

function AccessToggle({
  label,
  active,
  onPress,
}: {
  label: string
  active: boolean
  onPress: () => void
}) {
  return (
    <Pressable accessibilityRole="switch" accessibilityState={{ checked: active }} onPress={onPress} style={styles.accessToggle}>
      <Text style={styles.accessToggleLabel}>{label}</Text>
      <View style={[styles.accessToggleTrack, active && styles.accessToggleTrackActive]}>
        <View style={[styles.accessToggleThumb, active && styles.accessToggleThumbActive]} />
      </View>
    </Pressable>
  )
}

function formatDuration(milliseconds: number): string {
  const seconds = Math.max(0, Math.floor(milliseconds / 1000))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

function TaskRow({
  task,
  guestName,
  onToggle,
  disabled,
}: {
  task: WeddingTask
  guestName: string
  onToggle: () => void
  disabled: boolean
}) {
  const complete = task.status === 'completed'
  return (
    <View style={styles.taskRow}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: complete }}
        disabled={disabled}
        onPress={onToggle}
        style={styles.taskCheck}
      >
        <Ionicons name={complete ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={complete ? colors.sage : colors.outline} />
      </Pressable>
      <View style={styles.flexOne}>
        <Text style={[styles.taskTitle, complete && styles.taskComplete]}>{task.title}</Text>
        {task.description ? <Text style={styles.helper}>{task.description}</Text> : null}
        <Text style={styles.taskMeta}>
          {guestName ? `Attribuée à ${guestName}` : task.dueAt ? `Échéance : ${new Date(`${task.dueAt}T00:00:00`).toLocaleDateString(getRuntimeLocale())}` : 'Tâche partagée'}
          {guestName && task.dueAt ? ` · ${new Date(`${task.dueAt}T00:00:00`).toLocaleDateString(getRuntimeLocale())}` : ''}
        </Text>
      </View>
    </View>
  )
}

function ModuleLink({
  icon,
  label,
  onPress,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name']
  label: string
  onPress: () => void
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.moduleLink}>
      <Ionicons name={icon} size={19} color={colors.primary} />
      <Text style={styles.moduleText}>{label}</Text>
      <Ionicons name="chevron-forward" size={16} color={colors.outline} />
    </Pressable>
  )
}

function WorkspaceDrawerAction({
  icon,
  label,
  onPress,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name']
  label: string
  onPress: () => void
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.workspaceDrawerAction}>
      <Ionicons name={icon} size={19} color="#F1C28E" />
      <Text style={styles.workspaceDrawerActionText}>{label}</Text>
      <Ionicons name="chevron-forward" size={16} color="#DCE5EB" />
    </Pressable>
  )
}

function PrimaryButton({
  label,
  onPress,
  disabled,
}: {
  label: string
  onPress: () => void
  disabled: boolean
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

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Une erreur inattendue est survenue.'
}

function CoOrganizerStepIndicator({ currentStep }: { currentStep: number }) {
  const labels = ['Identité', 'Modules', 'Tâche', 'Confirmation']
  return (
    <View style={styles.stepIndicator}>
      {labels.map((label, index) => (
        <View key={label} style={styles.stepItem}>
          <View style={[styles.stepCircle, index <= currentStep && styles.stepCircleActive]}>
            <Text style={[styles.stepCircleText, index <= currentStep && styles.stepCircleTextActive]}>
              {index < currentStep ? '✓' : index + 1}
            </Text>
          </View>
          <Text numberOfLines={1} style={[styles.stepLabel, index === currentStep && styles.stepLabelActive]}>{label}</Text>
        </View>
      ))}
    </View>
  )
}

const styles = createThemedStyles(() => StyleSheet.create({
  workspaceScreen: { flex: 1, backgroundColor: colors.background },
  workspaceTopbar: { minHeight: 64, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, gap: 10, backgroundColor: colors.white, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.outlineSoft },
  workspaceMenuButton: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceHigh },
  workspaceBrand: { flex: 1 },
  workspaceBrandName: { color: colors.ink, fontFamily: 'PlayfairDisplay_600SemiBold', fontSize: 17 },
  workspaceBrandCaption: { color: colors.muted, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 8, letterSpacing: 1.2 },
  workspaceDrawerLayer: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 20, flexDirection: 'row' },
  workspaceDrawerScrim: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(0,0,0,0.42)' },
  workspaceDrawer: { width: '82%', maxWidth: 320, height: '100%', backgroundColor: '#172B3F', paddingTop: 28, paddingHorizontal: 16, gap: 8, elevation: 10 },
  workspaceDrawerHeader: { minHeight: 72, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  workspaceDrawerBrand: { color: colors.white, fontFamily: 'PlayfairDisplay_600SemiBold', fontSize: 21 },
  workspaceDrawerCaption: { color: '#DCE5EB', fontFamily: 'PlusJakartaSans_500Medium', fontSize: 8, letterSpacing: 1.2 },
  workspaceDrawerAction: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 10, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.08)' },
  workspaceDrawerActionText: { flex: 1, color: colors.white, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 12 },
  workspaceDrawerDivider: { height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.2)', marginVertical: 8 },
  content: { width: '100%', maxWidth: 760, alignSelf: 'center', padding: 16, paddingBottom: 40, gap: 16 },
  hero: { padding: 20, borderRadius: 22, backgroundColor: '#172B3F', gap: 7 },
  eyebrow: { color: '#FFB84D', fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 9, letterSpacing: 1.4 },
  title: { color: colors.white, fontFamily: 'PlayfairDisplay_600SemiBold', fontSize: 26 },
  description: { color: '#DCE5EB', fontFamily: 'PlusJakartaSans_400Regular', fontSize: 12, lineHeight: 18 },
  card: { padding: 16, borderRadius: 20, borderWidth: 1, borderColor: colors.outlineSoft, backgroundColor: colors.white, gap: 11 },
  cardTitle: { color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 15 },
  subheading: { marginTop: 10 },
  helper: { color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 11, lineHeight: 16 },
  error: { padding: 10, borderRadius: 12, backgroundColor: '#FCE8E5', color: '#A22F22', fontFamily: 'PlusJakartaSans_500Medium', fontSize: 11 },
  notice: { padding: 11, borderRadius: 12, backgroundColor: colors.sageLight, color: colors.sage, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 11 },
  input: { minHeight: 46, borderRadius: 13, borderWidth: 1, borderColor: colors.outlineSoft, paddingHorizontal: 12, paddingVertical: 9, color: colors.ink, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 13 },
  multiline: { minHeight: 72, textAlignVertical: 'top' },
  primaryButton: { minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: colors.primary, paddingHorizontal: 13 },
  primaryButtonText: { color: colors.white, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 12 },
  disabled: { opacity: 0.48 },
  guestGrant: { paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.outlineSoft, gap: 10 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  flexOne: { flex: 1 },
  guestName: { color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 13 },
  guestStatus: { color: colors.sage, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 10 },
  inactive: { color: '#A22F22' },
  moduleList: { gap: 7 },
  moduleOption: { minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 10, borderRadius: 12, backgroundColor: colors.surfaceHigh },
  moduleOptionSelected: { backgroundColor: colors.roseLight },
  moduleText: { flex: 1, color: colors.ink, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 11 },
  stepIndicator: { flexDirection: 'row', justifyContent: 'space-between', gap: 5, paddingVertical: 8 },
  stepItem: { flex: 1, alignItems: 'center', gap: 5 },
  stepCircle: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.outlineSoft, backgroundColor: colors.surface },
  stepCircleActive: { borderColor: colors.primary, backgroundColor: colors.primary },
  stepCircleText: { color: colors.muted, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 10 },
  stepCircleTextActive: { color: colors.white },
  stepLabel: { color: colors.muted, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 9, textAlign: 'center' },
  stepLabelActive: { color: colors.primary, fontFamily: 'PlusJakartaSans_600SemiBold' },
  wizardActions: { flexDirection: 'row', alignItems: 'stretch', gap: 8 },
  wizardSecondary: { minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 24, backgroundColor: colors.surfaceHigh, paddingHorizontal: 14 },
  moduleToggleTrack: { width: 42, height: 24, borderRadius: 12, backgroundColor: colors.surfaceHighest, padding: 3, justifyContent: 'center' },
  moduleToggleTrackActive: { backgroundColor: colors.sage },
  moduleToggleThumb: { width: 18, height: 18, borderRadius: 9, backgroundColor: colors.white },
  moduleToggleThumbActive: { alignSelf: 'flex-end' },
  taskRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.outlineSoft },
  taskCheck: { paddingTop: 1 },
  taskTitle: { color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 12 },
  taskComplete: { color: colors.muted, textDecorationLine: 'line-through' },
  taskMeta: { color: colors.primary, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 9, marginTop: 4 },
  moduleLink: { minHeight: 43, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 9, borderRadius: 12, backgroundColor: colors.surfaceHigh },
  logoutButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, minHeight: 40, marginTop: 5 },
  logoutText: { color: colors.muted, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 11 },
  chatCard: { gap: 13, borderColor: '#E8D9D2', shadowColor: '#5A3328', shadowOffset: { width: 0, height: 5 }, shadowOpacity: 0.06, shadowRadius: 14, elevation: 2 },
  whatsappScreen: { flex: 1, backgroundColor: '#ECE5DD' },
  whatsappConversationHeader: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, backgroundColor: '#075E54' },
  headerCreateActions: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  headerCreateButton: { minHeight: 38, flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 19, backgroundColor: '#128C7E', paddingHorizontal: 10 },
  headerCreateText: { color: colors.white, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 9 },
  whatsappAvatar: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: '#128C7E' },
  whatsappContactName: { color: colors.white, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 14 },
  whatsappPresence: { color: '#DCE8E6', fontFamily: 'PlusJakartaSans_400Regular', fontSize: 10 },
  channelSelector: { flexDirection: 'row', gap: 6, backgroundColor: '#F7F2ED', paddingHorizontal: 8, paddingVertical: 7 },
  channelOption: { flex: 1, minHeight: 34, borderRadius: 17, borderWidth: 1, borderColor: '#D7D0C8', backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  channelOptionActive: { borderColor: '#128C7E', backgroundColor: '#128C7E' },
  channelOptionText: { color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 9 },
  channelOptionTextActive: { color: colors.white },
  groupTabs: { gap: 7, backgroundColor: '#F7F2ED', paddingHorizontal: 8, paddingVertical: 7 },
  groupTab: { minHeight: 32, borderRadius: 16, borderWidth: 1, borderColor: '#D7D0C8', backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  groupTabActive: { borderColor: '#128C7E', backgroundColor: '#128C7E' },
  groupTabText: { color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 10 },
  groupTabTextActive: { color: colors.white },
  groupAdminPanel: { gap: 7, backgroundColor: '#F7F2ED', padding: 8 },
  groupCreateRow: { flexDirection: 'row', gap: 7 },
  groupCreateInput: { flex: 1, minHeight: 40, backgroundColor: colors.white },
  groupCreateButton: { minWidth: 58, minHeight: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: '#128C7E' },
  groupCreateButtonText: { color: colors.white, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 10 },
  memberPicker: { gap: 7 },
  memberRoleActions: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 3 },
  memberChip: { minHeight: 32, borderRadius: 16, backgroundColor: colors.white, borderWidth: 1, borderColor: '#D7D0C8', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  memberChipText: { color: '#128C7E', fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 9 },
  accessToggle: { minHeight: 34, flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 17, backgroundColor: colors.white, borderWidth: 1, borderColor: '#D7D0C8', paddingHorizontal: 8 },
  accessToggleLabel: { color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 8 },
  accessToggleTrack: { width: 34, height: 20, borderRadius: 10, backgroundColor: '#C8C8C8', padding: 2, justifyContent: 'center' },
  accessToggleTrackActive: { backgroundColor: '#128C7E' },
  accessToggleThumb: { width: 16, height: 16, borderRadius: 8, backgroundColor: colors.white },
  accessToggleThumbActive: { alignSelf: 'flex-end' },
  groupManagementActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  memberManagementRow: { width: '100%', flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  deleteGroupButton: { minHeight: 32, borderRadius: 16, backgroundColor: '#FCE8E5', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  deleteGroupButtonText: { color: '#A22F22', fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 9 },
  removeMemberButton: { minHeight: 32, borderRadius: 16, backgroundColor: colors.white, borderWidth: 1, borderColor: '#E6B8B2', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  removeMemberText: { color: '#A22F22', fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 9 },
  transferMemberButton: { minHeight: 32, borderRadius: 16, backgroundColor: colors.white, borderWidth: 1, borderColor: '#128C7E', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  transferMemberText: { color: '#128C7E', fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 9 },
  whatsappMessages: { flex: 1 },
  whatsappMessagesContent: { flexGrow: 1, paddingHorizontal: 10, paddingVertical: 12, gap: 5 },
  whatsappBubble: { maxWidth: '82%', borderRadius: 8, paddingHorizontal: 9, paddingVertical: 6, marginBottom: 3, gap: 3 },
  whatsappOwnBubble: { alignSelf: 'flex-end', backgroundColor: '#DCF8C6', borderTopRightRadius: 2 },
  whatsappOtherBubble: { alignSelf: 'flex-start', backgroundColor: colors.white, borderTopLeftRadius: 2 },
  whatsappSender: { color: '#128C7E', fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 10 },
  whatsappTime: { color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 8 },
  whatsappMessageBody: { color: '#1F2C33', fontFamily: 'PlusJakartaSans_400Regular', fontSize: 13, lineHeight: 18 },
  whatsappDelivery: { alignSelf: 'flex-end', color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 8 },
  whatsappEmpty: { alignSelf: 'center', marginTop: 24, borderRadius: 8, backgroundColor: '#FFF5C4', color: '#5E5740', fontFamily: 'PlusJakartaSans_400Regular', fontSize: 10, paddingHorizontal: 10, paddingVertical: 7 },
  whatsappComposer: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, paddingHorizontal: 7, paddingVertical: 6 },
  whatsappStickerButton: { width: 38, height: 42, alignItems: 'center', justifyContent: 'center' },
  whatsappInput: { flex: 1, minHeight: 42, maxHeight: 100, borderRadius: 21, backgroundColor: colors.white, paddingHorizontal: 14, paddingVertical: 10, color: colors.ink, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 13 },
  whatsappSendButton: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: '#128C7E' },
  stickerTray: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, backgroundColor: '#F7F2ED', paddingHorizontal: 12, paddingVertical: 10 },
  stickerButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 24, backgroundColor: colors.white },
  stickerEmoji: { fontSize: 28 },
  stickerMessage: { fontSize: 42, lineHeight: 48 },
  replyComposer: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#F7F2ED', borderLeftWidth: 3, borderLeftColor: '#128C7E', paddingHorizontal: 12, paddingVertical: 7 },
  replyQuote: { borderLeftWidth: 3, borderLeftColor: '#128C7E', backgroundColor: 'rgba(18,140,126,0.08)', paddingHorizontal: 7, paddingVertical: 4, borderRadius: 5 },
  replyQuoteName: { color: '#128C7E', fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 9 },
  replyQuoteText: { color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 9 },
  chatHeading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  chatHeadingIcon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: colors.roseLight },
  chatLiveIndicator: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, paddingVertical: 6, borderRadius: 12, backgroundColor: colors.sageLight },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.sage },
  liveLabel: { color: colors.sage, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 8, letterSpacing: 0.5 },
  messageList: { maxHeight: 320, minHeight: 115, paddingVertical: 2 },
  message: { maxWidth: '88%', padding: 11, marginBottom: 8, borderRadius: 16, gap: 5 },
  ownMessage: { alignSelf: 'flex-end', backgroundColor: colors.primary, borderBottomRightRadius: 5 },
  otherMessage: { alignSelf: 'flex-start', backgroundColor: colors.surfaceHigh, borderBottomLeftRadius: 5 },
  messageSender: { color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 10 },
  messageTime: { color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 9 },
  messageBody: { color: colors.ink, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 12, lineHeight: 17 },
  ownMessageText: { color: colors.white },
  ownMessageSubtext: { color: '#F6D8CB' },
  messageActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  deleteMessageButton: { width: 25, height: 25, alignItems: 'center', justifyContent: 'center', borderRadius: 9, backgroundColor: 'rgba(255,255,255,0.16)' },
  deliveryStatus: { color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 9, textAlign: 'right' },
  sendRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  messageInput: { flex: 1, minHeight: 44, maxHeight: 100, borderRadius: 18, backgroundColor: colors.surface },
  sendButton: { width: 43, height: 43, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: colors.primary },
  voiceButton: { width: 43, height: 43, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: colors.roseLight },
  voicePlayer: { minWidth: 170, flexDirection: 'row', alignItems: 'center', gap: 10 },
  voicePlayButton: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 18, backgroundColor: colors.primary },
  ownVoicePlayButton: { backgroundColor: colors.white },
  voiceProgress: { flex: 1, gap: 5 },
  voiceTrack: { height: 4, overflow: 'hidden', borderRadius: 2, backgroundColor: colors.outlineSoft },
  ownVoiceTrack: { backgroundColor: 'rgba(255,255,255,0.35)' },
  voiceTrackProgress: { height: '100%', borderRadius: 2, backgroundColor: colors.primary },
  ownVoiceTrackProgress: { backgroundColor: colors.white },
  voiceDuration: { color: colors.muted, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 9 },
  recordingPreview: { minHeight: 50, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 10, borderRadius: 15, backgroundColor: colors.surface },
  recordingPulse: { width: 9, height: 9, borderRadius: 5, backgroundColor: '#C43B32' },
  recordingLabel: { flex: 1, color: colors.ink, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 11 },
  voiceCancelButton: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: colors.surfaceHigh },
}));
