import { Router } from 'express'

import {
  createAdminBirthdayWish,
  getAdminBirthdayWish,
  getPublishedBirthdayWish,
  updateAdminBirthdayWish,
} from '../controllers/birthdayWishController.js'
import {
  requireAdmin,
  requireApprovedAccess,
  verifyFirebaseToken,
} from '../middleware/authMiddleware.js'

const router = Router()

router.get(
  '/',
  verifyFirebaseToken,
  requireApprovedAccess,
  getPublishedBirthdayWish,
)

router.get(
  '/admin',
  verifyFirebaseToken,
  requireAdmin,
  getAdminBirthdayWish,
)

router.post(
  '/admin',
  verifyFirebaseToken,
  requireAdmin,
  createAdminBirthdayWish,
)

router.put(
  '/admin',
  verifyFirebaseToken,
  requireAdmin,
  updateAdminBirthdayWish,
)

export default router
