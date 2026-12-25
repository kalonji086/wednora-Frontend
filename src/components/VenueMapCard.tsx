import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Linking, Pressable, StyleSheet, View } from 'react-native'
import { LocalizedText as Text } from './LocalizedText'
import * as Location from 'expo-location'
import WebView from 'react-native-webview'
import { Ionicons } from '@expo/vector-icons'
import { colors, createThemedStyles } from '../theme'

type Coordinates = { latitude: number; longitude: number }

export default function VenueMapCard({
  venue,
  address,
  latitude,
  longitude,
}: {
  venue: string
  address: string
  latitude: number | null
  longitude: number | null
}) {
  const mapRef = useRef<WebView<object> | null>(null)
  const locationSubscription = useRef<Location.LocationSubscription | null>(null)
  const [position, setPosition] = useState<Coordinates | null>(null)
  const [mapReady, setMapReady] = useState(false)
  const [tracking, setTracking] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const destination = latitude !== null && longitude !== null
    ? { latitude, longitude }
    : null
  const locationLabel = [venue, address].filter(Boolean).join(' · ')

  useEffect(() => () => {
    locationSubscription.current?.remove()
  }, [])

  useEffect(() => {
    if (!mapReady || !position) return
    mapRef.current?.injectJavaScript(
      `window.updateGuestPosition(${position.latitude},${position.longitude});true;`,
    )
  }, [mapReady, position])

  const locate = async () => {
    if (!destination) {
      setError('Les coordonnées de ce lieu ne sont pas encore disponibles.')
      return
    }
    setLoading(true)
    setError('')
    try {
      const permission = await Location.requestForegroundPermissionsAsync()
      if (permission.status !== 'granted') {
        setError('Autorisez la position pour afficher votre emplacement sur la carte.')
        return
      }
      const current = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      })
      setPosition({
        latitude: current.coords.latitude,
        longitude: current.coords.longitude,
      })
      locationSubscription.current?.remove()
      locationSubscription.current = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.Balanced,
          timeInterval: 10_000,
          distanceInterval: 15,
        },
        (update) => setPosition({
          latitude: update.coords.latitude,
          longitude: update.coords.longitude,
        }),
      )
      setTracking(true)
    } catch (locationError) {
      setError(locationError instanceof Error
        ? `Position indisponible : ${locationError.message}`
        : 'La position GPS est indisponible.')
    } finally {
      setLoading(false)
    }
  }

  const stopTracking = () => {
    locationSubscription.current?.remove()
    locationSubscription.current = null
    setTracking(false)
    setPosition(null)
    mapRef.current?.injectJavaScript('window.clearGuestPosition();true;')
  }

  const html = destination ? mapHtml(destination) : ''
  const directionsUrl = destination && position
    ? `https://www.openstreetmap.org/directions?engine=fossgis_osrm_car&route=${position.latitude}%2C${position.longitude}%3B${destination.latitude}%2C${destination.longitude}`
    : destination
      ? `https://www.openstreetmap.org/?mlat=${destination.latitude}&mlon=${destination.longitude}#map=15/${destination.latitude}/${destination.longitude}`
      : ''

  return (
    <View style={styles.card}>
      <View style={styles.heading}>
        <Ionicons name="location-outline" size={20} color={colors.sage} />
        <Text style={styles.title}>Lieu du mariage</Text>
      </View>
      {locationLabel ? <Text style={styles.address}>{locationLabel}</Text> : null}
      {destination ? (
        <>
          <View style={styles.map}>
            <WebView<object>
              ref={mapRef}
              originWhitelist={['*']}
              javaScriptEnabled
              source={{ html }}
              onLoadEnd={() => setMapReady(true)}
            />
          </View>
          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              disabled={loading}
              onPress={() => void locate()}
              style={[styles.button, loading && styles.disabled]}
            >
              {loading ? <ActivityIndicator color={colors.white} size="small" /> : <Ionicons name="navigate-outline" size={17} color={colors.white} />}
              <Text style={styles.buttonText}>{tracking ? 'Actualiser ma position' : 'Me localiser'}</Text>
            </Pressable>
            {tracking ? (
              <Pressable accessibilityRole="button" onPress={stopTracking} style={styles.stopButton}>
                <Text style={styles.stopText}>Arrêter</Text>
              </Pressable>
            ) : null}
            <Text accessibilityRole="link" style={styles.attribution}>© OpenStreetMap contributors</Text>
          </View>
          <Text style={styles.privacy}>
            Votre position est utilisée uniquement sur cet appareil et n’est pas partagée avec les mariés.
          </Text>
          {directionsUrl ? (
            <Pressable
              accessibilityRole="link"
              onPress={() => void Linking.openURL(directionsUrl)}
              style={styles.directions}
            >
              <Text style={styles.directionText}>Ouvrir l’itinéraire OpenStreetMap</Text>
            </Pressable>
          ) : null}
        </>
      ) : (
        <Text style={styles.muted}>La carte sera disponible lorsque les coordonnées du lieu auront été trouvées.</Text>
      )}
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    </View>
  )
}

function mapHtml(destination: Coordinates): string {
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1"><link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"><style>html,body,#map{height:100%;margin:0}body{font-family:system-ui}</style></head><body><div id="map"></div><script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script><script>const destination=[${destination.latitude},${destination.longitude}];const map=L.map('map',{zoomControl:false}).setView(destination,14);L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'&copy; OpenStreetMap contributors'}).addTo(map);L.marker(destination).addTo(map).bindPopup('Lieu du mariage');let guestMarker=null;let routeLine=null;window.updateGuestPosition=(lat,lon)=>{const point=[lat,lon];if(!guestMarker)guestMarker=L.circleMarker(point,{radius:8,color:'#fff',weight:3,fillColor:'#2563eb',fillOpacity:1}).addTo(map).bindPopup('Votre position');else guestMarker.setLatLng(point);if(!routeLine)routeLine=L.polyline([point,destination],{color:'#A24B38',weight:4,opacity:.8}).addTo(map);else routeLine.setLatLngs([point,destination]);map.fitBounds([point,destination],{padding:[24,24]});};window.clearGuestPosition=()=>{if(guestMarker){map.removeLayer(guestMarker);guestMarker=null;}if(routeLine){map.removeLayer(routeLine);routeLine=null;}map.setView(destination,14);};</script></body></html>`
}

const styles = createThemedStyles(() => StyleSheet.create({
  card: { backgroundColor: colors.white, borderRadius: 18, borderWidth: 1, borderColor: colors.outlineSoft, padding: 14, gap: 10 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { color: colors.ink, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 15 },
  address: { color: colors.ink, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 12, lineHeight: 18 },
  map: { height: 245, borderRadius: 14, overflow: 'hidden', backgroundColor: colors.surfaceHigh },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  button: { minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderRadius: 20, backgroundColor: colors.primary, paddingHorizontal: 13 },
  buttonText: { color: colors.white, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 11 },
  disabled: { opacity: 0.6 },
  stopButton: { minHeight: 38, justifyContent: 'center', paddingHorizontal: 10 },
  stopText: { color: colors.primary, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 11 },
  attribution: { color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 9 },
  privacy: { color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 10, lineHeight: 15 },
  directions: { alignSelf: 'flex-start' },
  directionText: { color: colors.primary, fontFamily: 'PlusJakartaSans_600SemiBold', fontSize: 11, textDecorationLine: 'underline' },
  muted: { color: colors.muted, fontFamily: 'PlusJakartaSans_400Regular', fontSize: 11, lineHeight: 16 },
  error: { color: '#A22F22', backgroundColor: '#FCE8E5', borderRadius: 10, padding: 9, fontFamily: 'PlusJakartaSans_500Medium', fontSize: 10 },
}));
