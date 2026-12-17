import { ObjectId } from 'mongodb'

import { getDb } from '../config/db.js'
import cloudinary from '../config/cloudinary.js'
import uploadToCloudinary from '../services/cloudinaryUpload.js'
import createContentCard from '../models/ContentCard.js'

const COLLECTION = 'contentCards'

const VALID_CATEGORIES = [
  'letters',
  'wish-cards',
  'sorry-cards',
  'quranic-verses',
  'words-for-you',
]

let contentCardsIndexPromise = null

const getContentCollection = async () => {
  const collection = getDb().collection(COLLECTION)

  if (!contentCardsIndexPromise) {
    contentCardsIndexPromise = collection
      .createIndex({
        category: 1,
        isPublished: 1,
        createdAt: -1,
      })
      .catch((error) => {
        contentCardsIndexPromise = null
        throw error
      })
  }

  await contentCardsIndexPromise
  return collection
}

const isValidObjectId = (id) =>
  typeof id === 'string' && ObjectId.isValid(id)

const normalizeCategory = (category) =>
  typeof category === 'string'
    ? category.trim().toLowerCase()
    : ''

const parseIsPublished = (value) => {
  if (value === undefined || value === 'false' || value === false) {
    return false
  }

  if (value === 'true' || value === true) {
    return true
  }

  return null
}

const shuffle = (items) => {
  for (let index = items.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(Math.random() * (index + 1))
    ;[items[index], items[randomIndex]] = [
      items[randomIndex],
      items[index],
    ]
  }

  return items
}

const removeFromCloudinary = async (publicId) => {
  if (!publicId) {
    return
  }

  const result = await cloudinary.uploader.destroy(publicId, {
    resource_type: 'image',
    invalidate: true,
  })

  if (
    result.result !== 'ok' &&
    result.result !== 'not found'
  ) {
    throw new Error(
      `Cloudinary did not confirm image cleanup (${result.result || 'unknown result'})`
    )
  }
}

const getUploadedBy = (firebaseUser) => ({
  firebaseUid: firebaseUser.uid,
  email: firebaseUser.email || '',
})

const getPublishedContent = async (req, res, next) => {
  try {
    const category = normalizeCategory(req.params.category)

    if (!VALID_CATEGORIES.includes(category)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid content category',
      })
    }

    const collection = await getContentCollection()
    const items = await collection
      .find({
        category,
        isPublished: true,
        isDeleting: { $ne: true },
      })
      .project({
        category: 1,
        imageUrl: 1,
        altText: 1,
      })
      .toArray()

    return res.status(200).json({
      success: true,
      category,
      count: items.length,
      data: shuffle(items),
    })
  } catch (error) {
    console.error('❌ Published content fetch failed:', error)
    next(error)
  }
}

const getAdminContent = async (req, res, next) => {
  try {
    const filter = {}

    if (req.query.category !== undefined) {
      const category = normalizeCategory(req.query.category)

      if (!VALID_CATEGORIES.includes(category)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid content category',
        })
      }

      filter.category = category
    }

    const collection = await getContentCollection()
    const items = await collection
      .find(filter)
      .sort({ createdAt: -1 })
      .toArray()

    return res.status(200).json({
      success: true,
      count: items.length,
      data: items,
    })
  } catch (error) {
    console.error('❌ Admin content fetch failed:', error)
    next(error)
  }
}

const createContent = async (req, res, next) => {
  let uploadedPublicId = null

  try {
    const category = normalizeCategory(req.body.category)
    const isPublished = parseIsPublished(req.body.isPublished)
    const altText =
      typeof req.body.altText === 'string'
        ? req.body.altText.trim()
        : ''

    if (!VALID_CATEGORIES.includes(category)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid content category',
      })
    }

    if (isPublished === null) {
      return res.status(400).json({
        success: false,
        message: 'isPublished must be true or false',
      })
    }

    if (altText.length > 250) {
      return res.status(400).json({
        success: false,
        message: 'Alt text cannot exceed 250 characters',
      })
    }

    const uploadResult = await uploadToCloudinary(
      req.file.buffer,
      'image'
    )
    uploadedPublicId = uploadResult.public_id

    if (!uploadResult.secure_url || !uploadedPublicId) {
      throw new Error('Cloudinary did not return the uploaded image details')
    }

    const document = createContentCard({
      category,
      imageUrl: uploadResult.secure_url,
      publicId: uploadedPublicId,
      altText,
      isPublished,
      uploadedBy: getUploadedBy(req.firebaseUser),
    })

    const collection = await getContentCollection()
    const result = await collection.insertOne(document)

    return res.status(201).json({
      success: true,
      message: 'Content image uploaded successfully',
      data: {
        ...document,
        _id: result.insertedId,
      },
    })
  } catch (error) {
    if (uploadedPublicId) {
      try {
        await removeFromCloudinary(uploadedPublicId)
      } catch (cleanupError) {
        console.error(
          '❌ Failed to clean up an incomplete content upload:',
          cleanupError
        )
      }
    }

    console.error('❌ Content upload failed:', error)
    next(error)
  }
}

const updatePublication = async (req, res, next) => {
  try {
    const { id } = req.params
    const isPublished = parseIsPublished(req.body.isPublished)

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid content ID',
      })
    }

    if (isPublished === null || req.body.isPublished === undefined) {
      return res.status(400).json({
        success: false,
        message: 'isPublished must be true or false',
      })
    }

    const collection = await getContentCollection()
    const result = await collection.updateOne(
      {
        _id: new ObjectId(id),
        isDeleting: { $ne: true },
      },
      {
        $set: {
          isPublished,
          updatedAt: new Date(),
        },
      }
    )

    if (!result.matchedCount) {
      return res.status(404).json({
        success: false,
        message: 'Content image not found',
      })
    }

    const data = await collection.findOne({
      _id: new ObjectId(id),
    })

    return res.status(200).json({
      success: true,
      message: isPublished ? 'Content published' : 'Content unpublished',
      data,
    })
  } catch (error) {
    console.error('❌ Publication update failed:', error)
    next(error)
  }
}

const replaceImage = async (req, res, next) => {
  let newPublicId = null

  try {
    const { id } = req.params

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid content ID',
      })
    }

    const collection = await getContentCollection()
    const existing = await collection.findOne({
      _id: new ObjectId(id),
      isDeleting: { $ne: true },
    })

    if (!existing) {
      return res.status(404).json({
        success: false,
        message: 'Content image not found',
      })
    }

    const uploadResult = await uploadToCloudinary(
      req.file.buffer,
      'image'
    )
    newPublicId = uploadResult.public_id

    if (!uploadResult.secure_url || !newPublicId) {
      throw new Error('Cloudinary did not return the replacement image details')
    }

    const update = {
      $set: {
        imageUrl: uploadResult.secure_url,
        publicId: newPublicId,
        updatedAt: new Date(),
      },
    }

    if (existing.publicId) {
      update.$addToSet = {
        pendingCleanupPublicIds: existing.publicId,
      }
    }

    const result = await collection.updateOne(
      {
        _id: new ObjectId(id),
        isDeleting: { $ne: true },
        publicId: existing.publicId,
      },
      update
    )

    if (!result.matchedCount) {
      await removeFromCloudinary(newPublicId)
      newPublicId = null
      return res.status(409).json({
        success: false,
        message: 'Content changed during replacement; please try again',
      })
    }

    newPublicId = null
    let cleanupWarning = ''

    if (existing.publicId) {
      try {
        await removeFromCloudinary(existing.publicId)
        await collection.updateOne(
          { _id: new ObjectId(id) },
          {
            $pull: {
              pendingCleanupPublicIds: existing.publicId,
            },
          }
        )
      } catch (cleanupError) {
        cleanupWarning =
          'The new image is active, but the previous Cloudinary image needs cleanup.'
        console.error(
          '❌ Previous image cleanup pending:',
          cleanupError
        )
      }
    }

    const data = await collection.findOne({
      _id: new ObjectId(id),
    })

    return res.status(200).json({
      success: true,
      message: cleanupWarning || 'Content image replaced successfully',
      warning: cleanupWarning || undefined,
      data,
    })
  } catch (error) {
    if (newPublicId) {
      try {
        await removeFromCloudinary(newPublicId)
      } catch (cleanupError) {
        console.error(
          '❌ Failed to clean up an incomplete replacement:',
          cleanupError
        )
      }
    }

    console.error('❌ Content image replacement failed:', error)
    next(error)
  }
}

const retryImageCleanup = async (req, res, next) => {
  try {
    const { id } = req.params

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid content ID',
      })
    }

    const collection = await getContentCollection()
    const card = await collection.findOne({
      _id: new ObjectId(id),
      isDeleting: { $ne: true },
    })

    if (!card) {
      return res.status(404).json({
        success: false,
        message: 'Content image not found',
      })
    }

    const pendingIds = card.pendingCleanupPublicIds || []
    const failedIds = []

    for (const publicId of pendingIds) {
      try {
        await removeFromCloudinary(publicId)
        await collection.updateOne(
          { _id: new ObjectId(id) },
          {
            $pull: {
              pendingCleanupPublicIds: publicId,
            },
          }
        )
      } catch (error) {
        failedIds.push(publicId)
        console.error(
          '❌ Retried Cloudinary cleanup failed:',
          error
        )
      }
    }

    if (failedIds.length) {
      return res.status(502).json({
        success: false,
        message: 'Some previous images could not be cleaned up',
        failedCount: failedIds.length,
      })
    }

    return res.status(200).json({
      success: true,
      message: 'Pending Cloudinary cleanup completed',
    })
  } catch (error) {
    console.error('❌ Content cleanup retry failed:', error)
    next(error)
  }
}

const deleteContent = async (req, res, next) => {
  try {
    const { id } = req.params

    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid content ID',
      })
    }

    const collection = await getContentCollection()
    const objectId = new ObjectId(id)
    const card = await collection.findOne({ _id: objectId })

    if (!card) {
      return res.status(404).json({
        success: false,
        message: 'Content image not found',
      })
    }

    await collection.updateOne(
      { _id: objectId },
      {
        $set: {
          isDeleting: true,
          updatedAt: new Date(),
        },
      }
    )

    const publicIds = [
      ...(card.pendingCleanupPublicIds || []),
      card.publicId,
    ].filter(Boolean)

    try {
      for (const publicId of new Set(publicIds)) {
        await removeFromCloudinary(publicId)
      }
    } catch (cloudinaryError) {
      console.error(
        '❌ Cloudinary cleanup failed; content record retained:',
        cloudinaryError
      )

      return res.status(502).json({
        success: false,
        message:
          'Cloudinary cleanup failed. The content record was retained; retry deletion later.',
      })
    }

    const result = await collection.deleteOne({
      _id: objectId,
      isDeleting: true,
    })

    if (!result.deletedCount) {
      return res.status(500).json({
        success: false,
        message:
          'Cloudinary cleanup completed, but the database record remains hidden for safe retry.',
      })
    }

    return res.status(200).json({
      success: true,
      message: 'Content image deleted successfully',
    })
  } catch (error) {
    console.error('❌ Content deletion failed:', error)
    next(error)
  }
}

export {
  getPublishedContent,
  getAdminContent,
  createContent,
  updatePublication,
  replaceImage,
  retryImageCleanup,
  deleteContent,
}
