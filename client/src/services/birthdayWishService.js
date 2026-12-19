import { getIdToken } from 'firebase/auth'

const API_URL =
  import.meta.env.VITE_API_URL || 'https://treasured-moments.vercel.app'

const getHeaders = async (user, includeJson = false) => {
  if (!user) {
    throw new Error('You must be signed in to access the birthday wish.')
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
        'The birthday wish API route is not available on the configured server (HTTP 404). Deploy the current backend to enable Birthday Wish Manager.',
      )
    }

    throw new Error(
      `The birthday wish service returned a non-JSON response (HTTP ${response.status}). Check the configured API URL.`,
    )
  }

  if (!response.ok) {
    throw new Error(data?.message || 'The birthday wish request failed.')
  }

  return data
}

const getBirthdayWish = async (user, signal) => {
  const response = await fetch(`${API_URL}/api/birthday-wish`, {
    headers: await getHeaders(user),
    signal,
  })

  return handleResponse(response)
}

const getAdminBirthdayWish = async (user, signal) => {
  const response = await fetch(`${API_URL}/api/birthday-wish/admin`, {
    headers: await getHeaders(user),
    signal,
  })

  return handleResponse(response)
}

const createBirthdayWish = async (user, message) => {
  const response = await fetch(`${API_URL}/api/birthday-wish/admin`, {
    method: 'POST',
    headers: await getHeaders(user, true),
    body: JSON.stringify({ message }),
  })

  return handleResponse(response)
}

const updateBirthdayWish = async (user, message) => {
  const response = await fetch(`${API_URL}/api/birthday-wish/admin`, {
    method: 'PUT',
    headers: await getHeaders(user, true),
    body: JSON.stringify({ message }),
  })

  return handleResponse(response)
}

export {
  createBirthdayWish,
  getAdminBirthdayWish,
  getBirthdayWish,
  updateBirthdayWish,
}
