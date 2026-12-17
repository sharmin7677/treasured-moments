import express from 'express'

import {
  createContent,
  deleteContent,
  getAdminContent,
  getPublishedContent,
  replaceImage,
  retryImageCleanup,
  updatePublication,
} from '../controllers/contentCardController.js'
import imageUpload from '../middleware/imageUpload.js'
import {
  requireAdmin,
  requireApprovedAccess,
  verifyFirebaseToken,
} from '../middleware/authMiddleware.js'

const router = express.Router()

router.get(
  '/published/:category',
  verifyFirebaseToken,
  requireApprovedAccess,
  getPublishedContent
)

router.get(
  '/admin',
  verifyFirebaseToken,
  requireAdmin,
  getAdminContent
)

router.post(
  '/',
  verifyFirebaseToken,
  requireAdmin,
  imageUpload,
  createContent
)

router.patch(
  '/:id/publication',
  verifyFirebaseToken,
  requireAdmin,
  updatePublication
)

router.put(
  '/:id/image',
  verifyFirebaseToken,
  requireAdmin,
  imageUpload,
  replaceImage
)

router.post(
  '/:id/retry-cleanup',
  verifyFirebaseToken,
  requireAdmin,
  retryImageCleanup
)

router.delete(
  '/:id',
  verifyFirebaseToken,
  requireAdmin,
  deleteContent
)

export default router
