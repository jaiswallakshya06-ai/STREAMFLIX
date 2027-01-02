import { getWeekendDayName } from '../data/weekendMovies'
import './WeekendMoviePicks.css'

function WeekendBannerPopup({
  showPopup,
  onClosePopup,
  onExplorePicks,
  onPickRandom
}) {
  const dayName = getWeekendDayName()

  return (
    <>
      {/* Subtle sticky-friendly weekend banner always visible on Fri/Sat/Sun */}
      <div className="weekend-banner" role="region" aria-label="Weekend movie banner">
        <div className="weekend-banner-content">
          <span className="weekend-banner-badge">{dayName} Special</span>
          <p className="weekend-banner-text">
            It&apos;s Weekend! Time for Movies <span aria-hidden="true">🍿</span>
          </p>
        </div>

        <div className="weekend-banner-actions">
          <button
            type="button"
            className="weekend-banner-btn primary"
            onClick={onPickRandom}
          >
            Choose My Movie
          </button>
          <button
            type="button"
            className="weekend-banner-btn"
            onClick={onExplorePicks}
          >
            See Picks ↓
          </button>
        </div>
      </div>

      {/* Attractive welcome popup shown once per weekend day */}
      {showPopup && (
        <div
          className="weekend-popup-overlay"
          onClick={onClosePopup}
          role="dialog"
          aria-modal="true"
          aria-labelledby="weekend-popup-title"
        >
          <div
            className="weekend-popup-card"
            onClick={e => e.stopPropagation()}
          >
            <button
              type="button"
              className="weekend-popup-close"
              onClick={onClosePopup}
              aria-label="Close weekend welcome popup"
            >
              ×
            </button>

            <div className="weekend-popup-glow" aria-hidden="true" />
            <div className="weekend-popup-emoji" aria-hidden="true">🍿</div>

            <span className="weekend-popup-eyebrow">
              {dayName} · Weekend Cinema Mode
            </span>

            <h2 id="weekend-popup-title">
              It&apos;s Weekend! Time for Movies 🍿
            </h2>

            <p className="weekend-popup-desc">
              Grab your snacks, dim the lights, and explore handpicked films
              curated for an unforgettable {dayName}. Filter by mood or let us
              surprise you with a random pick!
            </p>

            <div className="weekend-popup-actions">
              <button
                type="button"
                className="weekend-btn-primary"
                onClick={() => {
                  onClosePopup()
                  onExplorePicks()
                }}
              >
                Explore Weekend Picks
              </button>
              <button
                type="button"
                className="weekend-btn-secondary"
                onClick={() => {
                  onClosePopup()
                  onPickRandom()
                }}
              >
                🎲 Choose My Weekend Movie
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

export default WeekendBannerPopup
