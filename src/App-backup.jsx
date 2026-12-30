import { useState } from 'react'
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
  const [showTrailer, setShowTrailer] = useState(false)

  const categories = ['All', 'Action', 'Sci-Fi', 'Thriller', 'Adventure']

  const displayedMovies = (showMyList ? watchlist : movies).filter(movie => {
    const matchesSearch = movie.title.toLowerCase().includes(search.toLowerCase())
    const matchesCategory = category === 'All' || movie.genre === category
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
    setShowAuth(true)
  }

  function closeAuth() {
    setShowAuth(false)
    resetAuthForm()
  }

  function handleAuth(event) {
    event.preventDefault()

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

    setAuthMessage(
      isSignup
        ? 'Sign up form completed! Real account creation needs a backend.'
        : 'Sign in form completed! Real authentication needs a backend.'
    )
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

          <button className="signin-btn" onClick={openAuth}>
            Sign In
          </button>
        </div>
      </nav>

      <section className="hero">
        <div className="hero-content">
          <h2>Unlimited Movies.<br />Unlimited Entertainment.</h2>
          <p>Discover your next favourite movie on STREAMFLIX.</p>

          <button className="explore-btn" onClick={() => {
            setShowMyList(false)
            document.getElementById('movies')?.scrollIntoView({ behavior: 'smooth' })
          }}>
            Explore Now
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
          <div className="movie-modal movie-details-page" onClick={e => e.stopPropagation()}>

            <button className="close-btn" onClick={closeMovie}>×</button>

            <div className="details-hero">
              <img
                className="modal-poster"
                src={selectedMovie.image}
                alt={selectedMovie.title}
              />

              <div className="details-content">
                <p className="details-label">STREAMFLIX ORIGINAL EXPERIENCE</p>

                <h2>{selectedMovie.title}</h2>

                <p className="movie-meta">
                  ⭐ {selectedMovie.rating}/10
                  {' · '}
                  {selectedMovie.year}
                  {' · '}
                  {selectedMovie.duration}
                </p>

                <p className="details-genre">{selectedMovie.genre}</p>

                <p className="details-description">
                  {selectedMovie.description}
                </p>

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

            <div className="cast-section">
              <h3>Cast & Crew</h3>

              <div className="cast-list">
                {selectedMovie.cast.map((actor, index) => (
                  <div className="cast-card" key={index}>
                    <div className="cast-avatar">
                      {actor.charAt(0)}
                    </div>
                    <p>{actor}</p>
                  </div>
                ))}
              </div>
            </div>

            {showTrailer && (
              <div className="trailer-overlay" onClick={() => setShowTrailer(false)}>
                <div className="trailer-container" onClick={e => e.stopPropagation()}>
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
                />
              )}

              <input
                type="email"
                placeholder="Email Address"
                value={email}
                onChange={e => setEmail(e.target.value)}
              />

              <div className="password-wrapper">
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                />

                <button
                  type="button"
                  className="show-password"
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>

              <button type="submit" className="signin-btn">
                {isSignup ? 'Sign Up' : 'Sign In'}
              </button>
            </form>

            {authMessage && <p>{authMessage}</p>}

            <p>
              {isSignup ? 'Already have an account?' : "Don't have an account?"}
              <button onClick={() => {
                setIsSignup(!isSignup)
                resetAuthForm()
              }}>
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