import { randomUUID } from 'node:crypto'
import { ObjectId } from 'mongodb'

import uploadToCloudinary from '../services/cloudinaryUpload.js'
import { getDb } from '../config/db.js'
import cloudinary from '../config/cloudinary.js'
import createMediaDocument from '../models/Media.js'

// ============================================================
// FILE SIZE LIMITS
// ============================================================

const MAX_IMAGE_SIZE = 10 * 1024 * 1024 // 10 MB
const MAX_VIDEO_SIZE = 100 * 1024 * 1024 // 100 MB
const VIDEO_UPLOAD_PUBLIC_ID_PREFIX = 'vault-videos/'
const HERO_UPLOAD_PUBLIC_ID_PREFIX = 'vault-hero/'

const MAX_HERO_IMAGE_SIZE = 5 * 1024 * 1024 // 5 MB
const ALLOWED_HERO_IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
]
const HERO_STANDARD_WIDTH = 1050
const HERO_STANDARD_HEIGHT = 1100
const HERO_EAGER_TRANSFORMATION =
  'c_fill,g_auto,w_1050,h_1100,q_auto'
const HERO_DELIVERY_TRANSFORMATION = {
  width: HERO_STANDARD_WIDTH,
  height: HERO_STANDARD_HEIGHT,
  crop: 'fill',
  gravity: 'auto',
  fetch_format: 'auto',
  quality: 'auto',
}

const getHeroImageUrl = ({ public_id: publicId, version }) =>
  cloudinary.url(publicId, {
    secure: true,
    version,
    transformation: HERO_DELIVERY_TRANSFORMATION,
  })

// ============================================================
// VALID MEDIA TYPES
// ============================================================
//
// memory → Normal memory images
// photo  → Dedicated Photos collection
// quote  → Quote images
// video  → Videos
//
// ============================================================

const VALID_MEDIA_TYPES = [
  'memory',
  'photo',
  'quote',
  'video',
  'hero',
]

const getVideoMediaFilter = () => ({
  $or: [
    { mediaType: 'video' },
    { resourceType: 'video' },
  ],
})

// ============================================================
// HELPER
// VALIDATE OBJECT ID
// ============================================================

const isValidObjectId = (id) => {
  return (
    typeof id === 'string' &&
    ObjectId.isValid(id)
  )
}

// ============================================================
// HELPER
// NORMALIZE MEDIA TYPE
// ============================================================

const normalizeMediaType = (value) => {
  if (typeof value !== 'string') {
    return ''
  }

  return value.trim().toLowerCase()
}

// ============================================================
// HELPER
// DELETE MEDIA FROM CLOUDINARY
// ============================================================

const deleteFromCloudinary = async ({
  publicId,
  resourceType,
}) => {
  if (!publicId) {
    return null
  }

  try {
    const result =
      await cloudinary.uploader.destroy(
        publicId,
        {
          resource_type:
            resourceType === 'video'
              ? 'video'
              : 'image',

          invalidate: true,
        }
      )

    return result
  } catch (error) {
    console.error(
      '❌ Cloudinary delete error:',
      error
    )

    throw error
  }
}

// ============================================================
// HELPER
// REMOVE DUPLICATE MEDIA
// ============================================================
//
// This protects frontend sections from showing the same
// uploaded Cloudinary file more than once.
//
// Priority:
// 1. publicId
// 2. url
// 3. MongoDB _id
//
// ============================================================

const removeDuplicateMedia = (
  media = []
) => {
  const seen = new Set()

  return media.filter((item) => {
    const uniqueKey =
      item.publicId ||
      item.url ||
      item._id?.toString()

    if (!uniqueKey) {
      return true
    }

    if (seen.has(uniqueKey)) {
      return false
    }

    seen.add(uniqueKey)

    return true
  })
}

// ============================================================
// UPLOAD MEDIA
// POST /api/media/upload
//
// ADMIN ONLY
//
// FormData:
// - media
// - mediaType
// - title
// - description
//
// mediaType:
// - memory
// - photo
// - quote
// - video
// ============================================================

const uploadMedia = async (
  req,
  res,
  next
) => {
  let uploadedCloudinaryPublicId = null
  let uploadedCloudinaryResourceType = null

  try {
    // ========================================================
    // CHECK FILE
    // ========================================================

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message:
          'No image or video uploaded',
      })
    }

    // ========================================================
    // DETERMINE RESOURCE TYPE
    // ========================================================

    const resourceType =
      req.file.mimetype?.startsWith(
        'video/'
      )
        ? 'video'
        : 'image'

    const isHeroImage =
      resourceType === 'image' &&
      normalizeMediaType(
        req.body.mediaType
      ) === 'hero'

    if (
      isHeroImage &&
      req.file.size > MAX_HERO_IMAGE_SIZE
    ) {
      return res.status(400).json({
        success: false,
        message:
          'Hero image size cannot exceed 5 MB',
      })
    }

    if (
      isHeroImage &&
      !ALLOWED_HERO_IMAGE_TYPES.includes(
        req.file.mimetype
      )
    ) {
      return res.status(400).json({
        success: false,
        message:
          'Hero image must be JPEG, PNG, or WebP',
      })
    }

    // ========================================================
    // CHECK FILE SIZE
    // ========================================================

    if (
      resourceType === 'image' &&
      req.file.size > MAX_IMAGE_SIZE
    ) {
      return res.status(400).json({
        success: false,
        message:
          'Image size cannot exceed 10 MB',
      })
    }

    if (
      resourceType === 'video' &&
      req.file.size > MAX_VIDEO_SIZE
    ) {
      return res.status(400).json({
        success: false,
        message:
          'Video size cannot exceed 100 MB',
      })
    }

    // ========================================================
    // GET MEDIA TYPE
    // ========================================================

    let mediaType =
      normalizeMediaType(
        req.body.mediaType
      )

    // ========================================================
    // DEFAULT MEDIA TYPE
    // ========================================================

    if (!mediaType) {
      mediaType =
        resourceType === 'video'
          ? 'video'
          : 'memory'
    }

    // ========================================================
    // VALID MEDIA TYPE
    // ========================================================

    if (
      !VALID_MEDIA_TYPES.includes(
        mediaType
      )
    ) {
      return res.status(400).json({
        success: false,
        message:
          'Invalid mediaType. Use memory, photo, quote, video, or hero',
      })
    }

    // ========================================================
    // VIDEO MUST BE VIDEO CATEGORY
    // ========================================================

    if (
      resourceType === 'video' &&
      mediaType !== 'video'
    ) {
      return res.status(400).json({
        success: false,
        message:
          'Video upload must have mediaType set to video',
      })
    }

    // ========================================================
    // IMAGE CATEGORY VALIDATION
    // ========================================================

    if (
      resourceType === 'image' &&
      ![
        'memory',
        'photo',
        'quote',
        'hero',
      ].includes(mediaType)
    ) {
      return res.status(400).json({
        success: false,
        message:
          'Image mediaType must be memory, photo, quote or hero',
      })
    }

    // ========================================================
    // TITLE
    // ========================================================

    const title =
      typeof req.body.title === 'string'
        ? req.body.title.trim()
        : ''

    // ========================================================
    // DESCRIPTION
    // ========================================================

    const description =
      typeof req.body.description === 'string'
        ? req.body.description.trim()
        : ''

    const sortOrder =
      req.body.sortOrder === undefined
        ? undefined
        : Number(req.body.sortOrder)

    if (
      mediaType === 'hero' &&
      (!Number.isInteger(sortOrder) || sortOrder < 0)
    ) {
      return res.status(400).json({
        success: false,
        message: 'Hero slide sortOrder must be a non-negative integer',
      })
    }

    // ========================================================
    // TITLE REQUIRED
    // ========================================================

    if (!title) {
      return res.status(400).json({
        success: false,
        message:
          'Media title is required',
      })
    }

    // ========================================================
    // UPLOADER INFORMATION
    // ========================================================

    const firebaseUser =
      req.firebaseUser

    const uploadedBy = firebaseUser
      ? {
          firebaseUid:
            firebaseUser.uid,

          email:
            firebaseUser.email || '',

          displayName:
            firebaseUser.name ||
            firebaseUser.displayName ||
            '',
        }
      : null

    // ========================================================
    // UPLOAD TO CLOUDINARY
    // ========================================================

    const heroUploadOptions =
      isHeroImage
        ? {
            eager: HERO_EAGER_TRANSFORMATION,
          }
        : {}

    const result =
      await uploadToCloudinary(
        req.file.buffer,
        resourceType,
        heroUploadOptions
      )

    uploadedCloudinaryPublicId =
      result.public_id

    uploadedCloudinaryResourceType =
      result.resource_type ||
      resourceType

    // ========================================================
    // SAFETY CHECK
    //
    // Prevent the same Cloudinary file from being stored
    // multiple times.
    // ========================================================

    const db = getDb()

    const existingMedia =
      await db
        .collection('media')
        .findOne({
          publicId:
            result.public_id,
        })

    if (existingMedia) {
      // ------------------------------------------------------
      // Uploaded file already exists.
      //
      // Delete the newly uploaded duplicate from Cloudinary.
      // ------------------------------------------------------

      try {
        await deleteFromCloudinary({
          publicId:
            result.public_id,

          resourceType:
            result.resource_type ||
            resourceType,
        })
      } catch (cleanupError) {
        console.error(
          '❌ Failed to cleanup duplicate Cloudinary file:',
          cleanupError
        )
      }

      return res.status(409).json({
        success: false,
        message:
          'This media file already exists.',
        data: existingMedia,
      })
    }

    // ========================================================
    // CREATE MEDIA DOCUMENT
    // ========================================================

    const mediaDocument =
      createMediaDocument({
        title,
        description,
        mediaType,
        sortOrder,

        url: isHeroImage
          ? getHeroImageUrl(result)
          : result.secure_url,

        publicId:
          result.public_id,

        resourceType:
          result.resource_type ||
          resourceType,

        uploadedBy,
      })

    // ========================================================
    // SAVE TO MONGODB
    // ========================================================

    const insertResult =
      await db
        .collection('media')
        .insertOne(
          mediaDocument
        )

    // ========================================================
    // RESPONSE MESSAGE
    // ========================================================

    let successMessage =
      'Memory uploaded successfully'

    if (
      mediaType === 'photo'
    ) {
      successMessage =
        'Photo uploaded successfully'
    }

    if (
      mediaType === 'quote'
    ) {
      successMessage =
        'Quote image uploaded successfully'
    }

    if (
      mediaType === 'video'
    ) {
      successMessage =
        'Video uploaded successfully'
    }

    if (mediaType === 'hero') {
      successMessage = 'Hero slide uploaded successfully'
    }

    // ========================================================
    // RESPONSE
    // ========================================================

    return res.status(201).json({
      success: true,

      message:
        successMessage,

      data: {
        _id:
          insertResult.insertedId,

        title:
          mediaDocument.title,

        description:
          mediaDocument.description,

        mediaType:
          mediaDocument.mediaType,

        sortOrder:
          mediaDocument.sortOrder,

        url:
          mediaDocument.url,

        publicId:
          mediaDocument.publicId,

        resourceType:
          mediaDocument.resourceType,

        uploadedBy:
          mediaDocument.uploadedBy,

        createdAt:
          mediaDocument.createdAt,

        updatedAt:
          mediaDocument.updatedAt,
      },
    })
  } catch (error) {
    console.error(
      '❌ Media upload error:',
      error
    )

    // ========================================================
    // CLEANUP CLOUDINARY IF MONGODB SAVE FAILS
    // ========================================================

    if (
      uploadedCloudinaryPublicId
    ) {
      try {
        await deleteFromCloudinary({
          publicId:
            uploadedCloudinaryPublicId,

          resourceType:
            uploadedCloudinaryResourceType,
        })
      } catch (cleanupError) {
        console.error(
          '❌ Failed to cleanup Cloudinary upload:',
          cleanupError
        )
      }
    }

    next(error)
  }
}

const createMediaUploadSignature = async (req, res, next) => {
  const { size, mimeType, mediaType } = req.body || {}
  const isVideo = mediaType === 'video'
  const isHeroImage = mediaType === 'hero'
  const maxSize = isVideo ? MAX_VIDEO_SIZE : MAX_HERO_IMAGE_SIZE

  if (!isVideo && !isHeroImage) {
    return res.status(400).json({
      success: false,
      message: 'Direct uploads are only available for videos and hero images',
    })
  }

  if (!Number.isInteger(size) || size <= 0 || size > maxSize) {
    return res.status(413).json({
      success: false,
      message: isVideo
        ? 'Video size cannot exceed 100 MB'
        : 'Hero image size cannot exceed 5 MB',
    })
  }

  if (
    isVideo &&
    (typeof mimeType !== 'string' ||
      !mimeType.toLowerCase().startsWith('video/'))
  ) {
    return res.status(400).json({
      success: false,
      message: 'Please select a video file',
    })
  }

  if (isHeroImage && !ALLOWED_HERO_IMAGE_TYPES.includes(mimeType)) {
    return res.status(400).json({
      success: false,
      message: 'Hero image must be JPEG, PNG, or WebP',
    })
  }

  try {
    const timestamp = Math.floor(Date.now() / 1000)
    const publicId = `${
      isVideo
        ? VIDEO_UPLOAD_PUBLIC_ID_PREFIX
        : HERO_UPLOAD_PUBLIC_ID_PREFIX
    }${randomUUID()}`
    const paramsToSign = { public_id: publicId, timestamp }
    if (isHeroImage) {
      paramsToSign.eager = HERO_EAGER_TRANSFORMATION
    }
    const config = cloudinary.config()

    return res.status(200).json({
      success: true,
      data: {
        cloudName: config.cloud_name,
        apiKey: config.api_key,
        timestamp,
        publicId,
        ...(isHeroImage
          ? { eager: HERO_EAGER_TRANSFORMATION }
          : {}),
        signature: cloudinary.utils.api_sign_request(
          paramsToSign,
          config.api_secret,
        ),
      },
    })
  } catch (error) {
    next(error)
  }
}

const completeMediaUpload = async (req, res, next) => {
  let uploadedCloudinaryPublicId = null
  let uploadedCloudinaryResourceType = null
  let shouldCleanupAsset = false

  try {
    const {
      publicId,
      title,
      description = '',
      mediaType,
      sortOrder,
    } = req.body || {}
    const isVideo = mediaType === 'video'
    const isHeroImage = mediaType === 'hero'
    const resourceType = isVideo ? 'video' : 'image'
    const maxSize = isVideo ? MAX_VIDEO_SIZE : MAX_HERO_IMAGE_SIZE
    const publicIdPrefix = isVideo
      ? VIDEO_UPLOAD_PUBLIC_ID_PREFIX
      : HERO_UPLOAD_PUBLIC_ID_PREFIX

    if (
      (!isVideo && !isHeroImage) ||
      typeof publicId !== 'string' ||
      !new RegExp(`^${publicIdPrefix}[0-9a-f-]{36}$`, 'i').test(publicId)
    ) {
      return res.status(400).json({
        success: false,
        message: 'Media upload reference is invalid',
      })
    }

    if (
      typeof title !== 'string' ||
      !title.trim() ||
      title.trim().length > 150
    ) {
      return res.status(400).json({
        success: false,
        message: 'Media title is required and cannot exceed 150 characters',
      })
    }

    if (
      typeof description !== 'string' ||
      description.length > 1000
    ) {
      return res.status(400).json({
        success: false,
        message: 'Media description cannot exceed 1000 characters',
      })
    }

    if (
      isHeroImage &&
      (!Number.isInteger(sortOrder) || sortOrder < 0)
    ) {
      return res.status(400).json({
        success: false,
        message: 'Hero slide sortOrder must be a non-negative integer',
      })
    }

    const db = getDb()
    const existingMedia = await db.collection('media').findOne({
      publicId,
    })

    if (existingMedia) {
      if (existingMedia.mediaType !== mediaType) {
        return res.status(409).json({
          success: false,
          message: 'This upload reference is already in use',
        })
      }

      return res.status(200).json({
        success: true,
        message:
          mediaType === 'video'
            ? 'Video uploaded successfully'
            : 'Hero slide uploaded successfully',
        data: existingMedia,
      })
    }

    let resource

    try {
      resource = await cloudinary.api.resource(publicId, {
        resource_type: resourceType,
      })
    } catch (error) {
      if (error.http_code === 404) {
        return res.status(404).json({
          success: false,
          message: 'The uploaded media could not be found in Cloudinary',
        })
      }

      throw error
    }

    if (
      resource.public_id !== publicId ||
      resource.resource_type !== resourceType ||
      typeof resource.secure_url !== 'string' ||
      !resource.secure_url.startsWith('https://') ||
      !Number.isInteger(resource.bytes)
    ) {
      return res.status(400).json({
        success: false,
        message: 'Cloudinary did not return a valid media asset',
      })
    }

    uploadedCloudinaryPublicId = publicId
    uploadedCloudinaryResourceType = resourceType
    shouldCleanupAsset = true

    if (
      isHeroImage &&
      !['jpg', 'jpeg', 'png', 'webp'].includes(
        String(resource.format).toLowerCase(),
      )
    ) {
      try {
        await deleteFromCloudinary({ publicId, resourceType })
        shouldCleanupAsset = false
      } catch (cleanupError) {
        console.error(
          'Failed to remove an unsupported hero image from Cloudinary:',
          cleanupError,
        )
      }

      return res.status(400).json({
        success: false,
        message: 'Hero image must be JPEG, PNG, or WebP',
      })
    }

    if (resource.bytes > maxSize) {
      try {
        await deleteFromCloudinary({
          publicId,
          resourceType,
        })
        shouldCleanupAsset = false
      } catch (cleanupError) {
        console.error(
          'Failed to remove an oversized media asset from Cloudinary:',
          cleanupError,
        )
      }

      return res.status(413).json({
        success: false,
        message: isVideo
          ? 'Video size cannot exceed 100 MB'
          : 'Hero image size cannot exceed 5 MB',
      })
    }

    const firebaseUser = req.firebaseUser
    const mediaDocument = createMediaDocument({
      title: title.trim(),
      description: description.trim(),
      mediaType,
      url: isHeroImage
        ? getHeroImageUrl(resource)
        : resource.secure_url,
      publicId,
      resourceType,
      sortOrder,
      uploadedBy: firebaseUser
        ? {
            firebaseUid: firebaseUser.uid,
            email: firebaseUser.email || '',
            displayName:
              firebaseUser.name ||
              firebaseUser.displayName ||
              '',
          }
        : null,
    })

    const insertResult = await db
      .collection('media')
      .insertOne(mediaDocument)

    shouldCleanupAsset = false

    return res.status(201).json({
      success: true,
      message: isVideo
        ? 'Video uploaded successfully'
        : 'Hero slide uploaded successfully',
      data: {
        _id: insertResult.insertedId,
        ...mediaDocument,
      },
    })
  } catch (error) {
    if (uploadedCloudinaryPublicId && shouldCleanupAsset) {
      let confirmedUnreferenced = false

      try {
        const savedMedia = await getDb()
          .collection('media')
          .findOne({ publicId: uploadedCloudinaryPublicId })
        confirmedUnreferenced = !savedMedia
      } catch (verificationError) {
        console.error(
          'Could not verify whether the media record was saved; leaving the Cloudinary asset in place:',
          verificationError,
        )
      }

      if (confirmedUnreferenced) {
        try {
          await deleteFromCloudinary({
            publicId: uploadedCloudinaryPublicId,
            resourceType: uploadedCloudinaryResourceType,
          })
        } catch (cleanupError) {
          console.error(
            'Failed to cleanup a media asset after its record could not be saved:',
            cleanupError,
          )
        }
      }
    }

    next(error)
  }
}

// ============================================================
// GET ALL MEDIA
// GET /api/media
//
// Returns:
// - memory
// - photo
// - quote
// - video
//
// Newest first.
// ============================================================

const getAllMedia = async (
  req,
  res,
  next
) => {
  try {
    const db = getDb()

    const media =
      await db
        .collection('media')
        .find({})
        .sort({
          createdAt: -1,
        })
        .toArray()

    const uniqueMedia =
      removeDuplicateMedia(
        media
      )

    return res.status(200).json({
      success: true,

      count:
        uniqueMedia.length,

      data:
        uniqueMedia,
    })
  } catch (error) {
    console.error(
      '❌ Failed to fetch media:',
      error
    )

    next(error)
  }
}

// ============================================================
// GET MEDIA BY RESOURCE TYPE
//
// GET /api/media/type/image
// GET /api/media/type/video
//
// IMPORTANT:
//
// /type/image returns:
// - memory
// - photo
// - quote
//
// So category-specific sections should use:
//
// /api/media/category/photo
// /api/media/category/memory
// /api/media/category/quote
//
// ============================================================

const getMediaByType = async (
  req,
  res,
  next
) => {
  try {
    const resourceType =
      normalizeMediaType(
        req.params.resourceType
      )

    // ========================================================
    // VALIDATE RESOURCE TYPE
    // ========================================================

    if (
      resourceType !== 'image' &&
      resourceType !== 'video'
    ) {
      return res.status(400).json({
        success: false,
        message:
          'Resource type must be image or video',
      })
    }

    // ========================================================
    // DATABASE
    // ========================================================

    const db = getDb()

    const media =
      await db
        .collection('media')
        .find({
          resourceType,
        })
        .sort({
          createdAt: -1,
        })
        .toArray()

    // ========================================================
    // REMOVE DUPLICATES
    // ========================================================

    const uniqueMedia =
      removeDuplicateMedia(
        media
      )

    // ========================================================
    // RESPONSE
    // ========================================================

    return res.status(200).json({
      success: true,

      count:
        uniqueMedia.length,

      resourceType,

      data:
        uniqueMedia,
    })
  } catch (error) {
    console.error(
      '❌ Failed to fetch media by resource type:',
      error
    )

    next(error)
  }
}

// ============================================================
// GET MEDIA BY MEDIA TYPE / CATEGORY
//
// GET /api/media/category/memory
// GET /api/media/category/photo
// GET /api/media/category/quote
// GET /api/media/category/video
// GET /api/media/category/hero
//
// IMPORTANT:
//
// Each category is completely independent.
//
// photo:
// ONLY mediaType = photo
//
// memory:
// ONLY mediaType = memory
//
// quote:
// ONLY mediaType = quote
//
// video:
// mediaType = video OR resourceType = video
//
// ============================================================

const getMediaByMediaType = async (
  req,
  res,
  next
) => {
  try {
    // ========================================================
    // NORMALIZE
    // ========================================================

    const mediaType =
      normalizeMediaType(
        req.params.mediaType
      )

    // ========================================================
    // VALIDATE
    // ========================================================

    if (
      !VALID_MEDIA_TYPES.includes(
        mediaType
      )
    ) {
      return res.status(400).json({
        success: false,
        message:
          'Media type must be memory, photo, quote, video, or hero',
      })
    }

    // ========================================================
    // DATABASE
    // ========================================================

    const db = getDb()

    // ========================================================
    // IMPORTANT:
    //
    // Exact category match.
    //
    // This prevents:
    //
    // photo → memory
    // photo → quote
    // memory → photo
    //
    // ========================================================

    const mediaFilter =
      mediaType === 'video'
        ? getVideoMediaFilter()
        : { mediaType }

    const media =
      await db
        .collection('media')
        .find(mediaFilter)
        .sort({
          ...(mediaType === 'hero'
            ? { sortOrder: 1, createdAt: 1 }
            : { createdAt: -1 }),
        })
        .toArray()

    // ========================================================
    // REMOVE DUPLICATES
    // ========================================================

    const uniqueMedia =
      removeDuplicateMedia(
        media
      )

    // ========================================================
    // RESPONSE
    // ========================================================

    return res.status(200).json({
      success: true,

      count:
        uniqueMedia.length,

      mediaType,

      data:
        uniqueMedia,
    })
  } catch (error) {
    console.error(
      '❌ Failed to fetch media by mediaType:',
      error
    )

    next(error)
  }
}

const FEATURED_VIDEO_SETTING_ID = 'featuredVideo'

const getFeaturedVideo = async (req, res, next) => {
  try {
    const db = getDb()
    const settings = await db
      .collection('siteSettings')
      .findOne({ _id: FEATURED_VIDEO_SETTING_ID })

    if (!settings?.mediaId) {
      return res.status(200).json({
        success: true,
        data: null,
      })
    }

    const video = await db.collection('media').findOne({
      _id: settings.mediaId,
      ...getVideoMediaFilter(),
    })

    if (!video) {
      await db.collection('siteSettings').updateOne(
        {
          _id: FEATURED_VIDEO_SETTING_ID,
          mediaId: settings.mediaId,
        },
        {
          $set: {
            mediaId: null,
            updatedAt: new Date(),
          },
        },
      )
    }

    return res.status(200).json({
      success: true,
      data: video || null,
    })
  } catch (error) {
    console.error('Featured video could not be loaded:', error)
    next(error)
  }
}

const setFeaturedVideo = async (req, res, next) => {
  try {
    const { videoId } = req.body || {}
    let video = null

    if (videoId !== null) {
      if (!isValidObjectId(videoId)) {
        return res.status(400).json({
          success: false,
          message: 'Select a valid uploaded video or clear the selection',
        })
      }

      video = await getDb().collection('media').findOne({
        _id: new ObjectId(videoId),
        ...getVideoMediaFilter(),
      })

      if (!video) {
        return res.status(404).json({
          success: false,
          message: 'The selected video was not found',
        })
      }
    }

    await getDb().collection('siteSettings').updateOne(
      { _id: FEATURED_VIDEO_SETTING_ID },
      {
        $set: {
          mediaId: video?._id || null,
          updatedAt: new Date(),
          updatedBy: req.firebaseUser?.uid || null,
        },
      },
      { upsert: true },
    )

    return res.status(200).json({
      success: true,
      message: video
        ? 'Featured video saved'
        : 'Featured video selection cleared',
      data: video,
    })
  } catch (error) {
    console.error('Featured video selection could not be saved:', error)
    next(error)
  }
}

const reorderHeroSlides = async (req, res, next) => {
  try {
    const slideIds = req.body?.slideIds

    if (
      !Array.isArray(slideIds) ||
      slideIds.length === 0 ||
      slideIds.some((id) => !isValidObjectId(id)) ||
      new Set(slideIds).size !== slideIds.length
    ) {
      return res.status(400).json({
        success: false,
        message: 'Provide a non-empty list of unique hero slide IDs',
      })
    }

    const objectIds = slideIds.map((id) => new ObjectId(id))
    const collection = getDb().collection('media')
    const matchingSlides = await collection
      .find({
        _id: { $in: objectIds },
        mediaType: 'hero',
      })
      .project({ _id: 1 })
      .toArray()

    if (matchingSlides.length !== slideIds.length) {
      return res.status(404).json({
        success: false,
        message: 'One or more hero slides were not found',
      })
    }

    await collection.bulkWrite(
      objectIds.map((id, sortOrder) => ({
        updateOne: {
          filter: { _id: id, mediaType: 'hero' },
          update: {
            $set: {
              sortOrder,
              updatedAt: new Date(),
            },
          },
        },
      })),
    )

    return res.status(200).json({
      success: true,
      message: 'Hero slide order updated',
    })
  } catch (error) {
    console.error('❌ Hero slide reorder failed:', error)
    next(error)
  }
}

// ============================================================
// UPDATE MEDIA
// PUT /api/media/:id
//
// ADMIN ONLY
//
// Can update:
// - title
// - description
//
// mediaType cannot be changed here.
// ============================================================

const updateMedia = async (
  req,
  res,
  next
) => {
  try {
    const {
      id,
    } = req.params

    // ========================================================
    // VALIDATE ID
    // ========================================================

    if (
      !isValidObjectId(id)
    ) {
      return res.status(400).json({
        success: false,
        message:
          'Invalid media ID',
      })
    }

    // ========================================================
    // GET TITLE
    // ========================================================

    const title =
      typeof req.body.title === 'string'
        ? req.body.title.trim()
        : undefined

    // ========================================================
    // GET DESCRIPTION
    // ========================================================

    const description =
      typeof req.body.description === 'string'
        ? req.body.description.trim()
        : undefined

    // ========================================================
    // NOTHING TO UPDATE
    // ========================================================

    if (
      title === undefined &&
      description === undefined
    ) {
      return res.status(400).json({
        success: false,
        message:
          'Nothing to update',
      })
    }

    // ========================================================
    // TITLE CANNOT BE EMPTY
    // ========================================================

    if (
      title !== undefined &&
      !title
    ) {
      return res.status(400).json({
        success: false,
        message:
          'Media title cannot be empty',
      })
    }

    // ========================================================
    // BUILD UPDATE
    // ========================================================

    const updateFields = {}

    if (
      title !== undefined
    ) {
      updateFields.title =
        title
    }

    if (
      description !== undefined
    ) {
      updateFields.description =
        description
    }

    updateFields.updatedAt =
      new Date()

    // ========================================================
    // DATABASE
    // ========================================================

    const db = getDb()

    const result =
      await db
        .collection('media')
        .findOneAndUpdate(
          {
            _id:
              new ObjectId(id),
          },

          {
            $set:
              updateFields,
          },

          {
            returnDocument:
              'after',
          }
        )

    // ========================================================
    // NOT FOUND
    // ========================================================

    if (!result) {
      return res.status(404).json({
        success: false,
        message:
          'Media not found',
      })
    }

    // ========================================================
    // RESPONSE
    // ========================================================

    return res.status(200).json({
      success: true,

      message:
        'Media updated successfully',

      data:
        result,
    })
  } catch (error) {
    console.error(
      '❌ Media update error:',
      error
    )

    next(error)
  }
}

// ============================================================
// DELETE MEDIA
// DELETE /api/media/:id
//
// ADMIN ONLY
//
// Deletes:
// 1. Cloudinary file
// 2. MongoDB document
// ============================================================

const deleteMedia = async (
  req,
  res,
  next
) => {
  try {
    const {
      id,
    } = req.params

    // ========================================================
    // VALIDATE ID
    // ========================================================

    if (
      !isValidObjectId(id)
    ) {
      return res.status(400).json({
        success: false,
        message:
          'Invalid media ID',
      })
    }

    const db = getDb()

    // ========================================================
    // FIND MEDIA
    // ========================================================

    const media =
      await db
        .collection('media')
        .findOne({
          _id:
            new ObjectId(id),
        })

    // ========================================================
    // MEDIA NOT FOUND
    // ========================================================

    if (!media) {
      return res.status(404).json({
        success: false,
        message:
          'Media not found',
      })
    }

    // ========================================================
    // DELETE CLOUDINARY FILE
    // ========================================================

    if (media.publicId) {
      try {
        await deleteFromCloudinary({
          publicId:
            media.publicId,

          resourceType:
            media.resourceType,
        })
      } catch (
        cloudinaryError
      ) {
        console.error(
          '❌ Cloudinary deletion failed:',
          cloudinaryError
        )

        return res.status(500).json({
          success: false,
          message:
            'Failed to delete media from Cloudinary. MongoDB record was not deleted.',
        })
      }
    }

    // ========================================================
    // DELETE MONGODB DOCUMENT
    // ========================================================

    const deleteResult =
      await db
        .collection('media')
        .deleteOne({
          _id:
            new ObjectId(id),
        })

    // ========================================================
    // DELETE FAILED
    // ========================================================

    if (
      deleteResult.deletedCount === 0
    ) {
      return res.status(500).json({
        success: false,
        message:
          'Cloudinary file was deleted, but MongoDB record could not be deleted.',
      })
    }

    // ========================================================
    // SUCCESS MESSAGE
    // ========================================================

    let successMessage =
      'Memory deleted successfully'

    if (
      media.mediaType === 'photo'
    ) {
      successMessage =
        'Photo deleted successfully'
    }

    if (
      media.mediaType === 'quote'
    ) {
      successMessage =
        'Quote image deleted successfully'
    }

    if (
      media.mediaType === 'video'
    ) {
      successMessage =
        'Video deleted successfully'
    }

    if (media.mediaType === 'hero') {
      successMessage = 'Hero slide deleted successfully'
    }

    // ========================================================
    // RESPONSE
    // ========================================================

    return res.status(200).json({
      success: true,

      message:
        successMessage,

      data: {
        _id:
          media._id,

        title:
          media.title,

        mediaType:
          media.mediaType,

        resourceType:
          media.resourceType,

        publicId:
          media.publicId,
      },
    })
  } catch (error) {
    console.error(
      '❌ Media delete error:',
      error
    )

    next(error)
  }
}

// ============================================================
// EXPORT
// ============================================================

export {
  uploadMedia,
  createMediaUploadSignature,
  completeMediaUpload,
  getAllMedia,
  getMediaByType,
  getMediaByMediaType,
  getFeaturedVideo,
  setFeaturedVideo,
  reorderHeroSlides,
  updateMedia,
  deleteMedia,
}