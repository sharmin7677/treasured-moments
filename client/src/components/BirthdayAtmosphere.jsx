import { useEffect, useRef, useState } from 'react'

const viewportEdgeParticles = [
  { left: 3, top: 4, size: 2, delay: 0, duration: 8 },
  { left: 12, top: 2, size: 2, delay: 1.4, duration: 10 },
  { left: 24, top: 6, size: 3, delay: 2.8, duration: 9 },
  { left: 39, top: 3, size: 2, delay: 0.8, duration: 11 },
  { left: 57, top: 5, size: 2, delay: 3.5, duration: 9 },
  { left: 73, top: 2, size: 3, delay: 2, duration: 12 },
  { left: 88, top: 6, size: 2, delay: 1.1, duration: 10 },
  { left: 97, top: 4, size: 2, delay: 2.3, duration: 8 },
  { left: 96, top: 19, size: 2, delay: 3.2, duration: 11 },
  { left: 98, top: 35, size: 3, delay: 1.7, duration: 9 },
  { left: 95, top: 51, size: 2, delay: 0.4, duration: 12 },
  { left: 98, top: 68, size: 2, delay: 2.5, duration: 10 },
  { left: 96, top: 82, size: 3, delay: 1.2, duration: 9 },
  { left: 97, top: 96, size: 2, delay: 3.8, duration: 11 },
  { left: 86, top: 95, size: 2, delay: 2.1, duration: 8 },
  { left: 72, top: 98, size: 3, delay: 0.6, duration: 10 },
  { left: 56, top: 94, size: 2, delay: 1.8, duration: 12 },
  { left: 41, top: 97, size: 2, delay: 3.1, duration: 9 },
  { left: 26, top: 95, size: 3, delay: 0.9, duration: 11 },
  { left: 11, top: 98, size: 2, delay: 2.7, duration: 8 },
  { left: 3, top: 94, size: 2, delay: 1.5, duration: 10 },
  { left: 5, top: 79, size: 3, delay: 3.4, duration: 12 },
  { left: 2, top: 64, size: 2, delay: 0.3, duration: 9 },
  { left: 5, top: 48, size: 2, delay: 2.4, duration: 11 },
  { left: 2, top: 33, size: 3, delay: 1, duration: 8 },
  { left: 5, top: 18, size: 2, delay: 3.6, duration: 10 },
]

function GlobalCornerParticles() {
  return (
    <div className="global-corner-particles" aria-hidden="true">
      {viewportEdgeParticles.map((particle, index) => (
        <span
          className="corner-particle"
          key={index}
          style={{
            left: `${particle.left}%`,
            top: `${particle.top}%`,
            width: `${particle.size}px`,
            height: `${particle.size}px`,
            animationDelay: `${particle.delay}s`,
            animationDuration: `${particle.duration}s`,
          }}
        />
      ))}
    </div>
  )
}

function AmbientBirthdayMusic() {
  const audioRef = useRef(null)
  const [isMuted, setIsMuted] = useState(false)

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return undefined

    audio.volume = 0.14

    let started = false
    let playbackRequested = false

    const startMusic = () => {
      if (started || playbackRequested) return

      playbackRequested = true
      audio.play().then(
        () => {
          started = true
        },
        (error) => {
          playbackRequested = false
          console.error('Could not start the background music.', error)
        },
      )
    }

    window.addEventListener('pointerdown', startMusic)
    window.addEventListener('keydown', startMusic)

    return () => {
      window.removeEventListener('pointerdown', startMusic)
      window.removeEventListener('keydown', startMusic)
      audio.pause()
      audio.currentTime = 0
    }
  }, [])

  return (
    <>
      <audio
        ref={audioRef}
        src="/audio/dreamy-peaceful-piano.mp3"
        loop
        preload="none"
        muted={isMuted}
      />
      <button
        type="button"
        className="birthday-music-control"
        onClick={() => setIsMuted((muted) => !muted)}
        aria-label={isMuted ? 'Unmute background music' : 'Mute background music'}
        aria-pressed={isMuted}
      >
        {isMuted ? 'Unmute music' : 'Mute music'}
      </button>
    </>
  )
}

function BirthdayAtmosphere() {
  return (
    <>
      <GlobalCornerParticles />
      <AmbientBirthdayMusic />
    </>
  )
}

export default BirthdayAtmosphere
