const BIRTHDAY_WISH_ID = 'birthday-wish'
const MAX_BIRTHDAY_WISH_LENGTH = 5000

const birthdayWishSegmenter =
  typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
    : null

const countBirthdayWishCharacters = (message) =>
  birthdayWishSegmenter
    ? Array.from(birthdayWishSegmenter.segment(message)).length
    : Array.from(message).length
const validateBirthdayWishMessage = (value) => {
  if (typeof value !== 'string' || !value.trim()) {
    return { error: 'Birthday wish cannot be empty' }
  }

  if (countBirthdayWishCharacters(value) > MAX_BIRTHDAY_WISH_LENGTH) {
    return {
      error: `Birthday wish cannot exceed ${MAX_BIRTHDAY_WISH_LENGTH.toLocaleString('en-US')} characters`,
    }
  }

  return { message: value }
}

const createBirthdayWish = (message) => {
  const now = new Date()

  return {
    _id: BIRTHDAY_WISH_ID,
    message,
    createdAt: now,
    updatedAt: now,
  }
}

export {
  BIRTHDAY_WISH_ID,
  MAX_BIRTHDAY_WISH_LENGTH,
  countBirthdayWishCharacters,
  createBirthdayWish,
  validateBirthdayWishMessage,
}
