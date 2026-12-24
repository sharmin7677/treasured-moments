const MAX_RECEIVED_WISH_LENGTH = 5000

const receivedWishSegmenter =
  typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
    : null

const countReceivedWishCharacters = (message) =>
  receivedWishSegmenter
    ? Array.from(receivedWishSegmenter.segment(message)).length
    : Array.from(message).length

const validateReceivedWishMessage = (value) => {
  if (typeof value !== 'string' || !value.trim()) {
    return { error: 'Wish message cannot be empty' }
  }

  if (countReceivedWishCharacters(value) > MAX_RECEIVED_WISH_LENGTH) {
    return {
      error: `Wish message cannot exceed ${MAX_RECEIVED_WISH_LENGTH.toLocaleString('en-US')} characters`,
    }
  }

  return { message: value.trim() }
}

const createReceivedWishDocument = ({ message, firebaseUser }) => {
  const now = new Date()
  const iso = now.toISOString()

  return {
    message,
    read: false,
    readAt: null,
    submittedBy: {
      firebaseUid: firebaseUser?.uid || '',
      displayName: firebaseUser?.name || '',
      email: firebaseUser?.email || '',
    },
    submissionDate: iso.slice(0, 10),
    submissionTime: iso.slice(11, 19),
    createdAt: now,
    updatedAt: now,
  }
}

const toReceivedWishResponse = (wish) => ({
  _id: wish._id,
  message: wish.message,
  read: wish.read === true,
  readAt: wish.readAt || null,
  submittedBy: {
    displayName: wish.submittedBy?.displayName || '',
    email: wish.submittedBy?.email || '',
  },
  submissionDate: wish.submissionDate || '',
  submissionTime: wish.submissionTime || '',
  createdAt: wish.createdAt || null,
  updatedAt: wish.updatedAt || null,
})

export {
  MAX_RECEIVED_WISH_LENGTH,
  createReceivedWishDocument,
  toReceivedWishResponse,
  validateReceivedWishMessage,
}
