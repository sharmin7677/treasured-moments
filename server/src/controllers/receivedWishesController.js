import { ObjectId } from 'mongodb'

import { getDb } from '../config/db.js'
import {
  createReceivedWishDocument,
  toReceivedWishResponse,
  validateReceivedWishMessage,
} from '../models/ReceivedWish.js'

const getWishesCollection = () =>
  getDb().collection('receivedWishes')

// ============================================================
// SUBMIT A RECEIVED WISH
// POST /api/received-wishes
//
// Any authenticated friend can send a wish.
// ============================================================

export async function submitReceivedWish(req, res, next) {
  try {
    const { error, message } = validateReceivedWishMessage(
      req.body?.message,
    )

    if (error) {
      return res.status(400).json({
        status: 'error',
        message: error,
      })
    }

    const db = getDb()
    const wish = createReceivedWishDocument({
      message,
      firebaseUser: req.firebaseUser,
    })

    const result = await getWishesCollection().insertOne(wish)

    // Notify admin users, reusing the existing notifications collection.
    const admins = await db
      .collection('users')
      .find(
        {
          role: 'admin',
          firebaseUid: { $nin: [null, ''] },
        },
        {
          projection: {
            _id: 0,
            firebaseUid: 1,
          },
        },
      )
      .toArray()

    const now = new Date()

    if (admins.length) {
      await db.collection('notifications').insertMany(
        admins.map((admin) => ({
          firebaseUid: admin.firebaseUid,
          type: 'received_wish',
          title: 'New Wish Received 💌',
          message:
            'Your friend sent you a new birthday wish.',
          wishId: result.insertedId,
          read: false,
          createdAt: now,
        })),
      )
    }

    return res.status(201).json({
      success: true,
      status: 'ok',
      message: 'Your wish has been sent.',
      data: toReceivedWishResponse({
        ...wish,
        _id: result.insertedId,
      }),
    })
  } catch (error) {
    console.error('❌ Received wish submission failed:', error)
    next(error)
  }
}

// ============================================================
// GET ALL RECEIVED WISHES
// GET /api/received-wishes
//
// Admin only.
// ============================================================

export async function getReceivedWishes(req, res, next) {
  try {
    const wishes = await getWishesCollection()
      .find({})
      .sort({ createdAt: -1 })
      .toArray()

    const unreadCount = wishes.filter(
      (wish) => wish.read !== true,
    ).length

    return res.status(200).json({
      success: true,
      status: 'ok',
      total: wishes.length,
      unreadCount,
      wishes: wishes.map(toReceivedWishResponse),
    })
  } catch (error) {
    console.error('❌ Received wishes fetch failed:', error)
    next(error)
  }
}

// ============================================================
// GET UNREAD RECEIVED WISH COUNT
// GET /api/received-wishes/unread-count
//
// Admin only.
// ============================================================

export async function getUnreadReceivedWishCount(req, res, next) {
  try {
    const unreadCount = await getWishesCollection().countDocuments({
      read: { $ne: true },
    })

    return res.status(200).json({
      success: true,
      status: 'ok',
      unreadCount,
    })
  } catch (error) {
    console.error('❌ Unread received wish count failed:', error)
    next(error)
  }
}

// ============================================================
// MARK A RECEIVED WISH AS READ
// PUT /api/received-wishes/:id/read
//
// Admin only.
// ============================================================

export async function markReceivedWishAsRead(req, res, next) {
  try {
    if (!ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        status: 'error',
        message: 'Invalid wish ID',
      })
    }

    const wishId = new ObjectId(req.params.id)
    const now = new Date()

    const wish = await getWishesCollection().findOneAndUpdate(
      { _id: wishId },
      {
        $set: { read: true, readAt: now, updatedAt: now },
      },
      { returnDocument: 'after' },
    )

    if (!wish) {
      return res.status(404).json({
        status: 'error',
        message: 'Wish not found',
      })
    }

    return res.status(200).json({
      success: true,
      status: 'ok',
      data: toReceivedWishResponse(wish),
    })
  } catch (error) {
    console.error('❌ Mark received wish as read failed:', error)
    next(error)
  }
}

// ============================================================
// DELETE A RECEIVED WISH
// DELETE /api/received-wishes/:id
//
// Admin only.
// ============================================================

export async function deleteReceivedWish(req, res, next) {
  try {
    if (!ObjectId.isValid(req.params.id)) {
      return res.status(400).json({
        status: 'error',
        message: 'Invalid wish ID',
      })
    }

    const deleted = await getWishesCollection().findOneAndDelete({
      _id: new ObjectId(req.params.id),
    })

    if (!deleted) {
      return res.status(404).json({
        status: 'error',
        message: 'Wish not found',
      })
    }

    return res.status(200).json({
      success: true,
      status: 'ok',
      message: 'Wish deleted.',
    })
  } catch (error) {
    console.error('❌ Received wish deletion failed:', error)
    next(error)
  }
}
