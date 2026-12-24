// Hero slides are displayed at a fixed 21:22 ratio (420 x 440 on desktop).
// The browser applies the same 21:22 center-35% crop to every responsive
// Cloudinary rendition without altering existing stored assets.
const HERO_DELIVERY_WIDTHS = [420, 630, 840, 1050]

const isCloudinaryImageUrl = (url) =>
  typeof url === 'string' &&
  url.includes('res.cloudinary.com') &&
  url.includes('/image/upload/')

const withHeroTransform = (url, width) => {
  if (!isCloudinaryImageUrl(url)) return url

  return url.replace(
    '/image/upload/',
    `/image/upload/c_limit,f_auto,q_auto,w_${width}/`,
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
