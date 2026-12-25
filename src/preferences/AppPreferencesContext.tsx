import AsyncStorage from '@react-native-async-storage/async-storage'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import type { PropsWithChildren } from 'react'
import { useColorScheme } from 'react-native'
import { setRuntimeLanguage, translate } from '../i18n'
import { setRuntimeTheme } from '../theme'
import type { AccentColor, ThemeMode } from '../theme'

export type AppLanguage = 'fr' | 'en'

export type AppPreferences = {
  language: AppLanguage
  theme: ThemeMode
  accent: AccentColor
}

type AppPreferencesContextValue = {
  preferences: AppPreferences
  ready: boolean
  storageError: string
  systemColorScheme: 'light' | 'dark' | null
  updatePreference: <K extends keyof AppPreferences>(
    key: K,
    value: AppPreferences[K],
  ) => void
  t: (text: string) => string
}

const STORAGE_KEY = 'wednora.app-preferences.v1'

const defaultPreferences: AppPreferences = {
  language: 'fr',
  theme: 'system',
  accent: 'rose',
}

const AppPreferencesContext = createContext<AppPreferencesContextValue | null>(null)

function isAppPreferences(value: unknown): value is AppPreferences {
  if (!value || typeof value !== 'object') return false
  const candidate = value as Record<string, unknown>
  return (
    (candidate.language === 'fr' || candidate.language === 'en')
    && (candidate.theme === 'system' || candidate.theme === 'light' || candidate.theme === 'dark')
    && (candidate.accent === 'rose' || candidate.accent === 'ocean' || candidate.accent === 'sage' || candidate.accent === 'amber')
  )
}

export function AppPreferencesProvider({ children }: PropsWithChildren) {
  const [preferences, setPreferences] = useState(defaultPreferences)
  const [ready, setReady] = useState(false)
  const [storageError, setStorageError] = useState('')
  const systemColorScheme = useColorScheme()
  const writeQueue = useRef<Promise<void>>(Promise.resolve())

  setRuntimeLanguage(preferences.language)
  setRuntimeTheme(preferences.theme, systemColorScheme, preferences.accent)

  useEffect(() => {
    let active = true
    AsyncStorage.getItem(STORAGE_KEY)
      .then((stored) => {
        if (!active || stored === null) return
        let parsed: unknown
        try {
          parsed = JSON.parse(stored)
        } catch (error) {
          console.error('Les préférences enregistrées sont illisibles.', error)
          setStorageError('Impossible de charger les préférences.')
          return
        }
        if (!isAppPreferences(parsed)) {
          console.error('Les préférences enregistrées contiennent des valeurs non prises en charge.')
          setStorageError('Impossible de charger les préférences.')
          return
        }
        setPreferences(parsed)
      })
      .catch((error: unknown) => {
        console.error('Impossible de charger les préférences de l’application.', error)
        if (active) setStorageError('Impossible de charger les préférences.')
      })
      .finally(() => {
        if (active) setReady(true)
      })

    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!ready) return
    let active = true
    const snapshot = JSON.stringify(preferences)
    writeQueue.current = writeQueue.current
      .then(() => AsyncStorage.setItem(STORAGE_KEY, snapshot))
      .then(() => {
        if (active) setStorageError('')
      })
      .catch((error: unknown) => {
        console.error('Impossible d’enregistrer les préférences de l’application.', error)
        if (active) setStorageError('Impossible d’enregistrer les préférences.')
      })
    return () => {
      active = false
    }
  }, [preferences, ready])

  const updatePreference = useCallback(
    <K extends keyof AppPreferences>(key: K, value: AppPreferences[K]) => {
      setPreferences((current) => ({ ...current, [key]: value }))
    },
    [],
  )
  const t = useCallback((text: string) => translate(text, preferences.language), [preferences.language])
  const value = useMemo(
    () => ({ preferences, ready, storageError, systemColorScheme, updatePreference, t }),
    [preferences, ready, storageError, systemColorScheme, t, updatePreference],
  )

  return <AppPreferencesContext.Provider value={value}>{children}</AppPreferencesContext.Provider>
}

export function useAppPreferences(): AppPreferencesContextValue {
  const context = useContext(AppPreferencesContext)
  if (!context) {
    throw new Error('useAppPreferences doit être utilisé dans AppPreferencesProvider.')
  }
  return context
}
