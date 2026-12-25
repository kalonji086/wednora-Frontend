import { StatusBar } from 'expo-status-bar'
import { useAppPreferences } from '../preferences/AppPreferencesContext'

export default function ThemeStatusBar() {
  const { preferences, systemColorScheme } = useAppPreferences()
  const dark = preferences.theme === 'dark'
    || (preferences.theme === 'system' && systemColorScheme === 'dark')
  return <StatusBar style={dark ? 'light' : 'dark'} />
}
