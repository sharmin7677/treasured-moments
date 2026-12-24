import cloudinary from '../config/cloudinary.js'

const uploadToCloudinary = (
  fileBuffer,
  resourceType = 'image',
  options = {}
) => {
  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        ...options,
        resource_type: resourceType,
      },
      (error, result) => {
        if (error) {
          reject(error)
        } else {
          resolve(result)
        }
      }
    )

    uploadStream.end(fileBuffer)
  })
}

export default uploadToCloudinary