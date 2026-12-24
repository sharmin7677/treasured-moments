import { useCallback, useEffect, useState } from 'react'
import Swal from 'sweetalert2'

import {
  deleteReceivedWish,
  getReceivedWishes,
  markReceivedWishRead,
} from '../services/receivedWishService.js'

const formatWishDateTime = (wish) => {
  const raw = wish?.createdAt ||
    (wish?.submissionDate && wish?.submissionTime
      ? `${wish.submissionDate}T${wish.submissionTime}Z`
      : '')

  const date = raw ? new Date(raw) : null

  if (!date || Number.isNaN(date.getTime())) {
    return {
      date: wish?.submissionDate || 'Unknown date',
      time: wish?.submissionTime || '',
    }
  }

  return {
    date: date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }),
    time: date.toLocaleTimeString('en-US', {
      hour: 'numeric',
      minute: '2-digit',
    }),
  }
}

function ReceivedWishes({ user, onUnreadChange }) {
  const [wishes, setWishes] = useState([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const loadWishes = useCallback(async (signal, silent = false) => {
    try {
      if (!silent) {
        setLoading(true)
        setError('')
      }

      const response = await getReceivedWishes(user, signal)

      if (signal?.aborted) return

      const list = Array.isArray(response?.wishes)
        ? response.wishes
        : []

      setError('')
      setWishes(list)
      onUnreadChange?.(
        response?.unreadCount ?? list.filter((w) => !w.read).length,
      )
    } catch (loadError) {
      if (loadError?.name !== 'AbortError') {
        console.error('Received wishes could not be loaded:', loadError)
        setError(loadError.message || 'Could not load received wishes.')
      }
    } finally {
      if (!signal?.aborted) {
        setLoading(false)
      }
    }
  }, [user, onUnreadChange])

  useEffect(() => {
    const controller = new AbortController()
    loadWishes(controller.signal)
    return () => controller.abort()
  }, [loadWishes])

  const markAsRead = async (wish) => {
    if (busyId || wish.read) return

    setBusyId(wish._id)
    setError('')
    setNotice('')

    try {
      await markReceivedWishRead(user, wish._id)
      await loadWishes(undefined, true)
      setNotice('Wish marked as read.')
    } catch (markError) {
      console.error('Marking wish as read failed:', markError)
      setError(markError.message || 'Could not mark the wish as read.')
    } finally {
      setBusyId('')
    }
  }

  const removeWish = async (wish) => {
    const confirmation = await Swal.fire({
      icon: 'warning',
      title: 'Delete this wish?',
      text: 'This wish will be permanently removed from your received wishes.',
      showCancelButton: true,
      confirmButtonText: 'Delete wish',
      cancelButtonText: 'Keep wish',
      confirmButtonColor: '#b04d70',
    })

    if (!confirmation.isConfirmed) return

    setBusyId(wish._id)
    setError('')
    setNotice('')

    try {
      await deleteReceivedWish(user, wish._id)
      await loadWishes(undefined, true)
      setNotice('Wish deleted.')
    } catch (deleteError) {
      console.error('Wish deletion failed:', deleteError)
      setError(deleteError.message || 'Could not delete the wish.')
    } finally {
      setBusyId('')
    }
  }

  const total = wishes.length
  const unread = wishes.filter((wish) => wish.read !== true).length

  return (
    <div className="space-y-6">
      <section className="rounded-[1.75rem] border border-[var(--border)] bg-[var(--surface)] p-6 shadow-sm sm:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.3em] text-[var(--accent-purple)]">
              Admin section
            </p>
            <h2 className="mt-3 font-serif text-3xl font-semibold text-[var(--text-h)]">
              Received Wishes
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--secondary-text)]">
              Every wish your friend sends after opening the birthday surprise
              is saved here, with the date and time it was sent.
            </p>
          </div>

          <button
            type="button"
            onClick={() => loadWishes(undefined, true)}
            disabled={loading}
            className="w-fit rounded-full border border-pink-200 bg-pink-50 px-5 py-2.5 text-sm font-semibold text-pink-800 transition hover:bg-pink-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? 'Refreshing...' : 'Refresh wishes'}
          </button>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <div className="rounded-2xl border border-pink-200/70 bg-pink-50/80 p-4">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--accent-purple)]">
              Total wishes
            </p>
            <p className="mt-2 font-serif text-3xl font-semibold text-[var(--text-h)]">
              {total}
            </p>
          </div>

          <div className="rounded-2xl border border-pink-200/70 bg-[#fff6f9] p-4">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--accent-purple)]">
              Unread wishes
            </p>
            <div className="mt-2 flex items-center gap-3">
              <p className="font-serif text-3xl font-semibold text-[var(--text-h)]">
                {unread}
              </p>
              {unread > 0 && (
                <span className="rounded-full bg-[var(--accent-pink)] px-3 py-1 text-xs font-semibold text-white">
                  New
                </span>
              )}
            </div>
          </div>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-pink-300 bg-pink-50 p-4 text-sm font-medium text-[#b04d70]"
        >
          {error}
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="rounded-2xl border border-pink-200 bg-[#fff6f9] p-4 text-sm font-medium text-[var(--text-h)]"
        >
          {notice}
        </div>
      )}

      <section className="space-y-4">
        {loading && !wishes.length ? (
          <div className="rounded-[1.75rem] border border-[var(--border)] bg-[var(--surface)] p-8 text-center text-sm text-[var(--secondary-text)] shadow-sm">
            Loading received wishes...
          </div>
        ) : !wishes.length ? (
          <div className="rounded-[1.75rem] border border-[var(--border)] bg-[var(--surface)] p-8 text-center shadow-sm">
            <p className="font-serif text-2xl font-semibold text-[var(--text-h)]">
              No wishes yet 💌
            </p>
            <p className="mt-2 text-sm text-[var(--secondary-text)]">
              When your friend sends a wish, it will appear here.
            </p>
          </div>
        ) : (
          wishes.map((wish) => {
            const { date, time } = formatWishDateTime(wish)
            const isUnread = wish.read !== true
            const isBusy = busyId === wish._id

            return (
              <article
                key={wish._id}
                className={`rounded-[1.5rem] border p-5 shadow-sm sm:p-6 ${
                  isUnread
                    ? 'border-pink-300/80 bg-[#fff6f9]'
                    : 'border-[var(--border)] bg-[var(--surface)]'
                }`}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        isUnread
                          ? 'bg-[var(--accent-pink)] text-white'
                          : 'bg-pink-100 text-pink-800'
                      }`}
                    >
                      {isUnread ? 'Unread' : 'Read'}
                    </span>
                    {(date || time) && (
                      <span className="text-xs font-medium text-[var(--secondary-text)]">
                        {date}
                        {time ? ` · ${time}` : ''}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {isUnread && (
                      <button
                        type="button"
                        onClick={() => markAsRead(wish)}
                        disabled={Boolean(busyId)}
                        className="rounded-full border border-pink-200 bg-pink-50 px-4 py-2 text-xs font-semibold text-pink-800 transition hover:bg-pink-100 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        Mark as read
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => removeWish(wish)}
                      disabled={Boolean(busyId)}
                      className="rounded-full border border-pink-200 bg-white px-4 py-2 text-xs font-semibold text-[#b04d70] transition hover:bg-pink-50 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {isBusy ? 'Please wait...' : 'Delete'}
                    </button>
                  </div>
                </div>

                <p className="mt-4 whitespace-pre-wrap break-words text-sm leading-7 text-[var(--text-h)]">
                  {wish.message}
                </p>
              </article>
            )
          })
        )}
      </section>
    </div>
  )
}

export default ReceivedWishes
