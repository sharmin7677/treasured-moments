import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Swal from 'sweetalert2'
import { useAuth } from '../contexts/AuthContext.jsx'
import { getVideos } from '../services/mediaService.js'

const API_URL = 'https://treasured-moments.vercel.app'

function Videos() {
  const { user } = useAuth()
  const navigate = useNavigate()

  const [accessStatus, setAccessStatus] = useState('checking')
  const [loading, setLoading] = useState(true)
  const [videos, setVideos] = useState([])
  const [videosLoading, setVideosLoading] = useState(true)
  const [videosError, setVideosError] = useState('')

  // Check user's access status
  useEffect(() => {
    if (!user?.uid) {
      setAccessStatus('none')
      setLoading(false)
      return
    }

    const checkAccess = async () => {
      try {
        const response = await fetch(
          `${API_URL}/api/access/status/${encodeURIComponent(user.uid)}`
        )

        if (!response.ok) {
          throw new Error('Failed to check access')
        }

        const data = await response.json()

        setAccessStatus(data.accessStatus || 'none')
      } catch (error) {
        console.error('Videos access check failed:', error)
        setAccessStatus('error')
      } finally {
        setLoading(false)
      }
    }

    checkAccess()
  }, [user])

  // Handle access result
  useEffect(() => {
    if (loading || accessStatus === 'checking') {
      return
    }

    if (!user?.uid) {
      navigate('/')
      return
    }

    // Approved → stay on Videos page
    if (accessStatus === 'approved') {
      return
    }

    // Pending
    if (accessStatus === 'pending') {
      Swal.fire({
        icon: 'info',
        title: 'Request Still Pending ⏳',
        text: 'Your access request is still waiting for approval.',
        confirmButtonText: 'Okay',
        confirmButtonColor: '#d9466f',
      }).then(() => {
        navigate('/home')
      })

      return
    }

    // Error
    if (accessStatus === 'error') {
      Swal.fire({
        icon: 'error',
        title: 'Something Went Wrong',
        text: 'We could not verify your access right now.',
        confirmButtonText: 'Back Home',
        confirmButtonColor: '#d9466f',
      }).then(() => {
        navigate('/home')
      })

      return
    }

    // No access
    navigate('/home')
  }, [accessStatus, loading, navigate, user])

  const loadVideos = useCallback(async (signal) => {
    if (!user) {
      setVideos([])
      setVideosLoading(false)
      return
    }

    setVideosLoading(true)
    setVideosError('')

    try {
      const response = await getVideos(user, signal)

      if (signal?.aborted) {
        return
      }

      const seen = new Set()
      const uniqueVideos = (Array.isArray(response?.data) ? response.data : [])
        .filter((video) => {
          const key = video.publicId || video.url || String(video._id || '')

          if (!key) {
            return false
          }

          if (seen.has(key)) {
            return false
          }

          seen.add(key)
          return true
        })

      setVideos(uniqueVideos)
    } catch (error) {
      if (error?.name !== 'AbortError') {
        console.error('Uploaded videos could not be loaded:', error)
        setVideosError(error.message || 'Could not load uploaded videos.')
      }
    } finally {
      if (!signal?.aborted) {
        setVideosLoading(false)
      }
    }
  }, [user])

  useEffect(() => {
    if (accessStatus !== 'approved') {
      return undefined
    }

    const controller = new AbortController()
    const refreshVideos = () => loadVideos(controller.signal)

    loadVideos(controller.signal)
    window.addEventListener('focus', refreshVideos)

    return () => {
      controller.abort()
      window.removeEventListener('focus', refreshVideos)
    }
  }, [accessStatus, loadVideos])

  // Loading screen
  if (loading || accessStatus === 'checking') {
    return (
      <main className="min-h-screen bg-[var(--bg)] px-4 py-20 sm:px-6 lg:px-8">
        <div className="mx-auto flex min-h-[50vh] max-w-6xl items-center justify-center">
          <div className="text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-2xl shadow-sm">
              🎥
            </div>

            <p className="mt-5 text-sm font-medium text-[var(--secondary-text)]">
              Opening our videos...
            </p>
          </div>
        </div>
      </main>
    )
  }

  // Don't render anything if access isn't approved
  if (accessStatus !== 'approved') {
    return null
  }

  return (
    <main className="min-h-screen bg-[var(--bg)] px-4 py-14 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">

        {/* Page Header */}
        <header className="mb-10 text-center">
          <p className="text-sm font-semibold uppercase tracking-[0.35em] text-[var(--accent-purple)]">
            Our Videos 🎥
          </p>

          <h1 className="mt-3 text-4xl font-semibold text-[var(--text-h)] sm:text-5xl">
            Little moments in motion.
          </h1>

          <p className="mx-auto mt-4 max-w-2xl text-sm leading-7 text-[var(--secondary-text)] sm:text-base">
            A collection of videos from our favorite little moments,
            laughs, adventures, and memories.
          </p>
        </header>

        {/* Video Grid */}
        <section>
          {videosLoading ? (
            <p
              className="rounded-[1.5rem] border border-[var(--border)] bg-[var(--surface)] p-8 text-center text-sm text-[var(--secondary-text)]"
              role="status"
            >
              Loading uploaded videos...
            </p>
          ) : videosError ? (
            <div
              className="rounded-[1.5rem] border border-red-200 bg-red-50 p-6 text-center text-sm text-red-700"
              role="alert"
            >
              <p>{videosError}</p>
              <button
                type="button"
                onClick={() => loadVideos()}
                className="mt-4 rounded-lg bg-[var(--accent-purple)] px-4 py-2 text-xs font-semibold text-white"
              >
                Try again
              </button>
            </div>
          ) : videos.length === 0 ? (
            <p
              className="rounded-[1.5rem] border border-[var(--border)] bg-[var(--surface)] p-8 text-center text-sm text-[var(--secondary-text)]"
              role="status"
            >
              No videos have been uploaded yet.
            </p>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {videos.map((video) => (
                <article
                  key={String(video._id || video.publicId || video.url)}
                  className="group overflow-hidden rounded-[1.75rem] border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-md"
                >
                  <div className="relative aspect-video overflow-hidden rounded-[1.5rem] bg-[var(--surface-soft)]">
                    {video.url ? (
                      <video
                        src={video.url}
                        className="h-full w-full object-contain"
                        controls
                        preload="metadata"
                        playsInline
                        aria-label={video.title || 'Uploaded video'}
                      >
                        Your browser does not support video playback.
                      </video>
                    ) : (
                      <p
                        className="flex h-full items-center justify-center px-4 text-center text-sm text-[var(--secondary-text)]"
                        role="alert"
                      >
                        This video has no playback URL.
                      </p>
                    )}
                  </div>

                  <div className="mt-4">
                    <div className="flex items-start justify-between gap-3">
                      <h2 className="text-base font-semibold text-[var(--text-h)]">
                        {video.title || 'Untitled video'}
                      </h2>

                      <span className="shrink-0 rounded-full bg-[var(--surface-soft)] px-2.5 py-1 text-[10px] font-semibold text-[var(--accent-purple)]">
                        Video
                      </span>
                    </div>

                    <p className="mt-2 text-sm leading-6 text-[var(--secondary-text)]">
                      {video.description || 'A video from our treasured moments.'}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Bottom Message */}
        <div className="mt-12 rounded-[1.75rem] border border-[var(--border)] bg-[var(--surface-soft)] px-6 py-8 text-center">
          <p className="text-lg font-semibold text-[var(--text-h)]">
            Some moments deserve to move forever. ❤️
          </p>

          <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-[var(--secondary-text)]">
            More little videos will find their way into our vault as
            new memories are created.
          </p>
        </div>

      </div>
    </main>
  )
}

export default Videos