import { useState } from 'react'
import {
  ActivityIndicator,
  Pressable,
  Platform,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  StatusBar as NativeStatusBar,
  View,
} from 'react-native'
import { LocalizedText as Text, LocalizedTextInput as TextInput } from '../components/LocalizedText'
import ThemeStatusBar from '../components/ThemeStatusBar'
import { DatePickerField } from '../components/DateTimeFields'
import { colors, createThemedStyles } from '../theme'

export default function WeddingSetupScreen({
  onSubmit,
  onLogout,
  loading,
  error,
}: {
  onSubmit: (name: string, eventDate: string) => void;
  onLogout: () => void;
  loading: boolean;
  error: string;
}) {
  const [name, setName] = useState('')
  const [eventDate, setEventDate] = useState('')

  return (
    <SafeAreaView style={styles.safeArea}>
      <ThemeStatusBar />
      <ScrollView contentContainerStyle={styles.content} keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled">
        <View style={styles.topRow}>
          <Text style={styles.eyebrow}>VOTRE ESPACE MARIÉS</Text>
          <Pressable accessibilityRole="button" onPress={onLogout} style={styles.logout}>
            <Text style={styles.logoutText}>Déconnexion</Text>
          </Pressable>
        </View>
        <Text style={styles.title}>Créons votre événement</Text>
        <Text style={styles.description}>
          Ces informations personnalisent votre tableau de bord et votre faire-part.
        </Text>
        <Text style={styles.label}>Nom du mariage</Text>
        <TextInput
          onChangeText={setName}
          placeholder="Emma & Lucas"
          placeholderTextColor={colors.outline}
          style={styles.input}
          value={name}
        />
        <Text style={styles.label}>Date du mariage (facultatif)</Text>
        <DatePickerField onChange={setEventDate} value={eventDate} />
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        <Pressable
          accessibilityRole="button"
          disabled={loading || !name.trim()}
          onPress={() => onSubmit(name.trim(), eventDate.trim())}
          style={({ pressed }) => [
            styles.button,
            (pressed || loading) && styles.buttonPressed,
            !name.trim() && styles.buttonDisabled,
          ]}
        >
          {loading ? <ActivityIndicator color={colors.white} /> : null}
          <Text style={styles.buttonText}>Créer mon tableau de bord</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = createThemedStyles(() => StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
    paddingTop: Platform.OS === 'android' ? NativeStatusBar.currentHeight ?? 0 : 0,
  },
  content: { flexGrow: 1, width: '100%', maxWidth: 520, alignSelf: 'center', justifyContent: 'center', paddingHorizontal: 22, paddingTop: 24, paddingBottom: 32, gap: 14 },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  logout: { paddingHorizontal: 12, paddingVertical: 9, borderRadius: 18, backgroundColor: colors.surfaceHigh },
  logoutText: { color: colors.muted, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 11 },
  eyebrow: { color: colors.primary, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 10, letterSpacing: 1.7 },
  title: { color: colors.ink, fontFamily: 'PlayfairDisplay_600SemiBold', fontSize: 30 },
  description: { color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 13, lineHeight: 20, marginBottom: 8 },
  label: { color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 12 },
  input: { minHeight: 52, borderRadius: 16, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.outlineSoft, paddingHorizontal: 14, color: colors.ink, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 14 },
  error: { color: '#A22F22', fontFamily: 'PlusJakartaSans_500Medium', fontSize: 12 },
  button: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 26, backgroundColor: colors.primary, marginTop: 4 },
  buttonPressed: { opacity: 0.82 },
  buttonDisabled: { opacity: 0.45 },
  buttonText: { color: colors.white, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 13 },
}));
