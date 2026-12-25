export type ThemeMode = 'system' | 'light' | 'dark'
export type AccentColor = 'rose' | 'ocean' | 'sage' | 'amber'

type ColorTokens = {
  background: string
  surface: string
  surfaceHigh: string
  surfaceHighest: string
  white: string
  ink: string
  muted: string
  outline: string
  outlineSoft: string
  primary: string
  rose: string
  roseLight: string
  sage: string
  sageLight: string
}

const baseColors: ColorTokens = {
  background: '#FEF8F4',
  surface: '#F9F2EF',
  surfaceHigh: '#EDE7E3',
  surfaceHighest: '#E7E1DE',
  white: '#FFFFFF',
  ink: '#1D1B19',
  muted: '#53433E',
  outline: '#85736D',
  outlineSoft: '#D8C2BB',
  primary: '#8B4E39',
  rose: '#D48B72',
  roseLight: '#FFDBCF',
  sage: '#516352',
  sageLight: '#D1E5D0',
}

const baseAdminColors: ColorTokens = {
  background: '#EAEDED',
  surface: '#FFFFFF',
  surfaceHigh: '#F3F5F5',
  surfaceHighest: '#D5D9D9',
  white: '#FFFFFF',
  ink: '#172B3F',
  muted: '#52606D',
  outline: '#718096',
  outlineSoft: '#D5D9D9',
  primary: '#A85D00',
  rose: '#FF9900',
  roseLight: '#FFF3DF',
  sage: '#28714A',
  sageLight: '#E7F3EB',
}

const accentColors: Record<AccentColor, { primary: string; secondary: string; light: string }> = {
  rose: { primary: '#8B4E39', secondary: '#D48B72', light: '#FFDBCF' },
  ocean: { primary: '#27647A', secondary: '#5E9CB2', light: '#D9EEF4' },
  sage: { primary: '#486C50', secondary: '#7FA786', light: '#DFEEE1' },
  amber: { primary: '#A85D00', secondary: '#D89031', light: '#FFF0D7' },
}

const darkTokens = {
  background: '#171412',
  surface: '#241F1D',
  surfaceHigh: '#322B28',
  surfaceHighest: '#413732',
  ink: '#F7F1ED',
  muted: '#D1C2BA',
  outline: '#A8958B',
  outlineSoft: '#564842',
}

let activeMode: 'light' | 'dark' = 'light'
let activeAccent: AccentColor = 'rose'
let themeVersion = 0

function getTokens(base: ColorTokens, isAdmin: boolean): ColorTokens {
  const accent = accentColors[activeAccent]
  const primary = isAdmin && activeAccent === 'rose' ? base.primary : accent.primary
  const secondary = isAdmin && activeAccent === 'rose' ? base.rose : accent.secondary
  const light = isAdmin && activeAccent === 'rose' ? base.roseLight : accent.light
  if (activeMode === 'light') {
    return { ...base, primary, rose: secondary, roseLight: light }
  }
  return {
    ...base,
    ...darkTokens,
    primary,
    rose: secondary,
    roseLight: light,
    sage: activeAccent === 'sage' ? accent.primary : '#9CC8A3',
    sageLight: '#314A36',
  }
}

export function setRuntimeTheme(
  mode: ThemeMode,
  systemColorScheme: 'light' | 'dark' | null | undefined,
  accent: AccentColor,
): void {
  const nextMode = mode === 'system' ? systemColorScheme ?? 'light' : mode
  if (activeMode === nextMode && activeAccent === accent) return
  activeMode = nextMode
  activeAccent = accent
  themeVersion += 1
}

export function getRuntimeColorScheme(): 'light' | 'dark' {
  return activeMode
}

export function createThemedStyles<T extends object>(factory: () => T): T {
  let cachedVersion = -1
  let cachedStyles: T
  const currentStyles = () => {
    if (cachedVersion !== themeVersion) {
      const source = factory() as object
      const themed = Object.fromEntries(
        Object.entries(source).map(([name, style]) => [
          name,
          style && typeof style === 'object'
            ? Object.fromEntries(
                Object.entries(style).map(([property, value]) => [
                  property,
                  activeMode === 'dark' && property === 'backgroundColor' && value === '#FFFFFF'
                    ? darkTokens.surface
                    : value,
                ]),
              )
            : style,
        ]),
      ) as T
      cachedStyles = themed
      cachedVersion = themeVersion
    }
    return cachedStyles
  }
  return new Proxy({} as T, {
    get(_target, property) {
      return Reflect.get(currentStyles() as object, property)
    },
    ownKeys() {
      return Reflect.ownKeys(currentStyles() as object)
    },
    getOwnPropertyDescriptor(_target, property) {
      const descriptor = Object.getOwnPropertyDescriptor(currentStyles() as object, property)
      return descriptor ? { ...descriptor, configurable: true } : undefined
    },
  })
}

export const colors = new Proxy(baseColors, {
  get(_target, property: keyof typeof baseColors) {
    return getTokens(baseColors, false)[property]
  },
}) as ColorTokens

export const adminColors = new Proxy(baseAdminColors, {
  get(_target, property: keyof typeof baseAdminColors) {
    return getTokens(baseAdminColors, true)[property]
  },
}) as ColorTokens
