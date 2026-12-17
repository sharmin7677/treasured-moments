import { getIdToken } from 'firebase/auth'

const API_URL = 'https://treasured-moments.vercel.app'

const getAuthHeaders = async (user) => {
  if (!user) {
    throw new Error('User is not authenticated')
  }

  const token = await getIdToken(user, true)

  return {
    Authorization: `Bearer ${token}`,
  }
}

const handleResponse = async (response) => {
  let data = {}

  try {
    data = await response.json()
  } catch {
    data = {}
  }

  if (!response.ok) {
    const error = new Error(
      data.message || 'Content request failed'
    )
    error.status = response.status
    throw error
  }

  return data
}

const getPublishedContent = async (user, category) => {
  const headers = await getAuthHeaders(user)
  const response = await fetch(
    `${API_URL}/api/content-cards/published/${encodeURIComponent(category)}`,
    {
      method: 'GET',
      headers,
    }
  )

  return handleResponse(response)
}

const getAdminContent = async (user, category = '') => {
  const headers = await getAuthHeaders(user)
  const params = category
    ? `?category=${encodeURIComponent(category)}`
    : ''
  const response = await fetch(
    `${API_URL}/api/content-cards/admin${params}`,
    {
      method: 'GET',
      headers,
    }
  )

  return handleResponse(response)
}

const createContent = async (
  user,
  { file, category, altText, isPublished }
) => {
  if (!file) {
    throw new Error('Please select an image')
  }

  const headers = await getAuthHeaders(user)
  const formData = new FormData()
  formData.append('image', file)
  formData.append('category', category)
  formData.append('isPublished', String(isPublished))

  if (altText.trim()) {
    formData.append('altText', altText.trim())
  }

  const response = await fetch(
    `${API_URL}/api/content-cards`,
    {
      method: 'POST',
      headers,
      body: formData,
    }
  )

  return handleResponse(response)
}

const setPublication = async (user, id, isPublished) => {
  const headers = {
    ...(await getAuthHeaders(user)),
    'Content-Type': 'application/json',
  }
  const response = await fetch(
    `${API_URL}/api/content-cards/${encodeURIComponent(id)}/publication`,
    {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ isPublished }),
    }
  )

  return handleResponse(response)
}

const replaceImage = async (user, id, file) => {
  if (!file) {
    throw new Error('Please select a replacement image')
  }

  const headers = await getAuthHeaders(user)
  const formData = new FormData()
  formData.append('image', file)
  const response = await fetch(
    `${API_URL}/api/content-cards/${encodeURIComponent(id)}/image`,
    {
      method: 'PUT',
      headers,
      body: formData,
    }
  )

  return handleResponse(response)
}

const retryCleanup = async (user, id) => {
  const headers = await getAuthHeaders(user)
  const response = await fetch(
    `${API_URL}/api/content-cards/${encodeURIComponent(id)}/retry-cleanup`,
    {
      method: 'POST',
      headers,
    }
  )

  return handleResponse(response)
}

const deleteContent = async (user, id) => {
  const headers = await getAuthHeaders(user)
  const response = await fetch(
    `${API_URL}/api/content-cards/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
      headers,
    }
  )

  return handleResponse(response)
}

export {
  createContent,
  deleteContent,
  getAdminContent,
  getPublishedContent,
  replaceImage,
  retryCleanup,
  setPublication,
}
