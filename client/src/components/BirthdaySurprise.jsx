import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'

import { getBirthdayWish } from '../services/birthdayWishService.js'
import { submitReceivedWish } from '../services/receivedWishService.js'
import { useAuth } from '../contexts/AuthContext.jsx'
import { useBirthdayMusic } from '../contexts/BirthdayMusicContext.jsx'

const WRITING_MS_PER_CHARACTER = 120
const PEN_MOVE_DURATION_MS = 100

// Custom symmetric SVG heart outline matching the reference silhouette
// (viewBox 0 0 100 100, centered at x = 50, width:height ≈ 1.10).
// Sampling its arc length gives evenly spaced points on the outline only,
// leaving the interior completely hollow.
const HEART_SVG_PATH =
  'M 50 88 C 18 68, 7 48, 7 32 C 7 17, 18 10, 31 10 C 40 10, 47 15, 50 22 C 53 15, 60 10, 69 10 C 82 10, 93 17, 93 32 C 93 48, 82 68, 50 88 Z'
const HEART_SAMPLES = 900
const RIM_PARTICLE_COUNT = 2600
const FLOATER_COUNT = 180
const WAVE_PERIOD_MS = 4500
// Formation begins from a tight cluster slightly left of heart center.
const FORMATION_ORIGIN = { x: -14, y: 2 }
const HEART_COLORS = ['#ff7cb1', '#ff7cb1', '#f484b8', '#ff8ec0', '#e967a3']

function sampleHeartOutline() {
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  path.setAttribute('d', HEART_SVG_PATH)

  const totalLength = path.getTotalLength()
  const step = totalLength / HEART_SAMPLES

  return Array.from({ length: HEART_SAMPLES }, (_, index) => {
    const length = index * step
    const point = path.getPointAtLength(length)
    const before = path.getPointAtLength(
      (length - step * 0.5 + totalLength) % totalLength,
    )
    const after = path.getPointAtLength((length + step * 0.5) % totalLength)

    // Convert SVG coordinates to centered, y-up coordinates.
    const x = point.x - 50
    const y = 50 - point.y
    let tx = after.x - before.x
    let ty = before.y - after.y
    const magnitude = Math.hypot(tx, ty) || 1
    tx /= magnitude
    ty /= magnitude

    let nx = -ty
    let ny = tx
    // Orient the normal outward so floating particles stay outside the heart.
    if (nx * x + ny * (y - 1) < 0) {
      nx = -nx
      ny = -ny
    }

    return { x, y, tx, ty, nx, ny }
  })
}

function easeOutFormation(value) {
  return 1 - Math.pow(1 - value, 2)
}

function circularDistance(a, b) {
  const distance = Math.abs(a - b) % 1
  return Math.min(distance, 1 - distance)
}

function ParticleHeart({ onFormed, onStart }) {
  const canvasRef = useRef(null)

  useEffect(() => {
    onStart?.()

    const canvas = canvasRef.current
    const context = canvas.getContext('2d')
    const samples = sampleHeartOutline()
    const reducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches
    const formationDuration = reducedMotion ? 1800 : 5600

    const createParticle = (isFloater) => ({
      isFloater,
      progress: Math.random(),
      speed: (0.00004 + Math.random() * 0.00009) * (isFloater ? 0.65 : 1),
      direction: Math.random() < 0.82 ? 1 : -1,
      // Dense, soft-edged band around the outline; floaters stay outside it.
      bandOffset: isFloater
        ? 5.5 + Math.random() * 14
        : (Math.random() + Math.random() - 1) * 5.2,
      bandWave: 0.3 + Math.random() * 0.9,
      phase: Math.random() * Math.PI * 2,
      shimmerSpeed: 0.0018 + Math.random() * 0.0038,
      size: isFloater ? 0.5 + Math.random() * 0.9 : 0.75 + Math.random() * 1.1,
      alpha: isFloater ? 0.2 + Math.random() * 0.35 : 0.48 + Math.random() * 0.5,
      glow: 0.2 + Math.random() * 0.8,
      color: HEART_COLORS[Math.floor(Math.random() * HEART_COLORS.length)],
      trail: !isFloater && Math.random() < 0.4,
      spawnDelay: Math.random() * 0.2,
      clusterX: (Math.random() - 0.5) * 7,
      clusterY: (Math.random() - 0.5) * 7,
      x: 0,
      y: 0,
    })

    const particles = [
      ...Array.from({ length: RIM_PARTICLE_COUNT }, () => createParticle(false)),
      ...Array.from({ length: FLOATER_COUNT }, () => createParticle(true)),
    ]
    const originX = FORMATION_ORIGIN.x
    const originY = FORMATION_ORIGIN.y
    let frameId
    let startTime
    let previousTimestamp
    let initialized = false
    let didCompleteFormation = false

    const resize = () => {
      const bounds = canvas.getBoundingClientRect()
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 2)

      canvas.width = Math.max(1, Math.round(bounds.width * pixelRatio))
      canvas.height = Math.max(1, Math.round(bounds.height * pixelRatio))
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0)

      if (!initialized) {
        const scale = Math.min(bounds.width / 104, bounds.height / 104)
        particles.forEach((particle) => {
          particle.x =
            bounds.width / 2 + (originX + particle.clusterX) * scale
          particle.y =
            bounds.height / 2 - (originY + particle.clusterY) * scale
        })
        initialized = true
      }
    }

    const draw = (timestamp) => {
      if (startTime === undefined) startTime = timestamp
      const delta =
        previousTimestamp === undefined
          ? 16
          : Math.min(timestamp - previousTimestamp, 50)
      previousTimestamp = timestamp

      const width = canvas.clientWidth
      const height = canvas.clientHeight
      const scale = Math.min(width / 104, height / 104)
      const centerX = width / 2
      const centerY = height / 2
      const elapsed = timestamp - startTime
      const progress = Math.min(elapsed / formationDuration, 1)
      const wavePosition = (elapsed / WAVE_PERIOD_MS) % 1

      context.clearRect(0, 0, width, height)
      context.globalCompositeOperation = 'lighter'

      particles.forEach((particle) => {
        const localProgress = reducedMotion
          ? 1
          : Math.max(
              0,
              Math.min(
                1,
                (progress - particle.spawnDelay) / (1 - particle.spawnDelay),
              ),
            )
        const formation = easeOutFormation(localProgress)

        if (!reducedMotion) {
          particle.progress =
            (particle.progress +
              particle.speed *
                delta *
                particle.direction *
                (0.3 + 0.7 * formation) +
              1) %
            1
        }

        const sampleIndex = particle.progress * HEART_SAMPLES
        const i0 = Math.floor(sampleIndex) % HEART_SAMPLES
        const i1 = (i0 + 1) % HEART_SAMPLES
        const mix = sampleIndex - Math.floor(sampleIndex)
        const a = samples[i0]
        const b = samples[i1]

        const sx = a.x + (b.x - a.x) * mix
        const sy = a.y + (b.y - a.y) * mix
        const nx = a.nx + (b.nx - a.nx) * mix
        const ny = a.ny + (b.ny - a.ny) * mix
        const tx = a.tx + (b.tx - a.tx) * mix
        const ty = a.ty + (b.ty - a.ty) * mix

        const wave = reducedMotion
          ? 0
          : Math.sin(elapsed * 0.0014 + particle.phase) * particle.bandWave
        const floatDrift =
          particle.isFloater && !reducedMotion
            ? Math.sin(elapsed * 0.0007 + particle.phase) * 5
            : 0
        const offset = (particle.bandOffset + wave + floatDrift) * scale

        const rimX = sx * scale + nx * offset
        const rimY = sy * scale + ny * offset

        // Particles stream out from the upper-left origin cluster and spiral
        // into their flowing positions along the hollow heart band.
        const swirl = (1 - formation) * (reducedMotion ? 0 : 12)
        const startX = (originX + particle.clusterX) * scale
        const startY = (originY + particle.clusterY) * scale
        const heartX =
          startX * (1 - formation) +
          rimX * formation +
          Math.cos(particle.phase + elapsed * 0.001) * swirl +
          tx * swirl * Math.sin(particle.phase)
        const heartY =
          startY * (1 - formation) +
          rimY * formation +
          Math.sin(particle.phase + elapsed * 0.001) * swirl +
          ty * swirl * Math.sin(particle.phase)

        const targetX = centerX + heartX
        const targetY = centerY - heartY

        if (reducedMotion && progress === 1) {
          particle.x = targetX
          particle.y = targetY
        } else {
          particle.x += (targetX - particle.x) * 0.22
          particle.y += (targetY - particle.y) * 0.22
        }

        // A bright wave sweeps around the band, creating glowing clusters.
        const waveBoost = reducedMotion
          ? 1
          : 1 +
            0.85 *
              Math.exp(
                -Math.pow(
                  circularDistance(particle.progress, wavePosition) / 0.11,
                  2,
                ),
              )
        const shimmer = reducedMotion
          ? 0.85
          : 0.65 +
            0.35 * Math.sin(elapsed * particle.shimmerSpeed + particle.phase)
        const alpha = Math.min(
          1,
          particle.alpha * shimmer * waveBoost * (0.35 + 0.65 * formation),
        )
        const radius = particle.size * (0.85 + 0.25 * shimmer)

        context.fillStyle = particle.color

        // Soft glowing halo.
        if (particle.glow > 0.45) {
          context.globalAlpha = alpha * 0.14 * particle.glow
          context.beginPath()
          context.arc(
            particle.x,
            particle.y,
            radius * (2.8 + particle.glow * 2.2),
            0,
            Math.PI * 2,
          )
          context.fill()
        }

        // Subtle glowing trail along the particle's direction of travel.
        if (particle.trail && !reducedMotion && formation > 0.4) {
          const trailLength =
            (1.5 + particle.speed * 30000) * (scale / 4) * particle.direction
          context.strokeStyle = particle.color
          context.globalAlpha = alpha * 0.18
          context.lineWidth = Math.max(0.5, radius * 0.7)
          context.beginPath()
          context.moveTo(
            particle.x - tx * trailLength,
            particle.y + ty * trailLength,
          )
          context.lineTo(particle.x, particle.y)
          context.stroke()
        }

        // Bright particle core.
        context.globalAlpha = alpha
        context.beginPath()
        context.arc(particle.x, particle.y, radius, 0, Math.PI * 2)
        context.fill()
      })

      context.globalAlpha = 1
      context.globalCompositeOperation = 'source-over'

      if (progress === 1 && !didCompleteFormation) {
        didCompleteFormation = true
        onFormed()
      }

      if (!reducedMotion || progress < 1) {
        frameId = window.requestAnimationFrame(draw)
      }
    }

    resize()
    frameId = window.requestAnimationFrame(draw)
    window.addEventListener('resize', resize)

    return () => {
      window.cancelAnimationFrame(frameId)
      window.removeEventListener('resize', resize)
    }
  }, [onFormed, onStart])

  return (
    <canvas
      ref={canvasRef}
      className="birthday-heart-canvas"
      role="img"
      aria-label="Tiny glowing pink particles blooming into and flowing along a hollow heart outline"
    />
  )
}

function BirthdayLetter({ wish, visible, onWritingComplete }) {
  const [written, setWritten] = useState(0)
  const [penPosition, setPenPosition] = useState(null)
  const letterContainerRef = useRef(null)
  const messageRef = useRef(null)
  const characterRefs = useRef([])
  const characterRefCallbacks = useRef([])
  const characters = useMemo(() => {
    const message = wish.replace(/\r\n?/g, '\n')
    const segmenter =
      typeof Intl.Segmenter === 'function'
        ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
        : null

    return segmenter
      ? Array.from(segmenter.segment(message), ({ segment }) => segment)
      : Array.from(message)
  }, [wish])

  useEffect(() => {
    if (!visible) return undefined

    if (!characters.length) {
      onWritingComplete?.()
      return undefined
    }

    const duration = Math.max(
      4000,
      characters.length * WRITING_MS_PER_CHARACTER,
    )
    const startedAt = performance.now()
    const timer = window.setInterval(() => {
      const progress = Math.min((performance.now() - startedAt) / duration, 1)
      const nextWritten = Math.floor(progress * characters.length)

      setWritten(nextWritten)

      if (progress === 1) {
        window.clearInterval(timer)
        onWritingComplete?.()
      }
    }, 40)

    return () => window.clearInterval(timer)
  }, [visible, characters.length, onWritingComplete])

  useLayoutEffect(() => {
    if (!visible || written === 0) return

    const letterContainer = letterContainerRef.current
    const message = messageRef.current
    let characterIndex = Math.min(written, characters.length) - 1

    while (
      characterIndex > 0 &&
      /\s/.test(characters[characterIndex])
    ) {
      characterIndex -= 1
    }

    const character = characterRefs.current[characterIndex]
    if (!letterContainer || !message || !character) return

    const letterBounds = letterContainer.getBoundingClientRect()
    let characterBounds = character.getBoundingClientRect()
    const scrollPadding = 24

    if (characterBounds.bottom > letterBounds.bottom - scrollPadding) {
      letterContainer.scrollTop +=
        characterBounds.bottom - letterBounds.bottom + scrollPadding
    } else if (characterBounds.top < letterBounds.top + scrollPadding) {
      letterContainer.scrollTop -=
        letterBounds.top + scrollPadding - characterBounds.top
    }

    characterBounds = character.getBoundingClientRect()
    const messageBounds = message.getBoundingClientRect()

    setPenPosition({
      left: characterBounds.right - messageBounds.left - 4,
      top: characterBounds.top - messageBounds.top - 23,
    })
  }, [characters, visible, written])

  return (
    <div
      ref={letterContainerRef}
      className={`birthday-letter ${visible ? 'is-visible' : ''}`}
      role="status"
      aria-live="polite"
      aria-label={wish}
    >
      <p
        className="birthday-letter-message"
        ref={messageRef}
        aria-hidden="true"
      >
        {characters.map((character, index) =>
          character === '\n' ? (
            <br key={index} />
          ) : (
            <span
              key={index}
              ref={
                characterRefCallbacks.current[index] ||
                (characterRefCallbacks.current[index] = (element) => {
                  characterRefs.current[index] = element
                })
              }
              className={index < written ? 'is-written' : ''}
            >
              {character}
            </span>
          ),
        )}
        {visible && written < characters.length && penPosition && (
          <span
            className="birthday-writing-pen"
            style={{
              left: `${penPosition.left}px`,
              top: `${penPosition.top}px`,
              transition: `left ${PEN_MOVE_DURATION_MS}ms linear, top ${PEN_MOVE_DURATION_MS}ms linear`,
            }}
            aria-hidden="true"
          />
        )}
      </p>
    </div>
  )
}

function BirthdaySurprise({
  wish = '',
  wishLoading = false,
  wishError = '',
  allowWishSubmission = true,
}) {
  const { user } = useAuth()
  const { playTrack, fadeOutAndStop, stop } = useBirthdayMusic()
  const [isOpen, setIsOpen] = useState(false)
  const [letterVisible, setLetterVisible] = useState(false)
  const [heartFormed, setHeartFormed] = useState(false)
  const [writingComplete, setWritingComplete] = useState(false)
  const [wishPanelOpen, setWishPanelOpen] = useState(false)
  const [wishDraft, setWishDraft] = useState('')
  const [wishSubmitting, setWishSubmitting] = useState(false)
  const [wishSubmitError, setWishSubmitError] = useState('')
  const [wishSent, setWishSent] = useState(false)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true

    return () => {
      mountedRef.current = false
      stop()
    }
  }, [stop])

  // Heart music begins only when the particle-heart formation actually starts.
  const startHeartMusic = useCallback(() => {
    playTrack('heart')
  }, [playTrack])

  // Let the heart track play through formation, then fade it out before
  // revealing the "Tap to open" prompt.
  const markHeartFormed = useCallback(() => {
    fadeOutAndStop(1200).then(() => {
      if (mountedRef.current) {
        setHeartFormed(true)
      }
    })
  }, [fadeOutAndStop])

  const handleOpen = useCallback(() => {
    playTrack('letter')
    setIsOpen(true)
  }, [playTrack])

  const handleWritingComplete = useCallback(() => {
    setWritingComplete(true)
  }, [])

  const handleSendWish = async () => {
    if (wishSubmitting) return

    const message = wishDraft.trim()

    if (!message) {
      setWishSubmitError('Please write your wish before sending.')
      return
    }

    if (!allowWishSubmission) {
      setWishSubmitError('Wish submission is disabled in preview mode.')
      return
    }

    if (!user) {
      setWishSubmitError('You must be signed in to send your wish.')
      return
    }

    setWishSubmitting(true)
    setWishSubmitError('')

    try {
      await submitReceivedWish(user, message)

      if (mountedRef.current) {
        setWishSent(true)
      }
    } catch (error) {
      console.error('Wish submission failed:', error)

      if (mountedRef.current) {
        setWishSubmitError(
          error.message || 'Your wish could not be sent. Please try again.',
        )
      }
    } finally {
      if (mountedRef.current) {
        setWishSubmitting(false)
      }
    }
  }

  useEffect(() => {
    if (!isOpen) return undefined

    const timer = window.setTimeout(() => setLetterVisible(true), 1100)
    return () => window.clearTimeout(timer)
  }, [isOpen])

  return (
    <div className={`birthday-surprise ${isOpen ? 'is-open' : ''}`}>
      <ParticleHeart onStart={startHeartMusic} onFormed={markHeartFormed} />

      {heartFormed && !isOpen && (
        <div className="birthday-tap-prompt">
          {wishLoading ? (
            <p role="status">Loading the saved birthday wish...</p>
          ) : wishError ? (
            <p role="alert">{wishError}</p>
          ) : wish.trim() ? (
            <button
              type="button"
              className="birthday-tap-button"
              onClick={handleOpen}
            >
              TAP TO OPEN
            </button>
          ) : (
            <p role="status">
              The birthday wish is not available yet. Please ask the admin to
              add one.
            </p>
          )}
        </div>
      )}

      {!wishPanelOpen && (
        <>
          <div className="birthday-envelope" aria-hidden={!isOpen}>
            <div className="birthday-envelope-back" aria-hidden="true" />
            <BirthdayLetter
              wish={wish}
              visible={letterVisible}
              onWritingComplete={handleWritingComplete}
            />
            <div className="birthday-envelope-front" aria-hidden="true" />
            <div className="birthday-envelope-flap" aria-hidden="true" />
          </div>

          {isOpen && (
            <p className="birthday-open-caption" aria-live="polite">
              {letterVisible
                ? 'A little note, written just for you'
                : 'With love...'}
            </p>
          )}

          {writingComplete && (
            <div className="birthday-wish-cta">
              <button
                type="button"
                className="birthday-wish-cta-button"
                onClick={() => setWishPanelOpen(true)}
              >
                Now It&apos;s Your Turn! 💗
              </button>
            </div>
          )}
        </>
      )}

      {wishPanelOpen && (
        <div
          className="birthday-wish-panel"
          role="region"
          aria-labelledby="birthday-wish-title"
        >
          {wishSent ? (
            <p className="birthday-wish-confirmation" role="status">
              May your wishes find their way to reality. Keep dreaming, keep
              smiling! 💗
            </p>
          ) : (
            <>
              <h3 id="birthday-wish-title" className="birthday-wish-title">
                Make a Wish ✨
              </h3>
              <p className="birthday-wish-description">
                I&apos;ve made a wish for you. Now, it&apos;s your turn to make
                one!
              </p>
              <textarea
                className="birthday-wish-textarea"
                aria-label="Write your wish"
                rows={4}
                value={wishDraft}
                onChange={(event) => {
                  setWishDraft(event.target.value)
                  if (wishSubmitError) setWishSubmitError('')
                }}
                disabled={wishSubmitting}
                placeholder="Write your wish here..."
              />
              {wishSubmitError && (
                <p className="birthday-wish-error" role="alert">
                  {wishSubmitError}
                </p>
              )}
              {wishSubmitting && (
                <p className="birthday-wish-sending" role="status">
                  Sending your wish...
                </p>
              )}
              <button
                type="button"
                className="birthday-wish-send-button"
                onClick={handleSendWish}
                disabled={wishSubmitting}
              >
                Send My Wish 💌
              </button>
            </>
          )}
        </div>
      )}
    </div>
  )
}

function LiveBirthdaySurprise({ user }) {
  const [wish, setWish] = useState('')
  const [wishLoading, setWishLoading] = useState(true)
  const [wishError, setWishError] = useState('')

  useEffect(() => {
    const controller = new AbortController()

    const loadWish = async () => {
      try {
        setWishLoading(true)
        setWishError('')
        const response = await getBirthdayWish(user, controller.signal)
        setWish(response?.data?.message || '')
      } catch (error) {
        if (error.name !== 'AbortError') {
          console.error('Birthday wish loading failed:', error)
          setWishError('The birthday wish could not be loaded.')
        }
      } finally {
        if (!controller.signal.aborted) {
          setWishLoading(false)
        }
      }
    }

    loadWish()
    return () => controller.abort()
  }, [user])

  return (
    <BirthdaySurprise
      wish={wish}
      wishLoading={wishLoading}
      wishError={wishError}
    />
  )
}

export { LiveBirthdaySurprise }
export default BirthdaySurprise
