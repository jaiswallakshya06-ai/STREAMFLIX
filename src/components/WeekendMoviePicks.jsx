import { useState, useMemo, useRef, useEffect, useImperativeHandle } from 'react'
import {
  CURATED_WEEKEND_MOVIES,
  WEEKEND_GENRES,
  WEEKEND_MIN_RATINGS,
  WEEKEND_VIBES,
  getWeekendDayName,
  loadWeekendPreferences,
  saveWeekendPreferences,
  movieMatchesGenre
} from '../data/weekendMovies'
import './WeekendMoviePicks.css'

const PREF_GENRE_OPTIONS = WEEKEND_GENRES.filter(g => g !== 'All')

function WeekendMoviePicks({
  popularMovies = [],
  onSelectMovie,
  ref
}) {
  const dayName = getWeekendDayName()

  const [savedPrefs, setSavedPrefs] = useState(() => loadWeekendPreferences())
  const [draftGenres, setDraftGenres] = useState(savedPrefs.preferredGenres)
  const [draftMinRating, setDraftMinRating] = useState(savedPrefs.minRating)
  const [draftVibe, setDraftVibe] = useState(savedPrefs.vibe)

  const [selectedGenre, setSelectedGenre] = useState('All')
  const [useMyPrefsOnly, setUseMyPrefsOnly] = useState(false)
  const [showPrefsPanel, setShowPrefsPanel] = useState(false)
  const [prefsSavedNotice, setPrefsSavedNotice] = useState('')

  const [pickerOpen, setPickerOpen] = useState(false)
  const [isShuffling, setIsShuffling] = useState(false)
  const [pickedMovie, setPickedMovie] = useState(null)
  const shuffleTimerRef = useRef(null)

  useEffect(() => {
    return () => {
      if (shuffleTimerRef.current) {
        window.clearInterval(shuffleTimerRef.current)
      }
    }
  }, [])

  // Combine curated picks with any matching live TMDB movies (deduplicated)
  const allWeekendMovies = useMemo(() => {
    const seenTitles = new Set()
    const combined = []

    CURATED_WEEKEND_MOVIES.forEach(movie => {
      const key = movie.title.trim().toLowerCase()
      if (!seenTitles.has(key)) {
        seenTitles.add(key)
        combined.push(movie)
      }
    })

    popularMovies.forEach(movie => {
      if (!movie || movie.mediaType === 'tv' || !movie.image) return
      const key = String(movie.title || '').trim().toLowerCase()
      if (!key || seenTitles.has(key)) return
      const ratingNum = parseFloat(movie.rating)
      if (!Number.isFinite(ratingNum) || ratingNum < 6.8) return
      seenTitles.add(key)
      combined.push({
        ...movie,
        vibe: 'crowd-pleaser'
      })
    })

    return combined.slice(0, 18)
  }, [popularMovies])

  const filteredMovies = useMemo(() => {
    return allWeekendMovies.filter(movie => {
      if (!movieMatchesGenre(movie, selectedGenre)) return false

      if (useMyPrefsOnly) {
        if (
          savedPrefs.preferredGenres.length > 0 &&
          !savedPrefs.preferredGenres.some(g => movieMatchesGenre(movie, g))
        ) {
          return false
        }

        const ratingNum = parseFloat(movie.rating) || 0
        if (savedPrefs.minRating > 0 && ratingNum < savedPrefs.minRating) {
          return false
        }

        if (
          savedPrefs.vibe !== 'any' &&
          movie.vibe &&
          movie.vibe !== savedPrefs.vibe
        ) {
          return false
        }
      }

      return true
    })
  }, [allWeekendMovies, selectedGenre, useMyPrefsOnly, savedPrefs])

  function chooseRandomMovie() {
    const pool =
      filteredMovies.length > 0
        ? filteredMovies
        : allWeekendMovies

    if (pool.length === 0) return

    if (shuffleTimerRef.current) {
      window.clearInterval(shuffleTimerRef.current)
    }

    setPickerOpen(true)
    setIsShuffling(true)

    let ticks = 0
    const maxTicks = 8
    const currentPickedId = pickedMovie?.id
    shuffleTimerRef.current = window.setInterval(() => {
      const temp = pool[Math.floor(Math.random() * pool.length)]
      setPickedMovie(temp)
      ticks += 1

      if (ticks >= maxTicks) {
        window.clearInterval(shuffleTimerRef.current)
        shuffleTimerRef.current = null
        let finalPick = pool[Math.floor(Math.random() * pool.length)]
        if (pool.length > 1 && currentPickedId && finalPick.id === currentPickedId) {
          finalPick =
            pool[(pool.findIndex(m => m.id === currentPickedId) + 1) % pool.length]
        }
        setPickedMovie(finalPick)
        setIsShuffling(false)
      }
    }, 90)
  }

  useImperativeHandle(ref, () => ({
    openRandomPicker: chooseRandomMovie
  }))

  function toggleDraftGenre(genre) {
    setDraftGenres(prev =>
      prev.includes(genre) ? prev.filter(g => g !== genre) : [...prev, genre]
    )
  }

  function handleSavePreferences() {
    const nextPrefs = {
      ...savedPrefs,
      preferredGenres: draftGenres,
      minRating: draftMinRating,
      vibe: draftVibe
    }
    setSavedPrefs(nextPrefs)
    saveWeekendPreferences(nextPrefs)
    setPrefsSavedNotice('Weekend preferences saved!')
    setUseMyPrefsOnly(
      draftGenres.length > 0 || draftMinRating > 0 || draftVibe !== 'any'
    )
    window.setTimeout(() => setPrefsSavedNotice(''), 2800)
  }

  function handleResetPreferences() {
    const cleared = {
      preferredGenres: [],
      minRating: 0,
      vibe: 'any',
      savedMovieIds: savedPrefs.savedMovieIds
    }
    setDraftGenres([])
    setDraftMinRating(0)
    setDraftVibe('any')
    setSavedPrefs(cleared)
    saveWeekendPreferences(cleared)
    setUseMyPrefsOnly(false)
    setSelectedGenre('All')
    setPrefsSavedNotice('Preferences cleared.')
    window.setTimeout(() => setPrefsSavedNotice(''), 2200)
  }

  function toggleSavedWeekendMovie(movieId, event) {
    if (event) event.stopPropagation()
    const key = String(movieId)
    const exists = savedPrefs.savedMovieIds.includes(key)
    const nextIds = exists
      ? savedPrefs.savedMovieIds.filter(id => id !== key)
      : [...savedPrefs.savedMovieIds, key]
    const nextPrefs = { ...savedPrefs, savedMovieIds: nextIds }
    setSavedPrefs(nextPrefs)
    saveWeekendPreferences(nextPrefs)
  }

  const hasActiveSavedPrefs =
    savedPrefs.preferredGenres.length > 0 ||
    savedPrefs.minRating > 0 ||
    savedPrefs.vibe !== 'any'

  return (
    <section className="weekend-section" id="weekend-picks">
      <div className="weekend-header">
        <div className="weekend-header-text">
          <span className="weekend-eyebrow">
            🍿 {dayName} Edition · Only on Weekends
          </span>
          <h2>Weekend Movie Picks</h2>
          <p>
            Handpicked films to match your {dayName} mood. Filter by genre,
            save your weekend preferences, or spin the randomizer for an instant
            recommendation.
          </p>
        </div>

        <div className="weekend-header-actions">
          <button
            type="button"
            className="weekend-btn-primary"
            onClick={chooseRandomMovie}
          >
            🎲 Choose My Weekend Movie
          </button>

          <button
            type="button"
            className={`weekend-btn-secondary ${showPrefsPanel ? 'active' : ''}`}
            onClick={() => {
              setDraftGenres(savedPrefs.preferredGenres)
              setDraftMinRating(savedPrefs.minRating)
              setDraftVibe(savedPrefs.vibe)
              setShowPrefsPanel(prev => !prev)
            }}
          >
            ⚙ Preferences
            {hasActiveSavedPrefs ? ` (${savedPrefs.preferredGenres.length || 'On'})` : ''}
          </button>
        </div>
      </div>

      {/* Collapsible Weekend Preferences Panel */}
      {showPrefsPanel && (
        <div className="weekend-prefs-panel">
          <div className="weekend-prefs-grid">
            <div className="weekend-prefs-group">
              <h3>Preferred Weekend Genres</h3>
              <div className="weekend-chip-group">
                {PREF_GENRE_OPTIONS.map(genre => (
                  <button
                    key={genre}
                    type="button"
                    className={`weekend-chip ${draftGenres.includes(genre) ? 'selected' : ''}`}
                    onClick={() => toggleDraftGenre(genre)}
                  >
                    {draftGenres.includes(genre) ? '✓ ' : ''}{genre}
                  </button>
                ))}
              </div>
            </div>

            <div className="weekend-prefs-group">
              <h3>Minimum IMDb Rating</h3>
              <div className="weekend-chip-group">
                {WEEKEND_MIN_RATINGS.map(option => (
                  <button
                    key={option.value}
                    type="button"
                    className={`weekend-chip ${draftMinRating === option.value ? 'selected' : ''}`}
                    onClick={() => setDraftMinRating(option.value)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="weekend-prefs-group">
              <h3>Weekend Vibe</h3>
              <div className="weekend-chip-group">
                {WEEKEND_VIBES.map(vibe => (
                  <button
                    key={vibe.id}
                    type="button"
                    className={`weekend-chip ${draftVibe === vibe.id ? 'selected' : ''}`}
                    onClick={() => setDraftVibe(vibe.id)}
                  >
                    {vibe.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="weekend-prefs-footer">
            <div className="weekend-prefs-status">
              {prefsSavedNotice && (
                <span className="weekend-saved-pill" role="status">
                  ✓ {prefsSavedNotice}
                </span>
              )}
              {!prefsSavedNotice && savedPrefs.savedMovieIds.length > 0 && (
                <span className="weekend-muted-note">
                  {savedPrefs.savedMovieIds.length} movie(s) saved for this weekend
                </span>
              )}
            </div>

            <div className="weekend-prefs-buttons">
              <button
                type="button"
                className="weekend-text-btn"
                onClick={handleResetPreferences}
              >
                Reset
              </button>
              <button
                type="button"
                className="weekend-btn-primary small"
                onClick={handleSavePreferences}
              >
                Save Preferences
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Genre Filters & Saved Prefs Toggle */}
      <div className="weekend-filters-bar">
        <div className="weekend-genre-filters" role="tablist" aria-label="Filter weekend movies by genre">
          {WEEKEND_GENRES.map(genre => (
            <button
              key={genre}
              type="button"
              role="tab"
              aria-selected={selectedGenre === genre}
              className={`weekend-filter-pill ${selectedGenre === genre ? 'active' : ''}`}
              onClick={() => setSelectedGenre(genre)}
            >
              {genre}
            </button>
          ))}
        </div>

        <div className="weekend-filter-meta">
          {hasActiveSavedPrefs && (
            <button
              type="button"
              className={`weekend-pref-toggle ${useMyPrefsOnly ? 'active' : ''}`}
              onClick={() => setUseMyPrefsOnly(prev => !prev)}
            >
              {useMyPrefsOnly ? '✓ Using My Preferences' : 'Apply My Preferences'}
            </button>
          )}
          <span className="weekend-count">
            {filteredMovies.length} {filteredMovies.length === 1 ? 'pick' : 'picks'}
          </span>
        </div>
      </div>

      {/* Movie Cards Grid */}
      {filteredMovies.length > 0 ? (
        <div className="weekend-grid">
          {filteredMovies.map((movie, index) => {
            const isSaved = savedPrefs.savedMovieIds.includes(String(movie.id))
            const primaryGenres = String(movie.genre || '')
              .split(',')
              .map(g => g.trim())
              .filter(Boolean)
              .slice(0, 2)

            return (
              <article
                key={movie.id}
                className="weekend-card"
                style={{ animationDelay: `${Math.min(index, 8) * 45}ms` }}
                onClick={() => onSelectMovie(movie)}
              >
                <div className="weekend-card-poster-wrap">
                  <img
                    src={movie.image}
                    alt={`${movie.title} poster`}
                    loading="lazy"
                  />
                  <div className="weekend-card-badges">
                    <span className="weekend-imdb-badge">
                      IMDb ★ {movie.rating}
                    </span>
                    <button
                      type="button"
                      className={`weekend-save-btn ${isSaved ? 'saved' : ''}`}
                      onClick={e => toggleSavedWeekendMovie(movie.id, e)}
                      title={
                        isSaved
                          ? 'Remove from weekend saves'
                          : 'Save for this weekend'
                      }
                      aria-label={
                        isSaved
                          ? `Remove ${movie.title} from saved weekend picks`
                          : `Save ${movie.title} for this weekend`
                      }
                    >
                      {isSaved ? '♥' : '♡'}
                    </button>
                  </div>
                  <span className="weekend-year-badge">{movie.year}</span>
                </div>

                <div className="weekend-card-body">
                  <h3>{movie.title}</h3>
                  <div className="weekend-card-genres">
                    {primaryGenres.map(g => (
                      <span key={g} className="weekend-genre-tag">{g}</span>
                    ))}
                  </div>
                  <p className="weekend-card-desc">{movie.description}</p>
                </div>
              </article>
            )
          })}
        </div>
      ) : (
        <div className="weekend-empty">
          <p>No weekend picks match your current filters and saved preferences.</p>
          <button
            type="button"
            className="weekend-btn-secondary"
            onClick={() => {
              setSelectedGenre('All')
              setUseMyPrefsOnly(false)
            }}
          >
            Show All Weekend Picks
          </button>
        </div>
      )}

      {/* Random Movie Recommendation Modal */}
      {pickerOpen && pickedMovie && (
        <div
          className="weekend-popup-overlay"
          onClick={() => !isShuffling && setPickerOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="weekend-picker-title"
        >
          <div
            className={`weekend-picker-modal ${isShuffling ? 'shuffling' : 'revealed'}`}
            onClick={e => e.stopPropagation()}
          >
            <button
              type="button"
              className="weekend-popup-close"
              onClick={() => setPickerOpen(false)}
              aria-label="Close random movie recommendation"
            >
              ×
            </button>

            <span className="weekend-popup-eyebrow">
              {isShuffling ? 'Shuffling weekend picks...' : `Your ${dayName} Movie Pick`}
            </span>

            <div className="weekend-picker-content">
              <div className="weekend-picker-poster">
                <img src={pickedMovie.image} alt={pickedMovie.title} />
              </div>

              <div className="weekend-picker-info">
                <h2 id="weekend-picker-title">{pickedMovie.title}</h2>
                <div className="weekend-picker-meta">
                  <span className="weekend-imdb-badge">
                    IMDb ★ {pickedMovie.rating}
                  </span>
                  <span>{pickedMovie.year}</span>
                  <span>{pickedMovie.genre}</span>
                </div>
                <p>{pickedMovie.description}</p>

                <div className="weekend-picker-actions">
                  <button
                    type="button"
                    className="weekend-btn-primary"
                    disabled={isShuffling}
                    onClick={() => {
                      setPickerOpen(false)
                      onSelectMovie(pickedMovie)
                    }}
                  >
                    ▶ View Details &amp; Trailer
                  </button>
                  <button
                    type="button"
                    className="weekend-btn-secondary"
                    disabled={isShuffling}
                    onClick={chooseRandomMovie}
                  >
                    🎲 Pick Another
                  </button>
                  <button
                    type="button"
                    className={`weekend-btn-secondary ${savedPrefs.savedMovieIds.includes(String(pickedMovie.id)) ? 'active' : ''}`}
                    disabled={isShuffling}
                    onClick={() => toggleSavedWeekendMovie(pickedMovie.id)}
                  >
                    {savedPrefs.savedMovieIds.includes(String(pickedMovie.id))
                      ? '♥ Saved'
                      : '♡ Save Choice'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}

export default WeekendMoviePicks
