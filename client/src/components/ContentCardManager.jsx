import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import Swal from 'sweetalert2'

import {
  createContent,
  deleteContent,
  getAdminContent,
  replaceImage,
  retryCleanup,
  setPublication,
} from '../services/contentCardService.js'

const MAX_IMAGE_SIZE = 10 * 1024 * 1024
const SUPPORTED_IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
]

const CATEGORIES = [
  { value: 'letters', label: 'Letters' },
  { value: 'wish-cards', label: 'Wish Cards' },
  { value: 'sorry-cards', label: 'Sorry Cards' },
  { value: 'quranic-verses', label: 'Quranic Verses' },
  { value: 'words-for-you', label: 'Words for You' },
]

const categoryLabels = Object.fromEntries(
  CATEGORIES.map(({ value, label }) => [value, label])
)

function ContentCardManager({ user }) {
  const [category, setCategory] = useState(CATEGORIES[0].value)
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [file, setFile] = useState(null)
  const [previewUrl, setPreviewUrl] = useState('')
  const [altText, setAltText] = useState('')
  const [isPublished, setIsPublished] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [busyId, setBusyId] = useState('')
  const [replacingId, setReplacingId] = useState('')

  const fileInputRef = useRef(null)
  const replaceInputRef = useRef(null)

  useEffect(() => {
    if (!file) {
      setPreviewUrl('')
      return undefined
    }

    const objectUrl = URL.createObjectURL(file)
    setPreviewUrl(objectUrl)

    return () => URL.revokeObjectURL(objectUrl)
  }, [file])

  const loadItems = useCallback(async () => {
    try {
      setLoading(true)
      setLoadError('')
      const response = await getAdminContent(user)
      setItems(Array.isArray(response.data) ? response.data : [])
    } catch (error) {
      setLoadError(error.message || 'Could not load content images')
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => {
    if (user) {
      loadItems()
    }
  }, [loadItems, user])

  const visibleItems = useMemo(
    () => items.filter((item) => item.category === category),
    [items, category]
  )

  const validateImage = (selectedFile) => {
    if (!selectedFile) {
      return false
    }

    if (!SUPPORTED_IMAGE_TYPES.includes(selectedFile.type)) {
      Swal.fire({
        icon: 'error',
        title: 'Unsupported image',
        text: 'Choose a JPEG, PNG, or WebP image.',
      })
      return false
    }

    if (selectedFile.size > MAX_IMAGE_SIZE) {
      Swal.fire({
        icon: 'warning',
        title: 'Image too large',
        text: 'Image size cannot exceed 10 MB.',
      })
      return false
    }

    return true
  }

  const handleFileChange = (event) => {
    const selectedFile = event.target.files?.[0] || null
    setFile(validateImage(selectedFile) ? selectedFile : null)
    event.target.value = ''
  }

  const handleUpload = async () => {
    if (!file) {
      return
    }

    try {
      setUploading(true)
      await createContent(user, {
        file,
        category,
        altText,
        isPublished,
      })
      setFile(null)
      setAltText('')
      setIsPublished(false)
      if (fileInputRef.current) {
        fileInputRef.current.value = ''
      }
      await loadItems()
      await Swal.fire({
        icon: 'success',
        title: 'Image uploaded',
        text: isPublished
          ? 'The image is now published.'
          : 'The image was saved as unpublished.',
        timer: 1700,
        showConfirmButton: false,
      })
    } catch (error) {
      await Swal.fire({
        icon: 'error',
        title: 'Upload failed',
        text: error.message || 'Could not upload this image.',
      })
    } finally {
      setUploading(false)
    }
  }

  const handlePublication = async (item) => {
    try {
      setBusyId(String(item._id))
      const response = await setPublication(
        user,
        item._id,
        !item.isPublished
      )
      setItems((current) =>
        current.map((entry) =>
          String(entry._id) === String(item._id)
            ? response.data
            : entry
        )
      )
      await Swal.fire({
        icon: 'success',
        title: item.isPublished ? 'Unpublished' : 'Published',
        timer: 1400,
        showConfirmButton: false,
      })
    } catch (error) {
      await Swal.fire({
        icon: 'error',
        title: 'Update failed',
        text: error.message || 'Could not update publication status.',
      })
    } finally {
      setBusyId('')
    }
  }

  const handleReplaceSelection = async (event) => {
    const selectedFile = event.target.files?.[0]
    event.target.value = ''

    if (!replacingId || !validateImage(selectedFile)) {
      setReplacingId('')
      return
    }

    try {
      setBusyId(replacingId)
      const response = await replaceImage(
        user,
        replacingId,
        selectedFile
      )
      await loadItems()
      await Swal.fire({
        icon: response.warning ? 'warning' : 'success',
        title: response.warning ? 'Image replaced with cleanup pending' : 'Image replaced',
        text: response.warning || response.message,
      })
    } catch (error) {
      await Swal.fire({
        icon: 'error',
        title: 'Replacement failed',
        text: error.message || 'Could not replace this image.',
      })
      await loadItems()
    } finally {
      setBusyId('')
      setReplacingId('')
    }
  }

  const handleDelete = async (item) => {
    const result = await Swal.fire({
      icon: 'warning',
      title: item.isDeleting ? 'Retry deleting this image?' : 'Delete this image?',
      text: item.isDeleting
        ? 'This image is hidden while cleanup is pending. Retry Cloudinary and database cleanup?'
        : 'This permanently removes the image from the vault and Cloudinary.',
      showCancelButton: true,
      confirmButtonText: item.isDeleting ? 'Retry Delete' : 'Delete permanently',
      cancelButtonText: 'Cancel',
      confirmButtonColor: '#dc3545',
    })

    if (!result.isConfirmed) {
      return
    }

    try {
      setBusyId(String(item._id))
      await deleteContent(user, item._id)
      setItems((current) =>
        current.filter(
          (entry) => String(entry._id) !== String(item._id)
        )
      )
      await Swal.fire({
        icon: 'success',
        title: 'Deleted',
        text: 'The image and its Cloudinary asset were removed.',
        timer: 1500,
        showConfirmButton: false,
      })
    } catch (error) {
      await loadItems()
      await Swal.fire({
        icon: 'error',
        title: 'Deletion needs attention',
        text: error.message || 'Cleanup did not finish. You can retry.',
      })
    } finally {
      setBusyId('')
    }
  }

  const handleRetryCleanup = async (item) => {
    try {
      setBusyId(String(item._id))
      await retryCleanup(user, item._id)
      await loadItems()
      await Swal.fire({
        icon: 'success',
        title: 'Cleanup complete',
        timer: 1400,
        showConfirmButton: false,
      })
    } catch (error) {
      await Swal.fire({
        icon: 'error',
        title: 'Cleanup still pending',
        text: error.message || 'Could not remove the previous image.',
      })
    } finally {
      setBusyId('')
    }
  }

  return (
    <div className="space-y-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-[var(--accent-purple)]">
          Notes and Joyful Gifts
        </p>
        <h2 className="mt-3 font-serif text-3xl font-semibold text-[var(--text-h)]">
          Manage image cards
        </h2>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--secondary-text)]">
          Upload ready-made image cards. Any text in the card is part of the image.
        </p>
      </header>

      <section className="rounded-[1.75rem] border border-[var(--border)] bg-[var(--surface)] p-5 shadow-sm sm:p-7">
        <label
          htmlFor="content-card-category"
          className="text-sm font-semibold text-[var(--text-h)]"
        >
          Category
        </label>
        <select
          id="content-card-category"
          value={category}
          onChange={(event) => setCategory(event.target.value)}
          className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-4 py-3 text-sm text-[var(--text-h)] outline-none focus:border-[var(--accent-purple)] sm:max-w-md"
        >
          {CATEGORIES.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>

        <div className="mt-5">
          <label
            htmlFor="content-card-image"
            className="text-sm font-semibold text-[var(--text-h)]"
          >
            Image card
          </label>
          <input
            ref={fileInputRef}
            id="content-card-image"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileChange}
            className="mt-2 block w-full cursor-pointer rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-4 py-3 text-sm text-[var(--text-h)] file:mr-4 file:rounded-lg file:border-0 file:bg-[var(--accent-purple)] file:px-4 file:py-2 file:text-sm file:font-semibold file:text-white"
          />
          <p className="mt-2 text-xs text-[var(--secondary-text)]">
            JPEG, PNG, or WebP; maximum 10 MB.
          </p>
        </div>

        {previewUrl && (
          <div className="mt-4 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] p-3">
            <p className="mb-3 text-xs font-semibold text-[var(--secondary-text)]">
              Preview
            </p>
            <img
              src={previewUrl}
              alt="Selected image card preview"
              className="mx-auto max-h-80 max-w-full rounded-lg object-contain"
            />
          </div>
        )}

        <div className="mt-5">
          <label
            htmlFor="content-card-alt"
            className="text-sm font-semibold text-[var(--text-h)]"
          >
            Alt text (optional)
          </label>
          <input
            id="content-card-alt"
            type="text"
            value={altText}
            onChange={(event) => setAltText(event.target.value)}
            maxLength={250}
            placeholder="Briefly describe the image"
            className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] px-4 py-3 text-sm text-[var(--text-h)] outline-none focus:border-[var(--accent-purple)]"
          />
        </div>

        <label className="mt-5 flex cursor-pointer items-center gap-3 text-sm font-medium text-[var(--text-h)]">
          <input
            type="checkbox"
            checked={isPublished}
            onChange={(event) => setIsPublished(event.target.checked)}
            className="h-4 w-4 accent-[var(--accent-purple)]"
          />
          Publish immediately
        </label>

        <button
          type="button"
          onClick={handleUpload}
          disabled={!file || uploading}
          className="mt-6 inline-flex min-h-11 items-center justify-center rounded-xl bg-[var(--accent-purple)] px-5 py-3 text-sm font-semibold text-white transition hover:-translate-y-px hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {uploading ? 'Uploading image...' : 'Upload image'}
        </button>
      </section>

      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h3 className="font-serif text-2xl font-semibold text-[var(--text-h)]">
              {categoryLabels[category]}
            </h3>
            <p className="mt-1 text-sm text-[var(--secondary-text)]">
              {visibleItems.length} image{visibleItems.length === 1 ? '' : 's'}
            </p>
          </div>
          <button
            type="button"
            onClick={loadItems}
            disabled={loading}
            className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-xs font-semibold text-[var(--text-h)] disabled:opacity-50"
          >
            Refresh
          </button>
        </div>

        {loading && (
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center text-sm text-[var(--secondary-text)]">
            Loading content images...
          </div>
        )}

        {!loading && loadError && (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-600">
            <p>{loadError}</p>
            <button
              type="button"
              onClick={loadItems}
              className="mt-3 rounded-lg bg-[var(--accent-purple)] px-4 py-2 text-xs font-semibold text-white"
            >
              Try again
            </button>
          </div>
        )}

        {!loading && !loadError && visibleItems.length === 0 && (
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center text-sm text-[var(--secondary-text)]">
            No images have been uploaded in this category yet.
          </div>
        )}

        {!loading && !loadError && visibleItems.length > 0 && (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {visibleItems.map((item) => {
              const id = String(item._id)
              const isBusy = busyId === id
              const cleanupPending =
                Array.isArray(item.pendingCleanupPublicIds) &&
                item.pendingCleanupPublicIds.length > 0

              return (
                <article
                  key={id}
                  className="overflow-hidden rounded-[1.4rem] border border-[var(--border)] bg-[var(--surface)] shadow-sm"
                >
                  <div className="relative flex aspect-[4/3] items-center justify-center bg-[var(--surface-soft)] p-3">
                    {item.isDeleting ? (
                      <p className="px-4 text-center text-xs text-[var(--secondary-text)]">
                        Image cleanup is pending. Retry deletion below.
                      </p>
                    ) : (
                      <img
                        src={item.imageUrl}
                        alt={item.altText || categoryLabels[item.category]}
                        className="h-full w-full object-contain"
                      />
                    )}
                    <span className="absolute left-3 top-3 rounded-full bg-black/65 px-3 py-1 text-[10px] font-semibold uppercase tracking-wide text-white">
                      {item.isDeleting
                        ? 'Deletion pending'
                        : item.isPublished
                          ? 'Published'
                          : 'Unpublished'}
                    </span>
                  </div>

                  <div className="space-y-3 p-4">
                    <p className="text-xs text-[var(--secondary-text)]">
                      {categoryLabels[item.category]} ·{' '}
                      {new Date(item.createdAt).toLocaleDateString()}
                    </p>

                    {cleanupPending && (
                      <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-800">
                        Previous Cloudinary image cleanup is pending.
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-2">
                      {!item.isDeleting && (
                        <>
                          <button
                            type="button"
                            onClick={() => handlePublication(item)}
                            disabled={isBusy}
                            className="rounded-lg border border-[var(--border)] bg-[var(--surface-soft)] px-3 py-2 text-xs font-semibold text-[var(--text-h)] disabled:opacity-50"
                          >
                            {item.isPublished ? 'Unpublish' : 'Publish'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setReplacingId(id)
                              replaceInputRef.current?.click()
                            }}
                            disabled={isBusy}
                            className="rounded-lg border border-[var(--border)] bg-[var(--surface-soft)] px-3 py-2 text-xs font-semibold text-[var(--text-h)] disabled:opacity-50"
                          >
                            Replace
                          </button>
                        </>
                      )}

                      {cleanupPending && !item.isDeleting && (
                        <button
                          type="button"
                          onClick={() => handleRetryCleanup(item)}
                          disabled={isBusy}
                          className="col-span-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 disabled:opacity-50"
                        >
                          Retry old-image cleanup
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleDelete(item)}
                        disabled={isBusy}
                        className="col-span-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-600 disabled:opacity-50"
                      >
                        {isBusy
                          ? 'Working...'
                          : item.isDeleting
                            ? 'Retry deletion'
                            : 'Delete'}
                      </button>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </section>

      <input
        ref={replaceInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleReplaceSelection}
        className="hidden"
        aria-label="Select replacement image"
      />
    </div>
  )
}

export default ContentCardManager
