import { getIdToken } from 'firebase/auth'

// ============================================================
// API CONFIG
// ============================================================

const API_URL =
  import.meta.env.VITE_API_URL || 'https://treasured-moments.vercel.app'

// ============================================================
// GET AUTH TOKEN
//
// Centralized Firebase token handling.
// Every protected media request uses this helper.
// ============================================================

const getAuthHeaders = async (user) => {
  if (!user) {
    throw new Error('User is not authenticated')
  }

  const token = await getIdToken(user)

  return {
    Authorization: `Bearer ${token}`,
  }
}

// ============================================================
// HANDLE API RESPONSE
// ============================================================

const handleResponse = async (response) => {
  let data = {}

  try {
    data = await response.json()
  } catch {
    data = {}
  }

  if (!response.ok) {
    throw new Error(
      data.message ||
        'Something went wrong while communicating with the media server.'
    )
  }

  return data
}

// ============================================================
// GET ALL MEDIA
//
// GET /api/media
//
// Returns:
// - memory
// - quote
// - video
//
// Backend already sorts newest first.
// ============================================================

const getAllMedia = async (user) => {
  const headers = await getAuthHeaders(user)

  const response = await fetch(
    `${API_URL}/api/media`,
    {
      method: 'GET',
      headers,
    }
  )

  return handleResponse(response)
}

// ============================================================
// GET MEDIA BY RESOURCE TYPE
//
// GET /api/media/type/image
// GET /api/media/type/video
//
// resourceType:
// - image
// - video
//
// NOTE:
// image includes both memory and quote images.
// ============================================================

const getMediaByType = async (
  user,
  resourceType
) => {
  if (
    resourceType !== 'image' &&
    resourceType !== 'video'
  ) {
    throw new Error(
      'Resource type must be image or video.'
    )
  }

  const headers = await getAuthHeaders(user)

  const response = await fetch(
    `${API_URL}/api/media/type/${encodeURIComponent(
      resourceType
    )}`,
    {
      method: 'GET',
      headers,
    }
  )

  return handleResponse(response)
}

// ============================================================
// GET MEDIA BY MEDIA TYPE / CATEGORY
//
// GET /api/media/category/memory
// GET /api/media/category/quote
// GET /api/media/category/video
//
// This is the MAIN function we will use for:
//
// MemoryPreview
// Memory Page
// Quote Photo section
// Quote Photo Page
// Video section
// Video Page
// ============================================================

const getMediaByMediaType = async (
  user,
  mediaType,
  signal
) => {
  const allowedMediaTypes = [
    'memory',
    'quote',
    'video',
    'hero',
  ]

  const normalizedMediaType =
    typeof mediaType === 'string'
      ? mediaType.trim().toLowerCase()
      : ''

  if (
    !allowedMediaTypes.includes(
      normalizedMediaType
    )
  ) {
    throw new Error(
      'Media type must be memory, quote, video, or hero.'
    )
  }

  const headers = await getAuthHeaders(user)

  const response = await fetch(
    `${API_URL}/api/media/category/${encodeURIComponent(
      normalizedMediaType
    )}`,
    {
      method: 'GET',
      headers,
      signal,
    }
  )

  return handleResponse(response)
}

// ============================================================
// GET ALL MEMORIES
//
// Convenience helper.
//
// Internally uses:
// getMediaByMediaType(user, 'memory')
//
// Returns the backend response:
// {
//   success: true,
//   count: ...,
//   mediaType: 'memory',
//   data: [...]
// }
// ============================================================

const getMemories = async (user) => {
  return getMediaByMediaType(
    user,
    'memory'
  )
}

// ============================================================
// GET ALL QUOTE PHOTOS
//
// Convenience helper.
// ============================================================

const getQuotePhotos = async (user) => {
  return getMediaByMediaType(
    user,
    'quote'
  )
}

// ============================================================
// GET ALL VIDEOS
//
// Convenience helper.
// ============================================================

const getVideos = async (user, signal) => {
  return getMediaByMediaType(
    user,
    'video',
    signal,
  )
}

const getFeaturedVideo = async (user, signal) => {
  const headers = await getAuthHeaders(user)
  const response = await fetch(`${API_URL}/api/media/featured`, {
    headers,
    signal,
  })

  return handleResponse(response)
}

const saveFeaturedVideo = async (user, videoId) => {
  const response = await fetch(`${API_URL}/api/media/featured`, {
    method: 'PUT',
    headers: {
      ...(await getAuthHeaders(user)),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ videoId }),
  })

  return handleResponse(response)
}

// ============================================================
// UPLOAD MEDIA
//
// POST /api/media/upload
//
// FormData should contain:
//
// media
// mediaType
// title
// description
//
// Admin authentication required.
// ============================================================

const uploadMedia = async (
  user,
  formData
) => {
  if (!formData) {
    throw new Error(
      'Media upload data is required.'
    )
  }

  const headers = await getAuthHeaders(user)

  // IMPORTANT:
  // Do NOT manually set Content-Type here.
  //
  // Browser automatically creates the correct
  // multipart/form-data boundary for FormData.
  const response = await fetch(
    `${API_URL}/api/media/upload`,
    {
      method: 'POST',
      headers,
      body: formData,
    }
  )

  return handleResponse(response)
}

const uploadToCloudinary = (
  signature,
  file,
  resourceType,
  onProgress,
) =>
  new Promise((resolve, reject) => {
    const formData = new FormData()
    formData.append('file', file)
    formData.append('api_key', signature.apiKey)
    formData.append('timestamp', String(signature.timestamp))
    formData.append('public_id', signature.publicId)
    formData.append('signature', signature.signature)
    if (signature.eager) {
      formData.append('eager', signature.eager)
    }

    const request = new XMLHttpRequest()
    request.open(
      'POST',
      `https://api.cloudinary.com/v1_1/${encodeURIComponent(signature.cloudName)}/${resourceType}/upload`,
    )

    request.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable) {
        onProgress?.({
          stage: 'uploading',
          progress: Math.round((event.loaded / event.total) * 100),
        })
      }
    })

    request.addEventListener('load', () => {
      let result

      try {
        result = JSON.parse(request.responseText)
      } catch {
        reject(new Error('Cloudinary returned an invalid upload response'))
        return
      }

      if (request.status < 200 || request.status >= 300) {
        reject(
          new Error(
            result?.error?.message || 'Cloudinary could not upload this media',
          ),
        )
        return
      }

      if (
        result?.public_id !== signature.publicId ||
        result?.resource_type !== resourceType
      ) {
        reject(new Error('Cloudinary returned an unexpected media asset'))
        return
      }

      resolve(result)
    })

    request.addEventListener('error', () => {
      reject(
        new Error(
          'Could not reach Cloudinary. Check your connection and try again.',
        ),
      )
    })

    request.addEventListener('abort', () => {
      reject(new Error('Video upload was cancelled'))
    })

    request.send(formData)
  })

const fetchUploadApi = async (url, options) => {
  try {
    return await fetch(url, options)
  } catch (error) {
    if (error?.name === 'AbortError') {
      throw error
    }

    throw new Error(
      'Could not reach the media API. Check the API URL and your connection.',
    )
  }
}

const uploadSignedMedia = async (
  user,
  file,
  {
    title,
    description,
    mediaType,
    sortOrder,
    onProgress,
  } = {},
) => {
  const resourceType = mediaType === 'video' ? 'video' : 'image'

  if (mediaType !== 'video' && mediaType !== 'hero') {
    throw new Error('Direct media uploads support videos and hero images only.')
  }

  if (!file) {
    throw new Error(
      mediaType === 'video'
        ? 'Please select a video.'
        : 'Please select a hero image.',
    )
  }

  if (mediaType === 'hero') {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      throw new Error('Hero image must be JPEG, PNG, or WebP.')
    }

    if (file.size > 5 * 1024 * 1024) {
      throw new Error('Hero image size cannot exceed 5 MB.')
    }
  }

  const signatureResponse = await fetchUploadApi(
    `${API_URL}/api/media/upload/signature`,
    {
      method: 'POST',
      headers: {
        ...(await getAuthHeaders(user)),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        size: file.size,
        mimeType: file.type,
        mediaType,
      }),
    },
  )
  const { data: signature } = await handleResponse(signatureResponse)

  onProgress?.({ stage: 'uploading', progress: 0 })
  await uploadToCloudinary(signature, file, resourceType, onProgress)

  onProgress?.({ stage: 'saving', progress: 100 })
  const completionResponse = await fetchUploadApi(
    `${API_URL}/api/media/upload/complete`,
    {
      method: 'POST',
      headers: {
        ...(await getAuthHeaders(user)),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        publicId: signature.publicId,
        title,
        description,
        mediaType,
        sortOrder,
      }),
    },
  )

  return handleResponse(completionResponse)
}

const uploadVideo = (user, file, options = {}) =>
  uploadSignedMedia(user, file, { ...options, mediaType: 'video' })

const uploadHeroImage = (user, file, options = {}) =>
  uploadSignedMedia(user, file, { ...options, mediaType: 'hero' })

// ============================================================
// UPDATE MEDIA
//
// PUT /api/media/:id
//
// Body:
// {
//   title,
//   description
// }
// ============================================================

const updateMedia = async (
  user,
  id,
  data
) => {
  if (!id) {
    throw new Error(
      'Media ID is required.'
    )
  }

  const headers = {
    ...(await getAuthHeaders(user)),
    'Content-Type': 'application/json',
  }

  const response = await fetch(
    `${API_URL}/api/media/${encodeURIComponent(
      id
    )}`,
    {
      method: 'PUT',
      headers,
      body: JSON.stringify({
        title:
          typeof data?.title === 'string'
            ? data.title
            : undefined,

        description:
          typeof data?.description === 'string'
            ? data.description
            : undefined,
      }),
    }
  )

  return handleResponse(response)
}

// ============================================================
// DELETE MEDIA
//
// DELETE /api/media/:id
//
// Admin authentication required.
// ============================================================

const deleteMedia = async (
  user,
  id
) => {
  if (!id) {
    throw new Error(
      'Media ID is required.'
    )
  }

  const headers = await getAuthHeaders(user)

  const response = await fetch(
    `${API_URL}/api/media/${encodeURIComponent(
      id
    )}`,
    {
      method: 'DELETE',
      headers,
    }
  )

  return handleResponse(response)
}

const reorderHeroSlides = async (user, slideIds) => {
  const headers = {
    ...(await getAuthHeaders(user)),
    'Content-Type': 'application/json',
  }

  const response = await fetch(
    `${API_URL}/api/media/hero/order`,
    {
      method: 'PUT',
      headers,
      body: JSON.stringify({ slideIds }),
    }
  )

  return handleResponse(response)
}

// ============================================================
// EXPORT
// ============================================================

export {
  getAllMedia,
  getMediaByType,
  getMediaByMediaType,

  getMemories,
  getQuotePhotos,
  getVideos,
  getFeaturedVideo,
  saveFeaturedVideo,

  uploadMedia,
  uploadVideo,
  uploadHeroImage,
  updateMedia,
  deleteMedia,
  reorderHeroSlides,
}

export default {
  getAllMedia,
  getMediaByType,
  getMediaByMediaType,

  getMemories,
  getQuotePhotos,
  getVideos,
  getFeaturedVideo,
  saveFeaturedVideo,

  uploadMedia,
  uploadVideo,
  uploadHeroImage,
  updateMedia,
  deleteMedia,
  reorderHeroSlides,
}