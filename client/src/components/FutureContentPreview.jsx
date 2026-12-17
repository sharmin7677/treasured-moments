import { useRef, useState } from 'react'

import FutureContentViewer from './FutureContentViewer.jsx'

const previews = [
  { id: 'letters', category: 'letters', title: 'Letters', emoji: '💌', description: 'Little words that keep us close.' },
  { id: 'wish-cards', category: 'wish-cards', title: 'Wish Cards', emoji: '🎁', description: 'Wishes made for the days ahead.' },
  { id: 'sorry-cards', category: 'sorry-cards', title: 'Sorry Cards', emoji: '🥺', description: 'Soft apologies and gentle care.' },
  { id: 'fun-stuff', category: 'words-of-light', title: 'Words of Light', emoji: '✨', description: 'A little light for your heart.' },
]

function FutureContentPreview() {
  const [selectedCategory, setSelectedCategory] = useState('')
  const triggerRef = useRef(null)

  const closeViewer = () => {
    setSelectedCategory('')
    window.requestAnimationFrame(() => triggerRef.current?.focus())
  }

  return (
    <>
      <section id="wish-sorry-fun" className="px-4 py-14 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-6xl space-y-6">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.35em] text-[var(--accent-purple)]">💌 Letters & Cards</p>
            <h3 className="mt-2 text-3xl font-semibold text-[var(--text-h)]">Wish cards, sorry notes, and joyful keepsakes.</h3>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {previews.map((item) => (
              <button
                key={item.id}
                id={item.id}
                type="button"
                onClick={(event) => {
                  triggerRef.current = event.currentTarget
                  setSelectedCategory(item.category)
                }}
                aria-haspopup="dialog"
                className="group cursor-pointer rounded-[1.75rem] border border-[var(--border)] bg-[var(--surface)] p-6 text-left shadow-sm transition duration-200 hover:-translate-y-1 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-[var(--accent-purple)] focus:ring-offset-2"
              >
                <span aria-hidden="true" className="block text-3xl transition-transform duration-200 group-hover:scale-105">
                  {item.emoji}
                </span>
                <span className="mt-4 block text-lg font-semibold text-[var(--text-h)]">{item.title}</span>
                <span className="mt-2 block text-sm leading-6 text-[var(--secondary-text)]">{item.description}</span>
                <span className="mt-4 inline-flex items-center gap-2 text-xs font-semibold text-[var(--accent-purple)]">
                  Explore <span aria-hidden="true">→</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {selectedCategory && (
        <FutureContentViewer
          category={selectedCategory}
          onClose={closeViewer}
        />
      )}
    </>
  )
}

export default FutureContentPreview
