// Each Cloudinary rendition is cropped to the same 21:22 frame. The transform
// is non-destructive, so existing source assets remain unchanged.
const HERO_DELIVERY_WIDTHS = [420, 630, 840, 1050]
const HERO_ASPECT_HEIGHT = 22
const HERO_ASPECT_WIDTH = 21

const isCloudinaryImageUrl = (url) =>
  typeof url === 'string' &&
  url.includes('res.cloudinary.com') &&
  url.includes('/image/upload/')

const withHeroTransform = (url, width) => {
  if (!isCloudinaryImageUrl(url)) return url

  const marker = '/image/upload/'
  const uploadIndex = url.indexOf(marker)
  const assetStart = uploadIndex + marker.length
  const suffix = url.slice(assetStart)
  const queryIndex = suffix.indexOf('?')
  const path = queryIndex === -1 ? suffix : suffix.slice(0, queryIndex)
  const query = queryIndex === -1 ? '' : suffix.slice(queryIndex)
  const versionMatch = path.match(/(?:^|\/)(v\d+\/.*)$/)
  const assetPath = versionMatch ? versionMatch[1] : path
  const height = Math.round(
    (width * HERO_ASPECT_HEIGHT) / HERO_ASPECT_WIDTH,
  )

  return `${url.slice(0, assetStart)}c_fill,f_auto,g_auto,q_auto,w_${width},h_${height}/${assetPath}${query}`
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
