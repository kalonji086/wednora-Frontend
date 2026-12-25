import { useState } from 'react'
import {
  Keyboard,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native'
import { LocalizedText as Text } from './LocalizedText'
import { Ionicons } from '@expo/vector-icons'
import { getRuntimeLocale } from '../i18n'
import { colors, createThemedStyles } from '../theme'

const weekDays = ['Lu', 'Ma', 'Me', 'Je', 'Ve', 'Sa', 'Di']
const minuteChoices = Array.from({ length: 12 }, (_value, index) => index * 5)

export function DatePickerField({
  value,
  onChange,
  placeholder = 'Choisir une date',
  minimumDate,
}: {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  minimumDate?: string
}) {
  const [visible, setVisible] = useState(false)
  const [visibleMonth, setVisibleMonth] = useState(startOfMonth(parseDate(value) ?? new Date()))

  const year = visibleMonth.getFullYear()
  const month = visibleMonth.getMonth()
  const leadingDays = (new Date(year, month, 1).getDay() + 6) % 7
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const selectedDate = parseDate(value)

  const open = () => {
    Keyboard.dismiss()
    setVisibleMonth(startOfMonth(parseDate(value) ?? new Date()))
    setVisible(true)
  }

  const moveMonth = (amount: number) => {
    setVisibleMonth((current) => new Date(current.getFullYear(), current.getMonth() + amount, 1))
  }

  return (
    <>
      <Pressable
        accessibilityLabel={value ? formatDate(value) : placeholder}
        accessibilityRole="button"
        onPress={open}
        style={styles.field}
      >
        <Ionicons name="calendar-outline" size={19} color={colors.primary} />
        <Text numberOfLines={1} style={[styles.fieldText, !selectedDate && styles.placeholder]}>
          {selectedDate ? formatDate(value) : placeholder}
        </Text>
        <Ionicons name="chevron-down" size={17} color={colors.outline} />
      </Pressable>

      <Modal
        animationType="slide"
        onRequestClose={() => setVisible(false)}
        transparent
        visible={visible}
      >
        <View style={styles.modalRoot}>
          <Pressable accessibilityLabel="Fermer le calendrier" onPress={() => setVisible(false)} style={styles.backdrop} />
          <View style={styles.sheet}>
            <View style={styles.handle} />
            <View style={styles.sheetTitleRow}>
              <View style={styles.sheetTitleCopy}>
                <Text style={styles.sheetEyebrow}>SÉLECTION DE DATE</Text>
                <Text style={styles.sheetTitle}>Choisir un jour</Text>
              </View>
              <Pressable accessibilityLabel="Fermer" accessibilityRole="button" onPress={() => setVisible(false)} style={styles.closeButton}>
                <Ionicons name="close" size={20} color={colors.muted} />
              </Pressable>
            </View>

            <View style={styles.monthRow}>
              <Pressable accessibilityLabel="Mois précédent" accessibilityRole="button" onPress={() => moveMonth(-1)} style={styles.monthButton}>
                <Ionicons name="chevron-back" size={19} color={colors.primary} />
              </Pressable>
              <Text style={styles.monthLabel}>
                {visibleMonth.toLocaleDateString(getRuntimeLocale(), { month: 'long', year: 'numeric' })}
              </Text>
              <Pressable accessibilityLabel="Mois suivant" accessibilityRole="button" onPress={() => moveMonth(1)} style={styles.monthButton}>
                <Ionicons name="chevron-forward" size={19} color={colors.primary} />
              </Pressable>
            </View>

            <View style={styles.calendarGrid}>
              {weekDays.map((day, index) => (
                <Text key={`${day}-${index}`} style={styles.weekDay}>{day}</Text>
              ))}
              {Array.from({ length: leadingDays + daysInMonth }, (_value, index) => {
                if (index < leadingDays) return <View key={`empty-${index}`} style={styles.dayCell} />

                const day = index - leadingDays + 1
                const date = new Date(year, month, day)
                const dateValue = formatDateInput(date)
                const disabled = Boolean(minimumDate && dateValue < minimumDate)
                const selected = dateValue === value
                return (
                  <Pressable
                    key={dateValue}
                    accessibilityLabel={formatDate(dateValue)}
                    accessibilityRole="button"
                    accessibilityState={{ selected, disabled }}
                    disabled={disabled}
                    onPress={() => {
                      onChange(dateValue)
                      setVisible(false)
                    }}
                    style={[styles.dayCell, selected && styles.selectedDay, disabled && styles.disabledDay]}
                  >
                    <Text style={[styles.dayText, selected && styles.selectedDayText, disabled && styles.disabledDayText]}>
                      {day}
                    </Text>
                  </Pressable>
                )
              })}
            </View>
          </View>
        </View>
      </Modal>
    </>
  )
}

export function TimePickerField({
  value,
  onChange,
  placeholder = 'Choisir une heure',
}: {
  value: string
  onChange: (value: string) => void
  placeholder?: string
}) {
  const [visible, setVisible] = useState(false)
  const [hour, setHour] = useState(9)
  const [minute, setMinute] = useState(0)
  const selectedTime = parseTime(value)

  const open = () => {
    const current = parseTime(value)
    setHour(current?.hour ?? 9)
    setMinute(current?.minute ?? 0)
    Keyboard.dismiss()
    setVisible(true)
  }

  const hourChoices = Array.from({ length: 24 }, (_value, index) => index)
  const selectedMinuteChoices = minuteChoices.includes(minute)
    ? minuteChoices
    : [...minuteChoices, minute].sort((a, b) => a - b)

  return (
    <>
      <Pressable
        accessibilityLabel={selectedTime ? `Heure ${formatTime(selectedTime.hour, selectedTime.minute)}` : placeholder}
        accessibilityRole="button"
        onPress={open}
        style={styles.field}
      >
        <Ionicons name="time-outline" size={19} color={colors.primary} />
        <Text style={[styles.fieldText, !selectedTime && styles.placeholder]}>
          {selectedTime ? formatTime(selectedTime.hour, selectedTime.minute) : placeholder}
        </Text>
        <Ionicons name="chevron-down" size={17} color={colors.outline} />
      </Pressable>

      <Modal
        animationType="slide"
        onRequestClose={() => setVisible(false)}
        transparent
        visible={visible}
      >
        <View style={styles.modalRoot}>
          <Pressable accessibilityLabel="Fermer le sélecteur d’heure" onPress={() => setVisible(false)} style={styles.backdrop} />
          <View style={styles.sheet}>
            <View style={styles.handle} />
            <View style={styles.sheetTitleRow}>
              <View style={styles.sheetTitleCopy}>
                <Text style={styles.sheetEyebrow}>SÉLECTION D’HEURE</Text>
                <Text style={styles.sheetTitle}>Choisir une heure</Text>
              </View>
              <Pressable accessibilityLabel="Fermer" accessibilityRole="button" onPress={() => setVisible(false)} style={styles.closeButton}>
                <Ionicons name="close" size={20} color={colors.muted} />
              </Pressable>
            </View>
            <Text style={styles.selectedTime}>{formatTime(hour, minute)}</Text>
            <View style={styles.timeColumns}>
              <TimeColumn
                label="HEURE"
                values={hourChoices}
                selected={hour}
                onSelect={setHour}
              />
              <TimeColumn
                label="MINUTES"
                values={selectedMinuteChoices}
                selected={minute}
                onSelect={setMinute}
              />
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                onChange(formatTime(hour, minute))
                setVisible(false)
              }}
              style={styles.confirmButton}
            >
              <Text style={styles.confirmButtonText}>Utiliser cette heure</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
  )
}

function TimeColumn({
  label,
  values,
  selected,
  onSelect,
}: {
  label: string
  values: number[]
  selected: number
  onSelect: (value: number) => void
}) {
  return (
    <View style={styles.timeColumn}>
      <Text style={styles.columnLabel}>{label}</Text>
      <ScrollView contentContainerStyle={styles.timeOptions} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} style={styles.timeScroll}>
        {values.map((value) => (
          <Pressable
            key={value}
            accessibilityRole="button"
            accessibilityState={{ selected: value === selected }}
            onPress={() => onSelect(value)}
            style={[styles.timeOption, value === selected && styles.timeOptionActive]}
          >
            <Text style={[styles.timeOptionText, value === selected && styles.timeOptionTextActive]}>
              {String(value).padStart(2, '0')}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  )
}

function startOfMonth(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1)
}

function parseDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return null

  const year = Number(match[1])
  const month = Number(match[2]) - 1
  const day = Number(match[3])
  const date = new Date(year, month, day)
  return date.getFullYear() === year && date.getMonth() === month && date.getDate() === day
    ? date
    : null
}

function formatDateInput(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function formatDate(value: string): string {
  const date = parseDate(value)
  if (!date) return value
  const formatted = date.toLocaleDateString(getRuntimeLocale(), {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
  return `${formatted.charAt(0).toLocaleUpperCase(getRuntimeLocale())}${formatted.slice(1)}`
}

function parseTime(value: string): { hour: number; minute: number } | null {
  const match = /^(\d{1,2})\s*(?::|h)\s*(\d{2})$/i.exec(value.trim())
  if (!match) return null

  const hour = Number(match[1])
  const minute = Number(match[2])
  return hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59
    ? { hour, minute }
    : null
}

function formatTime(hour: number, minute: number): string {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

const styles = createThemedStyles(() => StyleSheet.create({
  field: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.outlineSoft,
    backgroundColor: colors.white,
    paddingHorizontal: 14,
  },
  fieldText: {
    flex: 1,
    color: colors.ink,
    fontFamily: 'PlusJakartaSans_500Medium',
    fontSize: 13,
  },
  placeholder: { color: colors.outline },
  modalRoot: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(29, 27, 25, 0.42)' },
  sheet: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    backgroundColor: colors.background,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 28,
    gap: 16,
  },
  handle: { width: 42, height: 4, borderRadius: 2, alignSelf: 'center', backgroundColor: colors.outlineSoft },
  sheetTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  sheetTitleCopy: { gap: 3 },
  sheetEyebrow: { color: colors.primary, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 9, letterSpacing: 1.3 },
  sheetTitle: { color: colors.ink, fontFamily: 'PlayfairDisplay_600SemiBold', fontSize: 23 },
  closeButton: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 19, backgroundColor: colors.surfaceHigh },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  monthButton: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 21, backgroundColor: colors.surface },
  monthLabel: { color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 15, textTransform: 'capitalize' },
  calendarGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  weekDay: { width: '14.2857%', height: 34, textAlign: 'center', textAlignVertical: 'center', color: colors.muted, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 10 },
  dayCell: { width: '14.2857%', height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 21 },
  selectedDay: { backgroundColor: colors.primary },
  disabledDay: { opacity: 0.35 },
  dayText: { color: colors.ink, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 13 },
  selectedDayText: { color: colors.white, fontFamily: 'PlusJakartaSans_600SemiBold' },
  disabledDayText: { color: colors.outline },
  selectedTime: { color: colors.primary, fontFamily: 'PlayfairDisplay_600SemiBold', fontSize: 31, textAlign: 'center', marginTop: -4 },
  timeColumns: { flexDirection: 'row', gap: 14 },
  timeColumn: { flex: 1, gap: 7 },
  columnLabel: { color: colors.muted, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 9, letterSpacing: 1, textAlign: 'center' },
  timeScroll: { maxHeight: 180 },
  timeOptions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6 },
  timeOption: { width: 48, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 19, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.outlineSoft },
  timeOptionActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  timeOptionText: { color: colors.muted, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 12 },
  timeOptionTextActive: { color: colors.white, fontFamily: 'PlusJakartaSans_600SemiBold' },
  confirmButton: { minHeight: 50, alignItems: 'center', justifyContent: 'center', borderRadius: 25, backgroundColor: colors.primary },
  confirmButtonText: { color: colors.white, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 13 },
}));
