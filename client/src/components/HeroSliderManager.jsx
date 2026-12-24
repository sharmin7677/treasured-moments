import { useCallback, useEffect, useRef, useState } from 'react'
import Swal from 'sweetalert2'

import {
  deleteMedia,
  getMediaByMediaType,
  reorderHeroSlides,
  uploadMedia,
} from '../services/mediaService.js'
import { getHeroThumbnailUrl } from '../utils/heroImage.js'

const MAX_IMAGE_SIZE = 5 * 1024 * 1024
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']

function HeroSliderManager({ user }) {
  const [slides, setSlides] = useState([])
  const [pendingFiles, setPendingFiles] = useState([])
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [deletingId, setDeletingId] = useState('')
  const [reordering, setReordering] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const pendingFilesRef = useRef([])

  const clearPendingFiles = () => {
    pendingFilesRef.current.forEach(({ previewUrl }) => {
      URL.revokeObjectURL(previewUrl)
    })
    pendingFilesRef.current = []
    setPendingFiles([])
  }

  useEffect(() => () => {
    pendingFilesRef.current.forEach(({ previewUrl }) => {
      URL.revokeObjectURL(previewUrl)
    })
  }, [])

  const loadSlides = useCallback(async (signal, silent = false) => {
    try {
      if (!silent) {
        setLoading(true)
        setError('')
      }

      const response = await getMediaByMediaType(user, 'hero', signal)

      if (!signal?.aborted) {
        setSlides(Array.isArray(response?.data) ? response.data : [])
      }
    } catch (loadError) {
      if (loadError?.name !== 'AbortError') {
        console.error('Hero slider images could not be loaded:', loadError)
        setError(loadError.message || 'Could not load hero slider images.')
      }
    } finally {
      if (!signal?.aborted) {
        setLoading(false)
      }
    }
  }, [user])

  useEffect(() => {
    const controller = new AbortController()
    loadSlides(controller.signal)
    return () => controller.abort()
  }, [loadSlides])

  const handleFileSelection = (event) => {
    const files = Array.from(event.target.files || [])
    event.target.value = ''
    if (!files.length) return

    const validFiles = []
    const invalidFiles = []

    files.forEach((file) => {
      if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
        invalidFiles.push(`${file.name}: use JPEG, PNG, or WebP`)
      } else if (file.size > MAX_IMAGE_SIZE) {
        invalidFiles.push(`${file.name}: larger than 5 MB`)
      } else {
        validFiles.push({
          file,
          previewUrl: URL.createObjectURL(file),
        })
      }
    })

    clearPendingFiles()
    pendingFilesRef.current = validFiles
    setPendingFiles(validFiles)
    setNotice('')
    setError(
      invalidFiles.length
        ? `Some files were skipped: ${invalidFiles.join('; ')}.`
        : '',
    )
  }

  const uploadSelectedFiles = async () => {
    if (!pendingFiles.length) {
      setError('Select one or more images before uploading.')
      return
    }

    setUploading(true)
    setError('')
    setNotice('')
    let uploadedCount = 0

    try {
      for (const [index, pending] of pendingFiles.entries()) {
        const formData = new FormData()
        const title = pending.file.name.replace(/\.[^.]+$/, '').trim()

        formData.append('media', pending.file)
        formData.append('title', title || `Hero slide ${slides.length + index + 1}`)
        formData.append('description', '')
        formData.append('mediaType', 'hero')
        const highestSortOrder = slides.reduce(
          (highest, slide, slideIndex) =>
            Math.max(
              highest,
              Number.isInteger(slide.sortOrder)
                ? slide.sortOrder
                : slideIndex,
            ),
          -1,
        )
        formData.append(
          'sortOrder',
          String(highestSortOrder + index + 1),
        )

        await uploadMedia(user, formData)
        uploadedCount += 1
      }
    } catch (uploadError) {
      console.error('Hero slide upload failed:', uploadError)
      setError(
        uploadedCount
          ? `${uploadedCount} image(s) uploaded before the error: ${uploadError.message}`
          : uploadError.message || 'Could not upload hero images.',
      )
    } finally {
      if (uploadedCount) {
        const remainingFiles = pendingFiles.slice(uploadedCount)
        const remainingFileIds = new Set(
          remainingFiles.map(({ file }) => file),
        )

        pendingFiles.forEach(({ file, previewUrl }) => {
          if (!remainingFileIds.has(file)) {
            URL.revokeObjectURL(previewUrl)
          }
        })
        pendingFilesRef.current = remainingFiles
        setPendingFiles(remainingFiles)
        await loadSlides(undefined, true)
        setNotice(
          `${uploadedCount} hero image${uploadedCount === 1 ? '' : 's'} uploaded.`,
        )
      }

      setUploading(false)
    }
  }

  const moveSlide = async (index, direction) => {
    const nextIndex = index + direction

    if (
      reordering ||
      nextIndex < 0 ||
      nextIndex >= slides.length
    ) {
      return
    }

    const reorderedSlides = [...slides]
    ;[reorderedSlides[index], reorderedSlides[nextIndex]] = [
      reorderedSlides[nextIndex],
      reorderedSlides[index],
    ]

    setSlides(reorderedSlides)
    setReordering(true)
    setError('')
    setNotice('')

    try {
      await reorderHeroSlides(
        user,
        reorderedSlides.map((slide) => slide._id),
      )
      setNotice('Hero slide order updated.')
      await loadSlides(undefined, true)
    } catch (reorderError) {
      console.error('Hero slide order could not be saved:', reorderError)
      setError(reorderError.message || 'Could not save hero slide order.')
      await loadSlides(undefined, true)
    } finally {
      setReordering(false)
    }
  }

  const removeSlide = async (slide) => {
    const confirmation = await Swal.fire({
      icon: 'warning',
      title: 'Delete this hero image?',
      text: 'It will be removed from the public slider and Cloudinary.',
      showCancelButton: true,
      confirmButtonText: 'Delete image',
      cancelButtonText: 'Keep image',
      confirmButtonColor: '#b04d70',
    })

    if (!confirmation.isConfirmed) return

    setDeletingId(slide._id)
    setError('')
    setNotice('')

    try {
      await deleteMedia(user, slide._id)
      await loadSlides(undefined, true)
      setNotice('Hero image deleted.')
    } catch (deleteError) {
      console.error('Hero image deletion failed:', deleteError)
      setError(deleteError.message || 'Could not delete the hero image.')
    } finally {
      setDeletingId('')
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-[1.75rem] border border-[var(--border)] bg-[var(--surface)] p-6 shadow-sm sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.3em] text-[var(--accent-purple)]">
          Admin section
        </p>
        <h2 className="mt-3 font-serif text-3xl font-semibold text-[var(--text-h)]">
          Hero Slider Manager
        </h2>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--secondary-text)]">
          Upload multiple images to the public home-page slider. Reorder or
          delete images here; changes are saved to Cloudinary and MongoDB.
        </p>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
          <label htmlFor="hero-slider-files" className="sr-only">
            Select hero slider images
          </label>
          <input
            id="hero-slider-files"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            onChange={handleFileSelection}
            disabled={uploading}
            className="block min-w-0 flex-1 text-sm text-[var(--secondary-text)] file:mr-3 file:rounded-full file:border file:border-[var(--border)] file:bg-[var(--surface-soft)] file:px-4 file:py-2 file:text-sm file:font-semibold file:text-[var(--text-h)]"
          />
          <button
            type="button"
            onClick={uploadSelectedFiles}
            disabled={!pendingFiles.length || uploading}
            className="rounded-full bg-[var(--accent-purple)] px-5 py-2.5 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {uploading ? 'Uploading images...' : `Upload ${pendingFiles.length || ''} image${pendingFiles.length === 1 ? '' : 's'}`}
          </button>
        </div>
        <p className="mt-2 text-xs text-[var(--secondary-text)]">
          JPEG, PNG, or WebP only, up to 5 MB each. Recommended size: 1050 ×
          1100 px (21:22). Selected images are previewed before upload.
        </p>

        {pendingFiles.length > 0 && (
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {pendingFiles.map(({ file, previewUrl }) => (
              <figure
                key={`${file.name}-${file.lastModified}`}
                className="overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-soft)]"
              >
                <img
                  src={previewUrl}
                  alt={`Preview of ${file.name}`}
                  className="h-36 w-full object-cover object-[center_35%]"
                />
                <figcaption className="truncate px-3 py-2 text-xs text-[var(--secondary-text)]">
                  {file.name}
                </figcaption>
              </figure>
            ))}
          </div>
        )}

        {error && (
          <p className="mt-4 rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
            {error}
          </p>
        )}
        {notice && (
          <p className="mt-4 rounded-lg border border-green-300 bg-green-50 px-4 py-3 text-sm text-green-800" role="status">
            {notice}
          </p>
        )}
      </section>

      <section className="rounded-[1.75rem] border border-[var(--border)] bg-[var(--surface)] p-6 shadow-sm sm:p-8">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h3 className="text-xl font-semibold text-[var(--text-h)]">
              Public slider images
            </h3>
            <p className="mt-1 text-sm text-[var(--secondary-text)]">
              Use the arrows to change display order.
            </p>
          </div>
          {!loading && (
            <span className="text-sm text-[var(--secondary-text)]">
              {slides.length} image{slides.length === 1 ? '' : 's'}
            </span>
          )}
        </div>

        {loading ? (
          <p className="mt-6 text-sm text-[var(--secondary-text)]" role="status">
            Loading hero slider images...
          </p>
        ) : slides.length === 0 ? (
          <p className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] p-4 text-sm text-[var(--secondary-text)]">
            No managed hero images yet. The public slider is using its original
            default slides.
          </p>
        ) : (
          <ol className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {slides.map((slide, index) => (
              <li
                key={slide._id}
                className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)]"
              >
                <img
                  src={getHeroThumbnailUrl(slide.url, 630)}
                  alt={slide.title || `Hero slide ${index + 1}`}
                  className="h-48 w-full object-cover object-[center_35%]"
                />
                <div className="flex items-center justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[var(--text-h)]">
                      {index + 1}. {slide.title || 'Hero slide'}
                    </p>
                    <p className="mt-1 text-xs text-[var(--secondary-text)]">
                      Position {index + 1}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <button
                      type="button"
                      onClick={() => moveSlide(index, -1)}
                      disabled={index === 0 || reordering || Boolean(deletingId)}
                      aria-label={`Move ${slide.title || `slide ${index + 1}`} earlier`}
                      className="h-9 w-9 rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--text-h)] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      onClick={() => moveSlide(index, 1)}
                      disabled={index === slides.length - 1 || reordering || Boolean(deletingId)}
                      aria-label={`Move ${slide.title || `slide ${index + 1}`} later`}
                      className="h-9 w-9 rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--text-h)] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      onClick={() => removeSlide(slide)}
                      disabled={Boolean(deletingId) || reordering}
                      aria-label={`Delete ${slide.title || `slide ${index + 1}`}`}
                      className="rounded-full border border-red-200 bg-red-50 px-3 text-xs font-semibold text-red-800 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {deletingId === slide._id ? 'Deleting...' : 'Delete'}
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  )
}

export default HeroSliderManager
