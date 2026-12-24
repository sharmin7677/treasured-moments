import { useEffect, useState } from 'react'

import { useBirthdayMusic } from '../contexts/BirthdayMusicContext.jsx'

function EnvelopeCardImage({ image, title }) {
  const [imageLoaded, setImageLoaded] = useState(false)
  const [imageBroken, setImageBroken] = useState(false)

  if (imageBroken) {
    return (
      <div className="envelope-image-error" role="alert">
        <p className="font-semibold text-[var(--text-h)]">
          This image could not be loaded.
        </p>
        <p className="mt-2 text-sm text-[var(--secondary-text)]">
          Try the next card or return to the category.
        </p>
      </div>
    )
  }

  return (
    <>
      <img
        src={image?.imageUrl}
        alt={image?.altText || `${title || 'Image card'}`}
        onLoad={() => setImageLoaded(true)}
        onError={() => setImageBroken(true)}
        className={`envelope-card-image ${
          imageLoaded ? 'is-loaded' : 'is-loading'
        }`}
      />
      {!imageLoaded && (
        <p className="envelope-image-loading">
          Loading card image...
        </p>
      )}
    </>
  )
}

function EnvelopeAnimation({ image, title, onNext, onBack, playMusic = false }) {
  const [isOpen, setIsOpen] = useState(false)
  const { playTrack, stop } = useBirthdayMusic()

  useEffect(() => {
    if (!playMusic) return undefined
    return () => stop()
  }, [playMusic, stop])

  // Music starts only on an intentional card-open interaction.
  const handleOpen = () => {
    if (playMusic) playTrack('letter')
    setIsOpen(true)
  }

  // Switching cards stops the previous playback before starting the new one.
  const handleNext = () => {
    if (playMusic && isOpen) {
      playTrack('letter')
    }
    onNext?.()
  }

  const handleBack = () => {
    if (playMusic) stop()
    onBack?.()
  }

  return (
    <div className="mt-6">
      <div className={`envelope-scene ${isOpen ? 'is-open' : ''}`}>
        <div className="envelope-shadow" aria-hidden="true" />
        <div className="envelope-body" aria-hidden="true">
          <div className="envelope-flap" />
          <div className="envelope-pocket" />
        </div>

        <div className="envelope-card" aria-live="polite">
          <EnvelopeCardImage
            key={image?._id || image?.imageUrl}
            image={image}
            title={title}
          />
        </div>

        {!isOpen && (
          <button
            type="button"
            onClick={handleOpen}
            className="envelope-open-button"
            aria-label={`Open ${title || 'image card'} envelope`}
          >
            Open your card <span aria-hidden="true">💌</span>
          </button>
        )}
      </div>

      {!isOpen && (
        <p className="mt-3 text-center text-sm text-[var(--secondary-text)]">
          A little surprise is waiting inside.
        </p>
      )}

      {isOpen && (
        <div className="mt-4 flex flex-col-reverse justify-between gap-3 sm:flex-row">
          <button
            type="button"
            onClick={handleBack}
            className="cursor-pointer rounded-full border border-[var(--border)] bg-[var(--surface-soft)] px-5 py-2.5 text-sm font-semibold text-[var(--text-h)] transition hover:bg-[var(--surface-alt)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-purple)]"
          >
            ← Back
          </button>
          <button
            type="button"
            onClick={handleNext}
            className="cursor-pointer rounded-full bg-[var(--accent-purple)] px-6 py-2.5 text-sm font-semibold text-white transition hover:-translate-y-0.5 hover:opacity-95 focus:outline-none focus:ring-2 focus:ring-[var(--accent-purple)] focus:ring-offset-2"
          >
            Next card →
          </button>
        </div>
      )}
    </div>
  )
}

export default EnvelopeAnimation
