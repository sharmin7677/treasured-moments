import { getDb } from '../config/db.js'
import {
  BIRTHDAY_WISH_ID,
  createBirthdayWish,
  validateBirthdayWishMessage,
} from '../models/BirthdayWish.js'

const getWish = async () =>
  getDb().collection('birthdayWishes').findOne({
    _id: BIRTHDAY_WISH_ID,
  })

const toResponse = (wish) =>
  wish
    ? {
        message: wish.message,
        updatedAt: wish.updatedAt,
      }
    : null

const getPublishedBirthdayWish = async (req, res, next) => {
  try {
    return res.status(200).json({
      success: true,
      data: toResponse(await getWish()),
    })
  } catch (error) {
    console.error('Birthday wish fetch failed:', error)
    next(error)
  }
}

const getAdminBirthdayWish = async (req, res, next) => {
  try {
    return res.status(200).json({
      success: true,
      data: toResponse(await getWish()),
    })
  } catch (error) {
    console.error('Admin birthday wish fetch failed:', error)
    next(error)
  }
}

const createAdminBirthdayWish = async (req, res, next) => {
  const validated = validateBirthdayWishMessage(req.body?.message)

  if (validated.error) {
    return res.status(400).json({
      success: false,
      message: validated.error,
    })
  }

  try {
    await getDb()
      .collection('birthdayWishes')
      .insertOne(createBirthdayWish(validated.message))

    return res.status(201).json({
      success: true,
      message: 'Birthday wish saved',
      data: toResponse(await getWish()),
    })
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'A birthday wish already exists. Update it instead.',
      })
    }

    console.error('Birthday wish save failed:', error)
    next(error)
  }
}

const updateAdminBirthdayWish = async (req, res, next) => {
  const validated = validateBirthdayWishMessage(req.body?.message)

  if (validated.error) {
    return res.status(400).json({
      success: false,
      message: validated.error,
    })
  }

  try {
    const collection = getDb().collection('birthdayWishes')
    const result = await collection.updateOne(
      { _id: BIRTHDAY_WISH_ID },
      {
        $set: {
          message: validated.message,
          updatedAt: new Date(),
        },
      },
    )

    if (!result.matchedCount) {
      return res.status(404).json({
        success: false,
        message: 'No birthday wish exists yet. Save one first.',
      })
    }

    return res.status(200).json({
      success: true,
      message: 'Birthday wish updated',
      data: toResponse(await getWish()),
    })
  } catch (error) {
    console.error('Birthday wish update failed:', error)
    next(error)
  }
}

export {
  createAdminBirthdayWish,
  getAdminBirthdayWish,
  getPublishedBirthdayWish,
  updateAdminBirthdayWish,
}
