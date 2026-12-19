import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'

import { getBirthdayWish } from '../services/birthdayWishService.js'

const WRITING_MS_PER_CHARACTER = 120
const PEN_MOVE_DURATION_MS = 100

function heartPoint() {
  const angle = Math.random() * Math.PI * 2
  const radius = Math.sqrt(Math.random())

  return {
    x: 16 * Math.pow(Math.sin(angle), 3) * radius,
    y:
      (13 * Math.cos(angle) -
        5 * Math.cos(2 * angle) -
        2 * Math.cos(3 * angle) -
        Math.cos(4 * angle)) *
      radius,
  }
}

function smoothStep(value) {
  return value * value * (3 - 2 * value)
}

function ParticleHeart({ onFormed }) {
  const canvasRef = useRef(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const context = canvas.getContext('2d')
    const reducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches
    const formationDuration = reducedMotion ? 1800 : 5600
    const particles = Array.from({ length: 600 }, () => {
      const target = heartPoint()

      return {
        heartX: target.x,
        heartY: target.y,
        x: 0,
        y: 0,
        scatterX: 0,
        scatterY: 0,
        size: 0.65 + Math.random() * 1.05,
        alpha: 0.4 + Math.random() * 0.5,
      }
    })
    let frameId
    let startTime
    let initialized = false
    let didCompleteFormation = false

    const resize = () => {
      const bounds = canvas.getBoundingClientRect()
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 2)

      canvas.width = Math.max(1, Math.round(bounds.width * pixelRatio))
      canvas.height = Math.max(1, Math.round(bounds.height * pixelRatio))
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0)

      if (!initialized) {
        particles.forEach((particle) => {
          particle.scatterX = Math.random() * bounds.width
          particle.scatterY = Math.random() * bounds.height
          particle.x = particle.scatterX
          particle.y = particle.scatterY
        })
        initialized = true
      }
    }

    const draw = (timestamp) => {
      if (startTime === undefined) startTime = timestamp

      const width = canvas.clientWidth
      const height = canvas.clientHeight
      const scale = Math.min(width / 36, height / 36)
      const centerX = width / 2
      const centerY = height / 2
      const elapsed = timestamp - startTime
      const progress = Math.min(elapsed / formationDuration, 1)
      const formation = smoothStep(progress)

      context.clearRect(0, 0, width, height)

      particles.forEach((particle, index) => {
        const driftX = reducedMotion
          ? 0
          : Math.sin(elapsed / 1400 + index) * 1.8
        const driftY = reducedMotion
          ? 0
          : Math.cos(elapsed / 1700 + index) * 1.8
        const targetX =
          centerX +
          particle.heartX * scale * formation +
          particle.scatterX * (1 - formation) +
          driftX * formation
        const targetY =
          centerY -
          particle.heartY * scale * formation +
          particle.scatterY * (1 - formation) +
          driftY * formation

        if (reducedMotion && progress === 1) {
          particle.x = targetX
          particle.y = targetY
        } else {
          particle.x += (targetX - particle.x) * 0.035
          particle.y += (targetY - particle.y) * 0.035
        }

        context.fillStyle = `rgba(244, 132, 184, ${particle.alpha})`
        context.beginPath()
        context.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2)
        context.fill()
      })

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
  }, [onFormed])

  return (
    <canvas
      ref={canvasRef}
      className="birthday-heart-canvas"
      role="img"
      aria-label="Tiny pink and white particles gradually gather into a heart"
    />
  )
}

function BirthdayLetter({ wish, visible }) {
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
    if (!visible || !characters.length) return undefined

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
      }
    }, 40)

    return () => window.clearInterval(timer)
  }, [visible, characters.length])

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
}) {
  const [isOpen, setIsOpen] = useState(false)
  const [letterVisible, setLetterVisible] = useState(false)
  const [heartFormed, setHeartFormed] = useState(false)
  const markHeartFormed = useCallback(() => setHeartFormed(true), [])

  useEffect(() => {
    if (!isOpen) return undefined

    const timer = window.setTimeout(() => setLetterVisible(true), 1100)
    return () => window.clearTimeout(timer)
  }, [isOpen])

  return (
    <div className={`birthday-surprise ${isOpen ? 'is-open' : ''}`}>
      <ParticleHeart onFormed={markHeartFormed} />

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
              onClick={() => setIsOpen(true)}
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

      <div className="birthday-envelope" aria-hidden={!isOpen}>
        <div className="birthday-envelope-back" aria-hidden="true" />
        <BirthdayLetter wish={wish} visible={letterVisible} />
        <div className="birthday-envelope-front" aria-hidden="true" />
        <div className="birthday-envelope-flap" aria-hidden="true" />
      </div>

      {isOpen && (
        <p className="birthday-open-caption" aria-live="polite">
          {letterVisible ? 'A little note, written just for you' : 'With love...'}
        </p>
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
