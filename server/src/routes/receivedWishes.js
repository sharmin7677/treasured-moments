import { Router } from 'express'

import {
  deleteReceivedWish,
  getReceivedWishes,
  getUnreadReceivedWishCount,
  markReceivedWishAsRead,
  submitReceivedWish,
} from '../controllers/receivedWishesController.js'
import {
  requireAdmin,
  verifyFirebaseToken,
} from '../middleware/authMiddleware.js'

const router = Router()

// Submit a wish (signed-in friend)
router.post(
  '/',
  verifyFirebaseToken,
  submitReceivedWish,
)

// Admin-only endpoints
router.get(
  '/',
  verifyFirebaseToken,
  requireAdmin,
  getReceivedWishes,
)

router.get(
  '/unread-count',
  verifyFirebaseToken,
  requireAdmin,
  getUnreadReceivedWishCount,
)

router.put(
  '/:id/read',
  verifyFirebaseToken,
  requireAdmin,
  markReceivedWishAsRead,
)

router.delete(
  '/:id',
  verifyFirebaseToken,
  requireAdmin,
  deleteReceivedWish,
)

export default router
