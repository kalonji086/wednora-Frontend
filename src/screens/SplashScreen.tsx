import { useEffect, useRef } from 'react'
import {
  Animated,
  Easing,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { StatusBar } from 'expo-status-bar'
import { LocalizedText as Text } from '../components/LocalizedText'
import { adminColors, createThemedStyles } from '../theme'

export default function SplashScreen({
  progress,
  message,
}: {
  progress: number
  message: string
}) {
  const pulse = useRef(new Animated.Value(0)).current
  const progressValue = useRef(new Animated.Value(0)).current
  const { width, height } = useWindowDimensions()

  useEffect(() => {
    const progressAnimation = Animated.timing(progressValue, {
      toValue: Math.min(1, Math.max(0, progress)),
      duration: 320,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    })
    progressAnimation.start()
    return () => progressAnimation.stop()
  }, [progress, progressValue])

  useEffect(() => {
    const logoAnimation = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 900,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 900,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    )

    logoAnimation.start()
    return () => logoAnimation.stop()
  }, [pulse])

  const progressWidth = progressValue.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 220],
  })
  const scale = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.96, 1.04],
  })
  const logoSize = Math.min(190, width * 0.52, height * 0.3)

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.container}>
      <StatusBar style="dark" />
      <View style={styles.brand}>
        <Animated.Image
          accessibilityLabel="Emblème Wednora"
          resizeMode="contain"
          source={require('../../assets/wednora-app-icon.png')}
          style={[styles.logo, { width: logoSize, height: logoSize, transform: [{ scale }] }]}
        />
        <Text style={styles.brandName}>Wednora</Text>
        <Text style={styles.tagline}>VOTRE MARIAGE, EN TOUTE SÉRÉNITÉ</Text>
      </View>
      <View style={styles.progressArea}>
        <View style={styles.progressTrack}>
          <Animated.View style={[styles.progressFill, { width: progressWidth }]} />
        </View>
        <View style={styles.progressCopy}>
          <Text numberOfLines={1} style={styles.progressLabel}>{message}</Text>
          <Text style={styles.progressPercent}>{Math.round(progress * 100)}%</Text>
        </View>
      </View>
    </SafeAreaView>
  )
}

const styles = createThemedStyles(() => StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFF8F3',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 24,
  },
  brand: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: {
    maxWidth: '100%',
    maxHeight: '100%',
  },
  tagline: {
    width: '100%',
    marginTop: 5,
    color: '#7A123E',
    fontSize: 9,
    letterSpacing: 1.2,
    textAlign: 'center',
  },
  brandName: {
    marginTop: 4,
    color: '#7A123E',
    fontFamily: 'serif',
    fontSize: 34,
    lineHeight: 42,
    textAlign: 'center',
  },
  progressArea: {
    alignItems: 'center',
    gap: 12,
    paddingBottom: 8,
  },
  progressTrack: {
    width: 220,
    height: 5,
    overflow: 'hidden',
    borderRadius: 4,
    backgroundColor: 'rgba(87,0,44,0.14)',
  },
  progressFill: {
    width: 76,
    height: 5,
    borderRadius: 4,
    backgroundColor: '#7A123E',
  },
  progressCopy: {
    width: 220,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  progressLabel: {
    flex: 1,
    color: adminColors.ink,
    fontSize: 11,
  },
  progressPercent: {
    marginLeft: 8,
    color: '#7A123E',
    fontSize: 11,
    fontWeight: '700',
  },
}));
