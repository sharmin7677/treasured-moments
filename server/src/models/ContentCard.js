const CATEGORY_LABELS = {
  letters: 'Letter card',
  'wish-cards': 'Wish card',
  'sorry-cards': 'Sorry card',
  'quranic-verses': 'Quranic verse image',
  'words-for-you': 'Friendship message image',
}

const createContentCard = ({
  category,
  imageUrl,
  publicId,
  altText,
  isPublished,
  uploadedBy,
}) => {
  const now = new Date()

  return {
    category,
    imageUrl,
    publicId,
    altText:
      typeof altText === 'string' && altText.trim()
        ? altText.trim()
        : CATEGORY_LABELS[category],
    isPublished,
    uploadedBy: uploadedBy || null,
    isDeleting: false,
    pendingCleanupPublicIds: [],
    createdAt: now,
    updatedAt: now,
  }
}

export { CATEGORY_LABELS }
export default createContentCard
