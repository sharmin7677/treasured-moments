import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react'

import { useAuth } from '../contexts/AuthContext.jsx'
import { getPublishedContent } from '../services/contentCardService.js'
import EnvelopeAnimation from './EnvelopeAnimation.jsx'

const API_URL = 'https://treasured-moments.vercel.app'

const CONTENT_CATEGORIES = {
  letters: {
    title: 'Letters',
    description: 'A little message, waiting inside.',
  },
  'wish-cards': {
    title: 'Wish Cards',
    description: 'A wish saved just for you.',
  },
  'sorry-cards': {
    title: 'Sorry Cards',
    description: 'A gentle note from the heart.',
  },
  'quranic-verses': {
    title: 'Quranic Verses',
    description: 'A verse card, prepared with care.',
  },
  'words-for-you': {
    title: 'Words for You',
    description: 'A friendship message, made for you.',
  },
}

const WORDS_OF_LIGHT_OPTIONS = [
  {
    id: 'quranic-verses',
    title: 'Quranic Verses',
    description: 'A thoughtful verse card in an image.',
    icon: '☾',
  },
  {
    id: 'words-for-you',
    title: 'Words for You',
    description: 'A friendship message, made for you.',
    icon: '♡',
  },
]

const shuffleCards = (cards, avoidId = '') => {
  const shuffled = [...cards]

  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(Math.random() * (index + 1))
    ;[shuffled[index], shuffled[randomIndex]] = [
      shuffled[randomIndex],
      shuffled[index],
    ]
  }

  if (
    shuffled.length > 1 &&
    avoidId &&
    String(shuffled[0]._id) === String(avoidId)
  ) {
    const nextIndex = shuffled.findIndex(
      (item) => String(item._id) !== String(avoidId)
    )
    ;[shuffled[0], shuffled[nextIndex]] = [
      shuffled[nextIndex],
      shuffled[0],
    ]
  }

  return shuffled
}

function FutureContentViewer({ category, onClose }) {
  const { user } = useAuth()
  const titleRef = useRef(null)
  const isWordsOfLight = category === 'words-of-light'
  const [selectedCategory, setSelectedCategory] = useState(
    isWordsOfLight ? '' : category
  )
  const [accessStatus, setAccessStatus] = useState('checking')
  const [accessError, setAccessError] = useState('')
  const [requestingAccess, setRequestingAccess] = useState(false)
  const [loading, setLoading] = useState(false)
  const [contentError, setContentError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [images, setImages] = useState([])
  const [cycle, setCycle] = useState([])
  const [cycleIndex, setCycleIndex] = useState(0)

  const currentImage = cycle[cycleIndex] || null
  const currentCategory = CONTENT_CATEGORIES[selectedCategory]

  const loadAccessStatus = useCallback(async () => {
    if (!user?.uid) {
      setAccessStatus('none')
      setAccessError('')
      return
    }

    try {
      setAccessError('')
      const response = await fetch(
        `${API_URL}/api/access/status/${encodeURIComponent(user.uid)}`
      )
      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.message || 'Could not check access')
      }

      setAccessStatus(data.accessStatus || 'none')
    } catch (error) {
      setAccessStatus('error')
      setAccessError(error.message || 'Could not check access')
    }
  }, [user])

  useEffect(() => {
    loadAccessStatus()
  }, [loadAccessStatus])

  useEffect(() => {
    titleRef.current?.focus()
  }, [selectedCategory])

  useEffect(() => {
    if (!selectedCategory || accessStatus !== 'approved' || !user) {
      setImages([])
      setCycle([])
      setCycleIndex(0)
      return undefined
    }

    let cancelled = false

    const loadImages = async () => {
      try {
        setLoading(true)
        setContentError('')
        const response = await getPublishedContent(user, selectedCategory)
        const publishedImages = Array.isArray(response.data)
          ? response.data.filter((item) => item?.imageUrl)
          : []

        if (cancelled) {
          return
        }

        setImages(publishedImages)
        setCycle(shuffleCards(publishedImages))
        setCycleIndex(0)
      } catch (error) {
        if (error.status === 403) {
          loadAccessStatus()
        }

        if (!cancelled) {
          setContentError(error.message || 'Could not load these cards')
          setImages([])
          setCycle([])
          setCycleIndex(0)
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }

    loadImages()

    return () => {
      cancelled = true
    }
  }, [selectedCategory, accessStatus, user, reloadKey, loadAccessStatus])

  const handleAccessRequest = async () => {
    if (!user?.uid) {
      return
    }

    try {
      setRequestingAccess(true)
      const response = await fetch(`${API_URL}/api/access/request`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          firebaseUid: user.uid,
          email: user.email || '',
          displayName: user.displayName || '',
          photoURL: user.photoURL || '',
        }),
      })
      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.message || 'Access request failed')
      }

      setAccessStatus(data.accessStatus || 'pending')
      setAccessError('')
    } catch (error) {
      setAccessError(error.message || 'Access request failed')
    } finally {
      setRequestingAccess(false)
    }
  }

  const handleNext = () => {
    if (!currentImage || images.length === 0) {
      return
    }

    if (cycleIndex < cycle.length - 1) {
      setCycleIndex((index) => index + 1)
      return
    }

    setCycle(shuffleCards(images, currentImage._id))
    setCycleIndex(0)
  }

  const handleBackFromEnvelope = () => {
    if (isWordsOfLight) {
      setSelectedCategory('')
      setContentError('')
      setImages([])
      setCycle([])
      setCycleIndex(0)
      return
    }

    onClose()
  }

  const handleDialogKeyDown = (event) => {
    if (event.key === 'Escape') {
      onClose()
      return
    }

    if (event.key !== 'Tab') {
      return
    }

    const focusableElements = Array.from(
      event.currentTarget.querySelectorAll(
        'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])'
      )
    )
    const firstElement = focusableElements[0]
    const lastElement = focusableElements[focusableElements.length - 1]
    const activeElement = document.activeElement
    const activeElementIsFocusable =
      focusableElements.includes(activeElement)

    if (!firstElement) {
      event.preventDefault()
    } else if (
      event.shiftKey &&
      (activeElement === firstElement || !activeElementIsFocusable)
    ) {
      event.preventDefault()
      lastElement.focus()
    } else if (
      !event.shiftKey &&
      (activeElement === lastElement || !activeElementIsFocusable)
    ) {
      event.preventDefault()
      firstElement.focus()
    }
  }

  const accessMessage = {
    pending: 'Your access request is waiting for approval.',
    rejected: 'Your previous request was not approved. You can request again.',
    revoked: 'Your previous access was removed. You can request access again.',
    none: 'Request access to explore these private cards.',
    error: accessError || 'We could not verify your access right now.',
  }[accessStatus]

  const isRequestable =
    accessStatus === 'none' ||
    accessStatus === 'rejected' ||
    accessStatus === 'revoked'

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/45 p-3 backdrop-blur-sm sm:p-6"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose()
        }
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="future-content-title"
        onKeyDown={handleDialogKeyDown}
        className="relative max-h-[94vh] w-full max-w-4xl overflow-y-auto rounded-[1.75rem] border border-[var(--border)] bg-[var(--bg)] p-5 shadow-2xl sm:p-8"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.3em] text-[var(--accent-purple)]">
              {isWordsOfLight ? 'Words of Light' : 'Notes and Joyful Gifts'}
            </p>
            <h2
              id="future-content-title"
              ref={titleRef}
              tabIndex="-1"
              className="mt-2 font-serif text-2xl font-semibold text-[var(--text-h)] sm:text-3xl"
            >
              {isWordsOfLight && !selectedCategory
                ? 'Choose a little light'
                : currentCategory?.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close content viewer"
            className="flex h-10 w-10 cursor-pointer shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-xl text-[var(--secondary-text)] transition hover:text-[var(--text-h)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-purple)]"
          >
            ×
          </button>
        </div>

        {isWordsOfLight && !selectedCategory && (
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            {WORDS_OF_LIGHT_OPTIONS.map((option) => (
              <button
                type="button"
                key={option.id}
                onClick={() => setSelectedCategory(option.id)}
                className="group cursor-pointer rounded-[1.5rem] border border-[var(--border)] bg-[var(--surface)] p-6 text-left shadow-sm transition duration-200 hover:-translate-y-1 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-[var(--accent-purple)]"
              >
                <span
                  aria-hidden="true"
                  className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--surface-alt)] text-2xl text-[var(--accent-purple)]"
                >
                  {option.icon}
                </span>
                <span className="mt-4 block text-lg font-semibold text-[var(--text-h)]">
                  {option.title}
                </span>
                <span className="mt-2 block text-sm leading-6 text-[var(--secondary-text)]">
                  {option.description}
                </span>
                <span className="mt-4 inline-block text-sm font-semibold text-[var(--accent-purple)]">
                  Open collection →
                </span>
              </button>
            ))}
          </div>
        )}

        {selectedCategory && (
          <>
            <p className="mt-2 text-sm leading-6 text-[var(--secondary-text)]">
              {currentCategory?.description}
            </p>

            {isWordsOfLight && (
              <button
                type="button"
                onClick={handleBackFromEnvelope}
                className="mt-4 cursor-pointer rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-xs font-semibold text-[var(--text-h)] transition hover:bg-[var(--surface-soft)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-purple)]"
              >
                ← Back to Words of Light
              </button>
            )}

            {accessStatus === 'checking' && (
              <div className="mt-6 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center text-sm text-[var(--secondary-text)]">
                Checking your access...
              </div>
            )}

            {accessStatus !== 'checking' && accessStatus !== 'approved' && (
              <div className="mt-6 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-7 text-center">
                <span
                  aria-hidden="true"
                  className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[var(--surface-alt)] text-xl text-[var(--accent-purple)]"
                >
                  ♡
                </span>
                <p className="mt-4 text-sm leading-6 text-[var(--secondary-text)]">
                  {accessMessage}
                </p>
                {isRequestable && (
                  <button
                    type="button"
                    onClick={handleAccessRequest}
                    disabled={requestingAccess}
                    className="mt-5 cursor-pointer rounded-full bg-[var(--accent-purple)] px-5 py-2.5 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {requestingAccess ? 'Sending request...' : 'Request Access'}
                  </button>
                )}
                {accessStatus === 'error' && (
                  <button
                    type="button"
                    onClick={loadAccessStatus}
                    className="mt-5 cursor-pointer rounded-full bg-[var(--accent-purple)] px-5 py-2.5 text-sm font-semibold text-white"
                  >
                    Try again
                  </button>
                )}
                {accessError && accessStatus !== 'error' && (
                  <p role="alert" className="mt-3 text-xs text-red-600">
                    {accessError}
                  </p>
                )}
              </div>
            )}

            {accessStatus === 'approved' && loading && (
              <div className="mt-6 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center text-sm text-[var(--secondary-text)]">
                Preparing your card...
              </div>
            )}

            {accessStatus === 'approved' &&
              !loading &&
              contentError && (
                <div
                  role="alert"
                  className="mt-6 rounded-2xl border border-red-200 bg-red-50 p-6 text-center text-sm text-red-600"
                >
                  <p>{contentError}</p>
                  <button
                    type="button"
                    onClick={() => setReloadKey((key) => key + 1)}
                    className="mt-4 cursor-pointer rounded-full bg-[var(--accent-purple)] px-5 py-2 text-xs font-semibold text-white"
                  >
                    Try again
                  </button>
                </div>
              )}

            {accessStatus === 'approved' &&
              !loading &&
              !contentError &&
              images.length === 0 && (
                <div className="mt-6 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
                  <span aria-hidden="true" className="text-3xl text-[var(--accent-purple)]">
                    ✦
                  </span>
                  <h3 className="mt-3 text-lg font-semibold text-[var(--text-h)]">
                    Coming Soon
                  </h3>
                  <p className="mt-2 text-sm text-[var(--secondary-text)]">
                    There are no published cards here just yet.
                  </p>
                </div>
              )}

            {accessStatus === 'approved' &&
              !loading &&
              !contentError &&
              currentImage && (
                <EnvelopeAnimation
                  image={currentImage}
                  title={currentCategory?.title}
                  onNext={handleNext}
                  onBack={handleBackFromEnvelope}
                  playMusic={
                    selectedCategory === 'letters' ||
                    selectedCategory === 'wish-cards'
                  }
                />
              )}
          </>
        )}
      </section>
    </div>
  )
}

export default FutureContentViewer
