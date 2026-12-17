import multer from 'multer'

const MAX_IMAGE_SIZE = 10 * 1024 * 1024

const supportedImageTypes = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
])

const storage = multer.memoryStorage()

const upload = multer({
  storage,
  limits: {
    fileSize: MAX_IMAGE_SIZE,
    files: 1,
  },
  fileFilter(req, file, callback) {
    if (!supportedImageTypes.has(file.mimetype)) {
      const error = new Error(
        'Only JPEG, PNG, and WebP images are supported'
      )
      error.status = 400
      callback(error)
      return
    }

    callback(null, true)
  },
})

const hasSupportedImageSignature = (file) => {
  const { buffer, mimetype } = file

  if (mimetype === 'image/jpeg') {
    return (
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff
    )
  }

  if (mimetype === 'image/png') {
    return (
      buffer.length >= 8 &&
      buffer.subarray(0, 8).equals(
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
      )
    )
  }

  if (mimetype === 'image/webp') {
    return (
      buffer.length >= 12 &&
      buffer.toString('ascii', 0, 4) === 'RIFF' &&
      buffer.toString('ascii', 8, 12) === 'WEBP'
    )
  }

  return false
}

export default function imageUpload(req, res, next) {
  upload.single('image')(req, res, (error) => {
    if (error) {
      const status =
        error instanceof multer.MulterError &&
        error.code === 'LIMIT_FILE_SIZE'
          ? 413
          : error.status || 400

      return res.status(status).json({
        success: false,
        message:
          status === 413
            ? 'Image size cannot exceed 10 MB'
            : error.message || 'Image upload failed',
      })
    }

    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: 'An image file is required',
      })
    }

    if (!hasSupportedImageSignature(req.file)) {
      return res.status(400).json({
        success: false,
        message: 'The uploaded file is not a supported image',
      })
    }

    next()
  })
}
