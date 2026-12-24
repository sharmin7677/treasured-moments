import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'

// birthday-heart-animation.mp3 is ~29s; the particle-heart formation is 5.6s
// (1.8s with reduced motion), so a single non-looping playback covers it.
// birthday-letter-music.mp3 is ~12s and must loop for longer letters and cards.
const TRACKS = {
  heart: {
    src: '/audio/birthday-heart-animation.mp3',
    loop: false,
    volume: 0.45,
  },
  letter: {
    src: '/audio/birthday-letter-music.mp3',
    loop: true,
    volume: 0.45,
  },
}

const FADE_INTERVAL_MS = 50

const BirthdayMusicContext = createContext(null)

function BirthdayMusicProvider({ children }) {
  const audioRef = useRef(null)
  const fadeIntervalRef = useRef(null)
  const fadeResolveRef = useRef(null)
  const generationRef = useRef(0)
  const gestureRetryRef = useRef(null)
  const isMutedRef = useRef(false)

  const [isMuted, setIsMuted] = useState(false)
  const [isPlaying, setIsPlaying] = useState(false)

  const clearFade = useCallback(() => {
    if (fadeIntervalRef.current !== null) {
      window.clearInterval(fadeIntervalRef.current)
      fadeIntervalRef.current = null
    }

    if (fadeResolveRef.current) {
      fadeResolveRef.current()
      fadeResolveRef.current = null
    }
  }, [])

  const clearGestureRetry = useCallback(() => {
    const pending = gestureRetryRef.current
    if (!pending) return

    window.removeEventListener('pointerdown', pending.handler)
    window.removeEventListener('keydown', pending.handler)
    gestureRetryRef.current = null
  }, [])

  const resetPlayback = useCallback((audio) => {
    audio.pause()
    audio.loop = false
    audio.removeAttribute('src')
    try {
      audio.load()
    } catch {
      // Ignore errors when detaching an unloaded media source.
    }
    setIsPlaying(false)
  }, [])

  useEffect(() => {
    isMutedRef.current = isMuted
    if (audioRef.current) {
      audioRef.current.muted = isMuted
    }
  }, [isMuted])

  useEffect(
    () => () => {
      generationRef.current += 1
      clearFade()
      clearGestureRetry()
      if (audioRef.current) {
        resetPlayback(audioRef.current)
      }
    },
    [clearFade, clearGestureRetry, resetPlayback],
  )

  const stop = useCallback(() => {
    generationRef.current += 1
    clearFade()
    clearGestureRetry()
    if (audioRef.current) {
      resetPlayback(audioRef.current)
    }
  }, [clearFade, clearGestureRetry, resetPlayback])

  const playTrack = useCallback(
    (trackName) => {
      const audio = audioRef.current
      const track = TRACKS[trackName]

      if (!audio || !track) return

      // Always stop and reset the previous track before starting another one.
      generationRef.current += 1
      const generation = generationRef.current
      clearFade()
      clearGestureRetry()
      resetPlayback(audio)

      audio.src = track.src
      audio.loop = track.loop
      audio.muted = isMutedRef.current
      audio.volume = track.volume
      audio.load()

      const attemptPlay = () => {
        if (generationRef.current !== generation) return

        const result = audio.play()

        if (result && typeof result.catch === 'function') {
          result.catch((error) => {
            if (generationRef.current !== generation) return

            // Browser autoplay policy can block the heart track before the
            // visitor has interacted. Retry on their first gesture, but only
            // while this stage is still active.
            if (error?.name === 'NotAllowedError' && !gestureRetryRef.current) {
              const handler = () => {
                clearGestureRetry()
                attemptPlay()
              }

              gestureRetryRef.current = { handler }
              window.addEventListener('pointerdown', handler)
              window.addEventListener('keydown', handler)
            } else {
              console.warn(`Could not play ${trackName} music:`, error)
            }
          })
        }
      }

      attemptPlay()
    },
    [clearFade, clearGestureRetry, resetPlayback],
  )

  const fadeOutAndStop = useCallback(
    (durationMs = 1200) =>
      new Promise((resolve) => {
        const audio = audioRef.current

        if (!audio || audio.paused) {
          resolve()
          return
        }

        generationRef.current += 1
        const generation = generationRef.current
        clearFade()
        clearGestureRetry()
        fadeResolveRef.current = resolve

        const startVolume = audio.volume
        const startedAt = performance.now()

        fadeIntervalRef.current = window.setInterval(() => {
          if (generationRef.current !== generation) {
            clearFade()
            return
          }

          const progress = Math.min(
            (performance.now() - startedAt) / durationMs,
            1,
          )
          audio.volume = Math.max(0, startVolume * (1 - progress))

          if (progress === 1) {
            clearFade()
            resetPlayback(audio)
            audio.volume = TRACKS.heart.volume
          }
        }, FADE_INTERVAL_MS)
      }),
    [clearFade, clearGestureRetry, resetPlayback],
  )

  const toggleMute = useCallback(() => {
    setIsMuted((muted) => !muted)
  }, [])

  const value = useMemo(
    () => ({
      isMuted,
      isPlaying,
      toggleMute,
      playTrack,
      fadeOutAndStop,
      stop,
    }),
    [isMuted, isPlaying, toggleMute, playTrack, fadeOutAndStop, stop],
  )

  return (
    <BirthdayMusicContext.Provider value={value}>
      {children}
      <audio
        ref={audioRef}
        preload="none"
        muted={isMuted}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => setIsPlaying(false)}
        onError={() => {
          if (audioRef.current?.getAttribute('src')) {
            console.warn('Birthday music could not be loaded.')
          }
        }}
      />
    </BirthdayMusicContext.Provider>
  )
}

function useBirthdayMusic() {
  const context = useContext(BirthdayMusicContext)
  if (!context) {
    throw new Error('useBirthdayMusic must be used within BirthdayMusicProvider')
  }
  return context
}

export { BirthdayMusicProvider, useBirthdayMusic }
