import { getIdToken } from 'firebase/auth'

const API_URL =
  import.meta.env.VITE_API_URL || 'https://treasured-moments.vercel.app'

const getHeaders = async (user, includeJson = false) => {
  if (!user) {
    throw new Error('You must be signed in to send or view wishes.')
  }

  return {
    Authorization: `Bearer ${await getIdToken(user)}`,
    ...(includeJson ? { 'Content-Type': 'application/json' } : {}),
  }
}

const handleResponse = async (response) => {
  const responseText = await response.text()
  let data = {}

  try {
    data = responseText ? JSON.parse(responseText) : {}
  } catch {
    if (response.status === 404) {
      throw new Error(
        'The received wishes API is not available on the configured server (HTTP 404). Deploy the latest backend to enable Received Wishes.',
      )
    }

    throw new Error(
      `The received wishes service returned a non-JSON response (HTTP ${response.status}). Check the configured API URL.`,
    )
  }

  if (!response.ok) {
    throw new Error(data?.message || 'The received wish request failed.')
  }

  return data
}

const submitReceivedWish = async (user, message) => {
  const response = await fetch(`${API_URL}/api/received-wishes`, {
    method: 'POST',
    headers: await getHeaders(user, true),
    body: JSON.stringify({ message }),
  })

  return handleResponse(response)
}

const getReceivedWishes = async (user, signal) => {
  const response = await fetch(`${API_URL}/api/received-wishes`, {
    headers: await getHeaders(user),
    signal,
  })

  return handleResponse(response)
}

const getUnreadReceivedWishCount = async (user, signal) => {
  const response = await fetch(
    `${API_URL}/api/received-wishes/unread-count`,
    {
      headers: await getHeaders(user),
      signal,
    },
  )

  return handleResponse(response)
}

const markReceivedWishRead = async (user, id) => {
  const response = await fetch(
    `${API_URL}/api/received-wishes/${encodeURIComponent(id)}/read`,
    {
      method: 'PUT',
      headers: await getHeaders(user),
    },
  )

  return handleResponse(response)
}

const deleteReceivedWish = async (user, id) => {
  const response = await fetch(
    `${API_URL}/api/received-wishes/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
      headers: await getHeaders(user),
    },
  )

  return handleResponse(response)
}

export {
  deleteReceivedWish,
  getReceivedWishes,
  getUnreadReceivedWishCount,
  markReceivedWishRead,
  submitReceivedWish,
}
