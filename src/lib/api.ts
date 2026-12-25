import { fetch as expoFetch } from 'expo/fetch'
import AsyncStorage from '@react-native-async-storage/async-storage'

type ApiOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  token?: string;
  body?: unknown;
};

export class ApiRequestError extends Error {
  constructor(
    message: string,
    readonly code: string | null = null,
    readonly retryAfterSeconds: number | null = null,
    readonly contactUrl: string | null = null,
  ) {
    super(message)
    this.name = 'ApiRequestError'
  }
}

const apiBaseUrl = process.env.EXPO_PUBLIC_API_URL?.replace(/\/+$/, '');
const deviceIdStorageKey = 'wednora.deviceId'
let deviceIdPromise: Promise<string> | null = null

function createDeviceId(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (character) => {
    const randomNibble = Math.floor(Math.random() * 16)
    const value = character === 'x' ? randomNibble : (randomNibble & 0x3) | 0x8
    return value.toString(16)
  })
}

async function getDeviceId(): Promise<string> {
  if (!deviceIdPromise) {
    deviceIdPromise = AsyncStorage.getItem(deviceIdStorageKey).then(async (storedDeviceId) => {
      if (storedDeviceId) return storedDeviceId
      const newDeviceId = createDeviceId()
      await AsyncStorage.setItem(deviceIdStorageKey, newDeviceId)
      return newDeviceId
    }).catch(() => {
      deviceIdPromise = null
      throw new ApiRequestError(
        'Impossible de préparer la sécurité de cet appareil. Fermez puis relancez l’application.',
        'device_setup_failed',
      )
    })
  }
  return deviceIdPromise
}

export async function apiRequest<T>(path: string, options: ApiOptions = {}): Promise<T> {
  if (!apiBaseUrl) {
    throw new ApiRequestError('Le service est momentanément indisponible. Contactez l’assistance.', 'service_unavailable')
  }

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-Wednora-Device-Id': await getDeviceId(),
  }
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'
  if (options.token) headers.Authorization = `Bearer ${options.token}`

  let response: Response
  try {
    response = await fetch(`${apiBaseUrl}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    })
  } catch {
    throw new ApiRequestError(
      'Connexion impossible au serveur. Vérifiez votre connexion Internet et réessayez.',
      'network_unavailable',
    )
  }

  let text: string
  try {
    text = await response.text()
  } catch {
    throw new ApiRequestError(
      'La réponse du serveur a été interrompue. Vérifiez votre connexion et réessayez.',
      'network_unavailable',
    )
  }
  let payload: unknown
  try {
    payload = text ? JSON.parse(text) : null
  } catch {
    throw new Error('Le serveur a renvoyé une réponse inattendue. Réessayez dans quelques instants.')
  }

  if (!response.ok) {
    const errorPayload = typeof payload === 'object' && payload !== null
      ? payload as Record<string, unknown>
      : {}
    const message = typeof errorPayload.message === 'string'
      ? errorPayload.message
      : `Erreur API (HTTP ${response.status}).`
    throw new ApiRequestError(
      message,
      typeof errorPayload.error === 'string' ? errorPayload.error : null,
      typeof errorPayload.retryAfterSeconds === 'number' ? errorPayload.retryAfterSeconds : null,
      typeof errorPayload.contactUrl === 'string' ? errorPayload.contactUrl : null,
    )
  }

  return payload as T
}

export async function apiUpload<T>(
  path: string,
  file: Blob,
  contentType: string,
  token: string,
  extraHeaders: Record<string, string> = {},
): Promise<T> {
  if (!apiBaseUrl) {
    throw new ApiRequestError('Le service est momentanément indisponible. Contactez l’assistance.', 'service_unavailable')
  }
  const deviceId = await getDeviceId()
  let response: Response
  try {
    response = await expoFetch(`${apiBaseUrl}${path}`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
        'Content-Type': contentType,
        'X-Wednora-Device-Id': deviceId,
        ...extraHeaders,
      },
      body: file,
    })
  } catch {
    throw new ApiRequestError(
      'Connexion impossible au serveur. Vérifiez votre connexion Internet et réessayez.',
      'network_unavailable',
    )
  }
  let text: string
  try {
    text = await response.text()
  } catch {
    throw new ApiRequestError(
      'La réponse du serveur a été interrompue. Vérifiez votre connexion et réessayez.',
      'network_unavailable',
    )
  }
  let payload: unknown
  try {
    payload = text ? JSON.parse(text) : null
  } catch {
    throw new Error('Le serveur a renvoyé une réponse inattendue. Réessayez dans quelques instants.')
  }
  if (!response.ok) {
    const errorPayload = typeof payload === 'object' && payload !== null
      ? payload as Record<string, unknown>
      : {}
    const message = typeof errorPayload.message === 'string'
      ? errorPayload.message
      : `Erreur API (HTTP ${response.status}).`
    throw new ApiRequestError(
      message,
      typeof errorPayload.error === 'string' ? errorPayload.error : null,
      typeof errorPayload.retryAfterSeconds === 'number' ? errorPayload.retryAfterSeconds : null,
      typeof errorPayload.contactUrl === 'string' ? errorPayload.contactUrl : null,
    )
  }
  return payload as T
}
