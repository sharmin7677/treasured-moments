// Hero slides are displayed at a fixed 21:22 ratio (420 x 440 on desktop).
// Cloudinary delivers responsive, face-aware crops without altering the
// original asset stored in MongoDB/Cloudinary.
const HERO_WIDTH_RATIO = 21
const HERO_HEIGHT_RATIO = 22
const HERO_DELIVERY_WIDTHS = [420, 630, 840, 1050]

const isCloudinaryImageUrl = (url) =>
  typeof url === 'string' &&
  url.includes('res.cloudinary.com') &&
  url.includes('/image/upload/')

const withHeroTransform = (url, width) => {
  if (!isCloudinaryImageUrl(url)) return url

  const height = Math.round((width * HERO_HEIGHT_RATIO) / HERO_WIDTH_RATIO)

  return url.replace(
    '/image/upload/',
    `/image/upload/c_fill,g_face,f_auto,q_auto,w_${width},h_${height}/`,
  )
}

export const getHeroImageSources = (url) => {
  if (!isCloudinaryImageUrl(url)) {
    return { src: url, srcSet: undefined }
  }

  return {
    src: withHeroTransform(url, 840),
    srcSet: HERO_DELIVERY_WIDTHS.map(
      (width) => `${withHeroTransform(url, width)} ${width}w`,
    ).join(', '),
  }
}

export const getHeroThumbnailUrl = (url, width = 420) =>
  withHeroTransform(url, width)
