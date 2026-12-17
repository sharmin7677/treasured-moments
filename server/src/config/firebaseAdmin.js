import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { cert, getApps, initializeApp } from 'firebase-admin/app'

const REQUIRED_SERVICE_ACCOUNT_FIELDS = [
  'type',
  'project_id',
  'private_key_id',
  'private_key',
  'client_email',
  'client_id',
  'auth_uri',
  'token_uri',
  'auth_provider_x509_cert_url',
  'client_x509_cert_url',
]

const URL_FIELDS = [
  'auth_uri',
  'token_uri',
  'auth_provider_x509_cert_url',
  'client_x509_cert_url',
]

const normalizePrivateKey = (privateKey) =>
  privateKey
    .replace(/\\r\\n/g, '\n')
    .replace(/\\n/g, '\n')
    .replace(/\r\n/g, '\n')

const toFirebaseServiceAccount = (account) => {
  if (!account || typeof account !== 'object' || Array.isArray(account)) {
    throw new Error('Firebase service-account configuration is invalid')
  }

  const missingFields = REQUIRED_SERVICE_ACCOUNT_FIELDS.filter(
    (field) =>
      typeof account[field] !== 'string' ||
      account[field].trim().length === 0
  )

  if (
    account.type !== 'service_account' ||
    missingFields.length > 0
  ) {
    throw new Error(
      'Firebase service-account configuration is incomplete'
    )
  }

  try {
    for (const field of URL_FIELDS) {
      const url = new URL(account[field])
      if (url.protocol !== 'https:') {
        throw new Error()
      }
    }
  } catch {
    throw new Error(
      'Firebase service-account URLs must be valid HTTPS URLs'
    )
  }

  const privateKey = normalizePrivateKey(account.private_key)

  if (
    !privateKey.includes('-----BEGIN PRIVATE KEY-----') ||
    !privateKey.includes('-----END PRIVATE KEY-----')
  ) {
    throw new Error('Firebase service-account private key is invalid')
  }

  return {
    projectId: account.project_id,
    clientEmail: account.client_email,
    privateKey,
  }
}

const parseServiceAccountJson = (json) => {
  try {
    return toFirebaseServiceAccount(JSON.parse(json))
  } catch (error) {
    if (
      error.message ===
        'Firebase service-account configuration is invalid' ||
      error.message ===
        'Firebase service-account configuration is incomplete' ||
      error.message ===
        'Firebase service-account URLs must be valid HTTPS URLs' ||
      error.message ===
        'Firebase service-account private key is invalid'
    ) {
      throw error
    }

    throw new Error(
      'Firebase service-account JSON could not be parsed'
    )
  }
}

const loadServiceAccount = () => {
  const serviceAccountJson =
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim()

  if (serviceAccountJson) {
    return parseServiceAccountJson(serviceAccountJson)
  }

  const {
    FIREBASE_PROJECT_ID: projectId,
    FIREBASE_CLIENT_EMAIL: clientEmail,
    FIREBASE_PRIVATE_KEY: privateKey,
  } = process.env

  if (projectId && clientEmail && privateKey) {
    const normalizedPrivateKey = normalizePrivateKey(privateKey)

    if (
      !normalizedPrivateKey.includes('-----BEGIN PRIVATE KEY-----') ||
      !normalizedPrivateKey.includes('-----END PRIVATE KEY-----')
    ) {
      throw new Error('Firebase service-account private key is invalid')
    }

    return {
      projectId,
      clientEmail,
      privateKey: normalizedPrivateKey,
    }
  }

  const localServiceAccountPath = resolve(
    dirname(fileURLToPath(import.meta.url)),
    '../../firebase-service-account.json'
  )

  if (existsSync(localServiceAccountPath)) {
    let serviceAccountJsonFromFile

    try {
      serviceAccountJsonFromFile = readFileSync(
        localServiceAccountPath,
        'utf8'
      )
    } catch {
      throw new Error(
        'Local Firebase service-account file could not be read'
      )
    }

    return parseServiceAccountJson(serviceAccountJsonFromFile)
  }

  throw new Error(
    'Firebase Admin credentials are missing. Set FIREBASE_SERVICE_ACCOUNT_JSON or provide the ignored local service-account file.'
  )
}

const existingApps = getApps()

const firebaseAdmin =
  existingApps.length > 0
    ? existingApps[0]
    : initializeApp({
        credential: cert(loadServiceAccount()),
      })

export { firebaseAdmin }
