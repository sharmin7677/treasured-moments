import { useEffect, useRef, useState } from 'react'

const cornerParticles = [
  { left: 18, top: 16, size: 2, delay: 0, duration: 8 },
  { left: 42, top: 34, size: 3, delay: 1.4, duration: 10 },
  { left: 68, top: 20, size: 2, delay: 2.8, duration: 9 },
  { left: 28, top: 62, size: 2, delay: 0.8, duration: 11 },
  { left: 75, top: 70, size: 3, delay: 3.5, duration: 9 },
  { left: 52, top: 84, size: 2, delay: 2, duration: 12 },
]

function GlobalCornerParticles() {
  return (
    <div className="global-corner-particles" aria-hidden="true">
      {['top-left', 'top-right', 'bottom-left', 'bottom-right'].map((corner) => (
        <div className={`corner-particle-cluster ${corner}`} key={corner}>
          {cornerParticles.map((particle, index) => (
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
