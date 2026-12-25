import { Text as NativeText, TextInput as NativeTextInput } from 'react-native'
import type { ReactNode } from 'react'
import type { TextInputProps, TextProps } from 'react-native'
import { useAppPreferences } from '../preferences/AppPreferencesContext'

function localizeChildren(children: ReactNode, translate: (text: string) => string): ReactNode {
  if (typeof children === 'string') return translate(children)
  if (Array.isArray(children)) {
    return children.map((child) => localizeChildren(child, translate))
  }
  return children
}

export function LocalizedText({ children, accessibilityLabel, ...props }: TextProps) {
  const { t } = useAppPreferences()
  return (
    <NativeText
      {...props}
      accessibilityLabel={accessibilityLabel ? t(accessibilityLabel) : accessibilityLabel}
    >
      {localizeChildren(children, t)}
    </NativeText>
  )
}

export function LocalizedTextInput({
  accessibilityLabel,
  accessibilityHint,
  placeholder,
  ...props
}: TextInputProps) {
  const { t } = useAppPreferences()
  return (
    <NativeTextInput
      {...props}
      accessibilityHint={accessibilityHint ? t(accessibilityHint) : accessibilityHint}
      accessibilityLabel={accessibilityLabel ? t(accessibilityLabel) : accessibilityLabel}
      placeholder={placeholder ? t(placeholder) : placeholder}
    />
  )
}
