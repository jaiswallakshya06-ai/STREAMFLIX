import { useState, useEffect } from 'react'
import { supabase } from './supabaseClient'
import './App.css'

const movies = [
  {
    id: 1,
    title: 'Interstellar',
    genre: 'Sci-Fi',
    rating: '8.7',
    year: '2014',
    duration: '2h 49m',
    image: 'https://image.tmdb.org/t/p/w500/gEU2QniE6E77NI6lCU6MxlNBvIx.jpg',
    trailer: 'zSWdZVtXT7E',
    description: 'A team of explorers travels beyond this galaxy to discover whether mankind has a future among the stars.',
    cast: ['Matthew McConaughey', 'Anne Hathaway', 'Jessica Chastain']
  },
  {
    id: 2,
    title: 'Inception',
    genre: 'Thriller',
    rating: '8.8',
    year: '2010',
    duration: '2h 28m',
    image: 'https://image.tmdb.org/t/p/w500/oYuLEt3zVCKq57qu2F8dT7NIa6f.jpg',
    trailer: 'YoHD9XEInc0',
    description: 'A skilled thief enters peoples dreams to steal secrets and faces his most difficult mission.',
    cast: ['Leonardo DiCaprio', 'Joseph Gordon-Levitt', 'Elliot Page']
  },
  {
    id: 3,
    title: 'The Dark Knight',
    genre: 'Action',
    rating: '9.0',
    year: '2008',
    duration: '2h 32m',
    image: 'https://image.tmdb.org/t/p/w500/qJ2tW6WMUDux911r6m7haRef0WH.jpg',
    trailer: 'EXeTwQWrcwY',
    description: 'Batman faces a dangerous criminal who brings chaos to Gotham City.',
    cast: ['Christian Bale', 'Heath Ledger', 'Aaron Eckhart']
  },
  {
    id: 4,
    title: 'Avengers: Endgame',
    genre: 'Adventure',
    rating: '8.4',
    year: '2019',
    duration: '3h 1m',
    image: 'https://image.tmdb.org/t/p/w500/or06FN3Dka5tukK1e9sl16pB3iy.jpg',
    trailer: 'TcMBFSGVi1c',
    description: 'The Avengers assemble for one final mission to restore what was lost.',
    cast: ['Robert Downey Jr.', 'Chris Evans', 'Scarlett Johansson']
  }
]

const verdicts = [
  { name: 'MASTERPIECE', color: '#8b5cf6' },
  { name: 'MUST WATCH', color: '#16a34a' },
  { name: 'JUST OKAY', color: '#eab308' },
  { name: 'NOT WORTH IT', color: '#dc2626' }
]

function App() {
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('All')
  const [selectedMovie, setSelectedMovie] = useState(null)

  const [watchlist, setWatchlist] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('streamflix-mylist')) || []
    } catch {
      return []
    }
  })

  const [showMyList, setShowMyList] = useState(false)
  const [showAuth, setShowAuth] = useState(false)
  const [isSignup, setIsSignup] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [authMessage, setAuthMessage] = useState('')
  const [authLoading, setAuthLoading] = useState(false)
  const [user, setUser] = useState(null)
  const [showTrailer, setShowTrailer] = useState(false)

  const [reviews, setReviews] = useState([])
  const [selectedVerdict, setSelectedVerdict] = useState('MUST WATCH')
  const [reviewText, setReviewText] = useState('')
  const [reviewLoading, setReviewLoading] = useState(false)
  const [reviewMessage, setReviewMessage] = useState('')

  const categories = ['All', 'Action', 'Sci-Fi', 'Thriller', 'Adventure']

  useEffect(() => {
    supabase.auth.getSession().then(({ data, error }) => {
      if (error) {
        console.error('Session error:', error.message)
        return
      }
      setUser(data.session?.user ?? null)
    })

    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null)
    })

    return () => subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (selectedMovie) {
      loadReviews(selectedMovie.id)
    } else {
      setReviews([])
      setReviewText('')
      setReviewMessage('')
      setSelectedVerdict('MUST WATCH')
    }
  }, [selectedMovie?.id])

  async function loadReviews(movieId) {
    const { data, error } = await supabase
      .from('movie_reviews')
      .select('*')
      .eq('movie_id', movieId)
      .order('created_at', { ascending: false })

    if (error) {
      console.error('Review loading error:', error.message)
      setReviewMessage('Could not load reviews.')
      return
    }

    setReviews(data || [])

    const myReview = data?.find(
      review => review.user_id === user?.id
    )

    if (myReview) {
      setSelectedVerdict(myReview.verdict)
      setReviewText(myReview.review || '')
    } else {
      setSelectedVerdict('MUST WATCH')
      setReviewText('')
    }
  }

  async function submitReview() {
    if (!user) {
      setReviewMessage('Please sign in to submit a review.')
      return
    }

    if (!selectedMovie || reviewLoading) return

    setReviewLoading(true)
    setReviewMessage('')

    const { error } = await supabase
      .from('movie_reviews')
      .upsert({
        movie_id: selectedMovie.id,
        user_id: user.id,
        verdict: selectedVerdict,
        review: reviewText.trim(),
        updated_at: new Date().toISOString()
      }, {
        onConflict: 'movie_id,user_id'
      })

    if (error) {
      setReviewMessage(error.message)
    } else {
      setReviewMessage('Your review has been saved!')
      await loadReviews(selectedMovie.id)
    }

    setReviewLoading(false)
  }

  const displayedMovies = (
    showMyList ? watchlist : movies
  ).filter(movie => {
    const matchesSearch = movie.title
      .toLowerCase()
      .includes(search.toLowerCase())

    const matchesCategory =
      category === 'All' || movie.genre === category

    return matchesSearch && matchesCategory
  })

  function updateWatchlist(updatedList) {
    setWatchlist(updatedList)
    localStorage.setItem('streamflix-mylist', JSON.stringify(updatedList))
  }

  function toggleWatchlist(movie) {
    const exists = watchlist.some(item => item.id === movie.id)

    if (exists) {
      updateWatchlist(watchlist.filter(item => item.id !== movie.id))
    } else {
      updateWatchlist([...watchlist, movie])
    }
  }

  function resetAuthForm() {
    setFullName('')
    setEmail('')
    setPassword('')
    setAuthMessage('')
    setShowPassword(false)
  }

  function openAuth() {
    resetAuthForm()
    setIsSignup(false)
    setShowAuth(true)
  }

  function closeAuth() {
    setShowAuth(false)
    resetAuthForm()
  }

  async function handleAuth(event) {
    event.preventDefault()

    if (authLoading) return

    if (isSignup && !fullName.trim()) {
      setAuthMessage('Please enter your full name.')
      return
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setAuthMessage('Please enter a valid email address.')
      return
    }

    if (password.length < 8) {
      setAuthMessage('Password must be at least 8 characters.')
      return
    }

    setAuthLoading(true)
    setAuthMessage('')

    try {
      if (isSignup) {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { full_name: fullName.trim() },
            emailRedirectTo: window.location.origin
          }
        })

        if (error) throw error

        if (data.session) {
          setAuthMessage('Account created successfully!')
          setShowAuth(false)
          resetAuthForm()
        } else {
          setAuthMessage(
            'Registration successful! Please check your email and click the verification link before signing in.'
          )
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password
        })

        if (error) throw error

        setAuthMessage('Signed in successfully!')
        setShowAuth(false)
        resetAuthForm()
      }
    } catch (error) {
      setAuthMessage(error.message || 'Authentication failed. Please try again.')
    } finally {
      setAuthLoading(false)
    }
  }

  async function handleLogout() {
    const { error } = await supabase.auth.signOut()

    if (error) {
      alert(error.message)
      return
    }

    setUser(null)
    setShowMyList(false)
  }

  function closeMovie() {
    setSelectedMovie(null)
    setShowTrailer(false)
  }

  return (
    <div className="app">
      <nav className="navbar">
        <h1 className="logo">STREAM<span>FLIX</span></h1>

        <div className="nav-links">
          <button onClick={() => {
            setShowMyList(false)
            setCategory('All')
          }}>Home</button>

          <button onClick={() => {
            setShowMyList(false)
            setCategory('All')
          }}>Movies</button>

          <button onClick={() => {
            setShowMyList(false)
            setCategory('Adventure')
          }}>Series</button>

          <button onClick={() => setShowMyList(true)}>
            My List ({watchlist.length})
          </button>
        </div>

        <div className="nav-actions">
          <input
            className="search-input"
            type="text"
            placeholder="Search movies..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />

          {user ? (
            <>
              <span>{user.user_metadata?.full_name || user.email}</span>
              <button className="signin-btn" onClick={handleLogout}>
                Sign Out
              </button>
            </>
          ) : (
            <button className="signin-btn" onClick={openAuth}>
              Sign In
            </button>
          )}
        </div>
      </nav>

      <section className="hero">
        <div className="hero-content">
          <h2>Discover Movies.<br />Share Your Verdict.</h2>
          <p>
            Explore movies, rate them and share your reviews
            with the STREAMFLIX community.
          </p>
          <button
            className="explore-btn"
            onClick={() => {
              setShowMyList(false)
              document.getElementById('movies')?.scrollIntoView({
                behavior: 'smooth'
              })
            }}
          >
            Explore Movies
          </button>
        </div>
      </section>

      <main className="movies-section" id="movies">
        <h2>{showMyList ? 'My Watchlist' : 'Popular Movies'}</h2>

        <div className="category-buttons">
          {categories.map(item => (
            <button
              key={item}
              className={category === item ? 'active' : ''}
              onClick={() => setCategory(item)}
            >
              {item}
            </button>
          ))}
        </div>

        <div className="movie-grid">
          {displayedMovies.map(movie => (
            <div
              className="movie-card"
              key={movie.id}
              onClick={() => setSelectedMovie(movie)}
            >
              <img src={movie.image} alt={movie.title} />
              <h3>{movie.title}</h3>
              <p>{movie.genre} · ⭐ {movie.rating}</p>
            </div>
          ))}
        </div>

        {displayedMovies.length === 0 && (
          <p className="no-results">No movies found!</p>
        )}
      </main>

      {selectedMovie && (
        <div className="modal-overlay" onClick={closeMovie}>
          <div
            className="movie-modal movie-details-page"
            onClick={e => e.stopPropagation()}
          >
            <button className="close-btn" onClick={closeMovie}>×</button>

            <div className="details-hero">
              <img
                className="modal-poster"
                src={selectedMovie.image}
                alt={selectedMovie.title}
              />

              <div className="details-content">
                <p className="details-label">STREAMFLIX MOVIE EXPERIENCE</p>
                <h2>{selectedMovie.title}</h2>
                <p className="movie-meta">
                  ⭐ {selectedMovie.rating}/10 · {selectedMovie.year} · {selectedMovie.duration}
                </p>
                <p className="details-genre">{selectedMovie.genre}</p>
                <p className="details-description">{selectedMovie.description}</p>

                <div className="details-buttons">
                  <button
                    className="trailer-btn"
                    onClick={() => setShowTrailer(true)}
                  >
                    ▶ Watch Trailer
                  </button>

                  <button
                    className="add-list-btn"
                    onClick={() => toggleWatchlist(selectedMovie)}
                  >
                    {watchlist.some(item => item.id === selectedMovie.id)
                      ? '✓ Remove from My List'
                      : '＋ Add to My List'}
                  </button>
                </div>
              </div>
            </div>

            {/* Cast section: only actors belong inside this list */}
            <div className="cast-section">
              <h3>Cast & Crew</h3>

              <div className="cast-list">
                {selectedMovie.cast.map((actor, index) => (
                  <div className="cast-card" key={index}>
                    <div className="cast-avatar">{actor.charAt(0)}</div>
                    <p>{actor}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Review section: outside the cast list */}
            <div className="review-section">
              <h2>STREAMFLIX COMMUNITY VERDICT</h2>
              <p>What's your opinion about this movie?</p>

              <div className="verdict-options">
                {verdicts.map(verdict => (
                  <button
                    key={verdict.name}
                    type="button"
                    onClick={() => setSelectedVerdict(verdict.name)}
                    style={{
                      background: verdict.color,
                      outline: selectedVerdict === verdict.name
                        ? '3px solid white'
                        : 'none'
                    }}
                  >
                    {verdict.name}
                  </button>
                ))}
              </div>

              <h3>Write Your Review</h3>

              <textarea
                placeholder="Share your thoughts about this movie..."
                value={reviewText}
                onChange={e => setReviewText(e.target.value)}
                rows={5}
              />

              <button
                className="signin-btn"
                onClick={submitReview}
                disabled={reviewLoading}
              >
                {reviewLoading ? 'Saving...' : 'Submit Review'}
              </button>

              {reviewMessage && <p role="status">{reviewMessage}</p>}

              <h3>Community Reviews ({reviews.length})</h3>

              {reviews.length === 0 && (
                <p>No reviews yet. Be the first to review this movie!</p>
              )}

              {reviews.map(review => (
                <div className="review-card" key={review.id}>
                  <strong>{review.verdict}</strong>
                  <p>{review.review || 'No written review.'}</p>
                  <small>
                    {new Date(review.created_at).toLocaleDateString()}
                  </small>
                </div>
              ))}
            </div>

            {showTrailer && (
              <div
                className="trailer-overlay"
                onClick={() => setShowTrailer(false)}
              >
                <div
                  className="trailer-container"
                  onClick={e => e.stopPropagation()}
                >
                  <button
                    className="close-trailer"
                    onClick={() => setShowTrailer(false)}
                  >
                    ×
                  </button>

                  <iframe
                    src={`https://www.youtube-nocookie.com/embed/${selectedMovie.trailer}?autoplay=1&rel=0`}
                    title={`${selectedMovie.title} Trailer`}
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                    allowFullScreen
                  ></iframe>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {showAuth && (
        <div className="modal-overlay" onClick={closeAuth}>
          <div className="auth-modal" onClick={e => e.stopPropagation()}>
            <button className="close-btn" onClick={closeAuth}>×</button>

            <h2>{isSignup ? 'Create Account' : 'Welcome Back'}</h2>

            <form onSubmit={handleAuth}>
              {isSignup && (
                <input
                  type="text"
                  placeholder="Full Name"
                  value={fullName}
                  onChange={e => setFullName(e.target.value)}
                  required
                />
              )}

              <input
                type="email"
                placeholder="Email Address"
                value={email}
                onChange={e => setEmail(e.target.value)}
                required
              />

              <div className="password-wrapper">
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  required
                  minLength={8}
                />

                <button
                  type="button"
                  className="show-password"
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>

              <button
                type="submit"
                className="signin-btn"
                disabled={authLoading}
              >
                {authLoading
                  ? 'Please wait...'
                  : isSignup
                    ? 'Sign Up'
                    : 'Sign In'}
              </button>
            </form>

            {authMessage && <p role="status">{authMessage}</p>}

            <p>
              {isSignup
                ? 'Already have an account?'
                : "Don't have an account?"}

              <button
                type="button"
                disabled={authLoading}
                onClick={() => {
                  setIsSignup(!isSignup)
                  resetAuthForm()
                }}
              >
                {isSignup ? 'Sign In' : 'Sign Up'}
              </button>
            </p>
          </div>
        </div>
      )}
    </div>
  )
}

export default App