import { useState, useEffect, useRef } from 'react'
import { supabase } from './supabaseClient'
import {
  getPopularMovies,
  getMovieGenres,
  searchMovies,
  getMovieDetails,
  getTVDetails,
  searchTV
} from './tmdb'
import {
  getMyCollections,
  getPublicCollections,
  createCollection,
  updateCollection,
  deleteCollection,
  addMovieToCollection,
  removeMovieFromCollection,
  importWatchlistToCollection
} from './collectionsService'
import Voting from './components/Voting'
import CollectionsView from './components/CollectionsView'
import CollectionModal from './components/CollectionModal'
import AddToCollectionPopover from './components/AddToCollectionPopover'
import WeekendBannerPopup from './components/WeekendBannerPopup'
import WeekendMoviePicks from './components/WeekendMoviePicks'
import SocialHub from './components/SocialHub'
import { ensureMyProfile, updatePresence } from './socialService'
import {
  CURATED_WEEKEND_MOVIES,
  isWeekendDay,
  isPopupDismissedToday,
  dismissPopupForToday
} from './data/weekendMovies'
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

const featuredSeries = [
  {
    id: 'tv-71446',
    tmdbId: 71446,
    title: 'Money Heist',
    genre: 'Crime, Drama, TV Series',
    rating: '8.2',
    year: '2017',
    duration: 'TV Series · 3 Seasons',
    image: 'https://image.tmdb.org/t/p/w500/reEMJA1uzscCbkpeRJeTT2bjqUp.jpg',
    backdrop: 'https://image.tmdb.org/t/p/w1280/xGexTKCJDkl12dTW4YCBDXWb1AD.jpg',
    trailer: '_InqQJRqGW4',
    description:
      'To carry out the biggest heist in history, a mysterious man called The Professor recruits a band of eight robbers who have a single characteristic: none of them has anything to lose. Five months of seclusion - memorizing every step, every detail, every probability - culminate in eleven days locked up in the National Coinage and Stamp Factory of Spain, surrounded by police forces and with dozens of hostages in their power, to find out whether their suicide wager will lead to everything or nothing.',
    cast: [],
    mediaType: 'tv'
  }
]

function App() {
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('All')
  const [selectedMovie, setSelectedMovie] = useState(null)
  const [popularMovies, setPopularMovies] = useState([])
const [moviesLoading, setMoviesLoading] = useState(true)
const [moviesError, setMoviesError] = useState('')
const [searchResults, setSearchResults] = useState([])
const [searchLoading, setSearchLoading] = useState(false)
const [showVoting, setShowVoting] = useState(false)
const [showSocial, setShowSocial] = useState(false)
const [socialTab, setSocialTab] = useState('friends')
const [socialBadges, setSocialBadges] = useState({
  requests: 0,
  unreadDm: 0,
  unreadGroup: 0,
  total: 0
})
const [isWeekend] = useState(() => isWeekendDay())
const [showWeekendPopup, setShowWeekendPopup] = useState(
  () => isWeekendDay() && !isPopupDismissedToday()
)
const weekendPicksRef = useRef(null)

  const [watchlist, setWatchlist] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('streamflix-mylist')) || []
    } catch {
      return []
    }
  })

  const [showMyList, setShowMyList] = useState(false)
  const [showSeries, setShowSeries] = useState(false)
  const [showCollections, setShowCollections] = useState(false)
  const [collectionsTab, setCollectionsTab] = useState('mine')
  const [myCollections, setMyCollections] = useState([])
  const [publicCollections, setPublicCollections] = useState([])
  const [selectedCollection, setSelectedCollection] = useState(null)
  const [collectionsLoading, setCollectionsLoading] = useState(false)
  const [collectionsError, setCollectionsError] = useState('')
  const [collectionModalOpen, setCollectionModalOpen] = useState(false)
  const [collectionModalMode, setCollectionModalMode] = useState('create')
  const [editingCollection, setEditingCollection] = useState(null)
  const [pendingMovieForCollection, setPendingMovieForCollection] = useState(null)
  const [collectionSaving, setCollectionSaving] = useState(false)
  const [collectionModalError, setCollectionModalError] = useState('')
  const [pendingToggleMap, setPendingToggleMap] = useState({})
  const [removingItemKey, setRemovingItemKey] = useState('')
  const [togglingVisibility, setTogglingVisibility] = useState(false)
  const [importingWatchlist, setImportingWatchlist] = useState(false)
  const [collectionToDelete, setCollectionToDelete] = useState(null)
  const [deletingCollection, setDeletingCollection] = useState(false)
  const [collectionToast, setCollectionToast] = useState('')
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
  const [trailerLoading, setTrailerLoading] = useState(false)

  const [reviews, setReviews] = useState([])
  const [selectedVerdict, setSelectedVerdict] = useState('MUST WATCH')
  const [reviewText, setReviewText] = useState('')
  const [reviewLoading, setReviewLoading] = useState(false)
  const [reviewMessage, setReviewMessage] = useState('')

  const categories = ['All', 'Action', 'Sci-Fi', 'Thriller', 'Adventure']
  useEffect(() => {
  async function loadPopularMovies() {
    try {
      setMoviesLoading(true)
      setMoviesError('')

      const [movieData, genreData] = await Promise.all([
        getPopularMovies(),
        getMovieGenres()
      ])

      const genreMap = {}

      genreData.genres.forEach(genre => {
        genreMap[genre.id] = genre.name
      })

      const legacyIds = {
        157336: 1,
        27205: 2,
        155: 3,
        299534: 4
      }

      const formattedMovies = movieData.results.map(movie => ({
        id: legacyIds[movie.id] ?? movie.id,
        tmdbId: movie.id,
        title: movie.title,
        genre: movie.genre_ids
          .map(id => genreMap[id])
          .filter(Boolean)
          .join(', '),
        rating: movie.vote_average.toFixed(1),
        year: movie.release_date
          ? movie.release_date.substring(0, 4)
          : 'N/A',
        duration: 'Runtime unavailable',
        image: movie.poster_path
          ? `https://image.tmdb.org/t/p/w500${movie.poster_path}`
          : '',
        backdrop: movie.backdrop_path
          ? `https://image.tmdb.org/t/p/w1280${movie.backdrop_path}`
          : '',
        trailer: '',
        description: movie.overview || 'No description available.',
        cast: []
      }))

      setPopularMovies([...featuredSeries, ...formattedMovies])
    } catch (error) {
      console.error('TMDB loading error:', error)
      setPopularMovies([...featuredSeries, ...CURATED_WEEKEND_MOVIES])
      setMoviesError('Live TMDB feed unavailable — showing curated movies.')
    } finally {
      setMoviesLoading(false)
    }
  }

  loadPopularMovies()
}, [])
  useEffect(() => {
    const query = search.trim()

    if (!query) {
      setSearchResults([])
      setSearchLoading(false)
      return
    }

    let active = true

    const timer = setTimeout(async () => {
      try {
        setSearchLoading(true)

        const [movieResult, tvResult] = await Promise.allSettled([
          searchMovies(query),
          searchTV(query)
        ])

        const movieData =
          movieResult.status === 'fulfilled'
            ? movieResult.value
            : { results: [] }

        const tvData =
          tvResult.status === 'fulfilled'
            ? tvResult.value
            : { results: [] }

        const moviesList = (movieData.results || []).map(movie => ({
          id: movie.id,
          tmdbId: movie.id,
          title: movie.title,
          genre: 'Movie',
          rating: movie.vote_average.toFixed(1),
          year: movie.release_date?.substring(0, 4) || 'N/A',
          duration: 'Runtime unavailable',
          image: movie.poster_path
            ? `https://image.tmdb.org/t/p/w500${movie.poster_path}`
            : '',
          trailer: '',
          description: movie.overview || 'No description available.',
          cast: [],
          mediaType: 'movie'
        }))

        const seriesList = (tvData.results || []).map(show => ({
          id: `tv-${show.id}`,
          tmdbId: show.id,
          title: show.name,
          genre: 'TV Series',
          rating: show.vote_average.toFixed(1),
          year: show.first_air_date?.substring(0, 4) || 'N/A',
          duration: 'TV Series',
          image: show.poster_path
            ? `https://image.tmdb.org/t/p/w500${show.poster_path}`
            : '',
          trailer: '',
          description: show.overview || 'No description available.',
          cast: [],
          mediaType: 'tv'
        }))

        if (active) {
          setSearchResults([...moviesList, ...seriesList])
        }
      } catch (error) {
        console.error('Search error:', error)
      } finally {
        if (active) setSearchLoading(false)
      }
    }, 400)

    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [search])

  useEffect(() => {
    if (!selectedMovie?.tmdbId) {
      setTrailerLoading(false)
      return
    }

    let active = true
    const currentMediaType = selectedMovie.mediaType === 'tv' ? 'tv' : 'movie'

    async function loadMovieTrailer() {
      try {
        setTrailerLoading(true)

        const details =
          currentMediaType === 'tv'
            ? await getTVDetails(selectedMovie.tmdbId)
            : await getMovieDetails(selectedMovie.tmdbId)

        if (!active) return

        const videos = details.videos?.results || []

        const trailer =
          videos.find(video =>
            video.site === 'YouTube' &&
            video.type === 'Trailer' &&
            video.official
          ) ||
          videos.find(video =>
            video.site === 'YouTube' &&
            video.type === 'Trailer'
          ) ||
          videos.find(video =>
            video.site === 'YouTube' &&
            video.type === 'Teaser'
          ) ||
          videos.find(video => video.site === 'YouTube')

        const cast = (details.credits?.cast || [])
          .slice(0, 8)
          .map(person => person.name)
          .filter(Boolean)

        setSelectedMovie(current =>
          current?.tmdbId === details.id &&
          (current?.mediaType === 'tv' ? 'tv' : 'movie') === currentMediaType
            ? {
                ...current,
                trailer: trailer?.key || '',
                cast: cast.length > 0 ? cast : current.cast
              }
            : current
        )
      } catch (error) {
        console.error('Trailer loading error:', error)
      } finally {
        if (active) setTrailerLoading(false)
      }
    }

    loadMovieTrailer()

    return () => {
      active = false
    }
  }, [selectedMovie?.tmdbId, selectedMovie?.mediaType])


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

  function showToast(message) {
    setCollectionToast(message)
    window.clearTimeout(window.__streamflixToastTimer)
    window.__streamflixToastTimer = window.setTimeout(() => {
      setCollectionToast('')
    }, 3200)
  }

  async function loadCollectionsData(currentUser = user) {
    setCollectionsLoading(true)
    setCollectionsError('')

    try {
      const publicPromise = getPublicCollections()
      const minePromise = currentUser?.id
        ? getMyCollections(currentUser.id)
        : Promise.resolve([])

      const [mine, pub] = await Promise.all([minePromise, publicPromise])
      setMyCollections(mine)
      setPublicCollections(pub)

      setSelectedCollection(current => {
        if (!current) return null
        return (
          mine.find(item => item.id === current.id) ||
          pub.find(item => item.id === current.id) ||
          null
        )
      })
    } catch (error) {
      setCollectionsError(error.message || 'Could not load collections.')
    } finally {
      setCollectionsLoading(false)
    }
  }

  useEffect(() => {
    loadCollectionsData(user)
    if (!user) {
      setMyCollections([])
      setCollectionsTab('public')
      setSelectedCollection(current => (current?.is_public ? current : null))
    } else {
      setCollectionsTab('mine')
    }
  }, [user?.id])

  function syncCollectionInState(updated) {
    setMyCollections(prev => {
      const exists = prev.some(item => item.id === updated.id)
      const next = exists
        ? prev.map(item => (item.id === updated.id ? updated : item))
        : [updated, ...prev]
      return next
    })

    setPublicCollections(prev => {
      if (!updated.is_public) {
        return prev.filter(item => item.id !== updated.id)
      }
      const exists = prev.some(item => item.id === updated.id)
      return exists
        ? prev.map(item => (item.id === updated.id ? updated : item))
        : [updated, ...prev]
    })

    setSelectedCollection(current =>
      current?.id === updated.id ? updated : current
    )
  }

  function openCreateCollectionModal(movieToAutoAdd = null) {
    if (!user) {
      openAuth()
      setAuthMessage('Please sign in to create personal collections.')
      return
    }
    setCollectionModalMode('create')
    setEditingCollection(null)
    setPendingMovieForCollection(movieToAutoAdd)
    setCollectionModalError('')
    setCollectionModalOpen(true)
  }

  function openEditCollectionModal(collection) {
    setCollectionModalMode('edit')
    setEditingCollection(collection)
    setPendingMovieForCollection(null)
    setCollectionModalError('')
    setCollectionModalOpen(true)
  }

  function closeCollectionModal() {
    setCollectionModalOpen(false)
    setEditingCollection(null)
    setPendingMovieForCollection(null)
    setCollectionModalError('')
  }

  async function handleSaveCollection({ name, description, isPublic }) {
    if (!user || collectionSaving) return

    setCollectionSaving(true)
    setCollectionModalError('')

    try {
      if (collectionModalMode === 'edit' && editingCollection) {
        const updated = await updateCollection(editingCollection.id, {
          name,
          description,
          isPublic
        })
        syncCollectionInState(updated)
        showToast(`Updated "${updated.name}".`)
      } else {
        const ownerName = user.user_metadata?.full_name || ''
        let created = await createCollection({
          userId: user.id,
          ownerName,
          name,
          description,
          isPublic
        })

        if (pendingMovieForCollection) {
          const insertedItem = await addMovieToCollection(
            created.id,
            pendingMovieForCollection
          )
          if (insertedItem) {
            created = {
              ...created,
              collection_items: [insertedItem]
            }
          }
          showToast(
            `Created "${created.name}" and added "${pendingMovieForCollection.title}".`
          )
        } else {
          showToast(`Created collection "${created.name}".`)
        }

        syncCollectionInState(created)
        setCollectionsTab('mine')
      }

      closeCollectionModal()
    } catch (error) {
      setCollectionModalError(error.message || 'Could not save collection.')
    } finally {
      setCollectionSaving(false)
    }
  }

  async function handleToggleCollectionVisibility(collection) {
    if (!user || togglingVisibility) return

    const nextVisibility = !collection.is_public
    setTogglingVisibility(true)

    const optimistic = { ...collection, is_public: nextVisibility }
    syncCollectionInState(optimistic)

    try {
      const updated = await updateCollection(collection.id, {
        isPublic: nextVisibility
      })
      syncCollectionInState(updated)
      showToast(
        nextVisibility
          ? `"${updated.name}" is now public.`
          : `"${updated.name}" is now private.`
      )
    } catch (error) {
      syncCollectionInState(collection)
      setCollectionsError(error.message || 'Could not update visibility.')
    } finally {
      setTogglingVisibility(false)
    }
  }

  async function handleConfirmDeleteCollection() {
    if (!collectionToDelete || deletingCollection) return

    setDeletingCollection(true)
    const target = collectionToDelete

    try {
      await deleteCollection(target.id)
      setMyCollections(prev => prev.filter(item => item.id !== target.id))
      setPublicCollections(prev => prev.filter(item => item.id !== target.id))
      if (selectedCollection?.id === target.id) {
        setSelectedCollection(null)
      }
      setCollectionToDelete(null)
      showToast(`Deleted "${target.name}".`)
    } catch (error) {
      setCollectionsError(error.message || 'Could not delete collection.')
    } finally {
      setDeletingCollection(false)
    }
  }

  async function handleToggleMovieInCollection(collection, movie, isIncluded) {
    if (!user) {
      openAuth()
      setAuthMessage('Please sign in to manage collections.')
      return
    }

    const mediaKey = String(movie.id)
    setPendingToggleMap(prev => ({ ...prev, [collection.id]: true }))

    try {
      if (isIncluded) {
        const optimistic = {
          ...collection,
          collection_items: (collection.collection_items || []).filter(
            item => item.media_key !== mediaKey
          )
        }
        syncCollectionInState(optimistic)
        await removeMovieFromCollection(collection.id, mediaKey)
        showToast(`Removed "${movie.title}" from "${collection.name}".`)
      } else {
        const insertedItem = await addMovieToCollection(collection.id, movie)
        if (insertedItem) {
          const updated = {
            ...collection,
            collection_items: [
              insertedItem,
              ...(collection.collection_items || []).filter(
                item => item.media_key !== mediaKey
              )
            ]
          }
          syncCollectionInState(updated)
        }
        showToast(`Added "${movie.title}" to "${collection.name}".`)
      }
    } catch (error) {
      syncCollectionInState(collection)
      showToast(error.message || 'Could not update collection.')
    } finally {
      setPendingToggleMap(prev => {
        const next = { ...prev }
        delete next[collection.id]
        return next
      })
    }
  }

  async function handleRemoveItemFromCollection(collectionId, mediaKey) {
    const collection =
      myCollections.find(item => item.id === collectionId) ||
      selectedCollection

    if (!collection) return

    setRemovingItemKey(mediaKey)
    const optimistic = {
      ...collection,
      collection_items: (collection.collection_items || []).filter(
        item => item.media_key !== mediaKey
      )
    }
    syncCollectionInState(optimistic)

    try {
      await removeMovieFromCollection(collectionId, mediaKey)
      showToast('Removed title from collection.')
    } catch (error) {
      syncCollectionInState(collection)
      setCollectionsError(error.message || 'Could not remove title.')
    } finally {
      setRemovingItemKey('')
    }
  }

  async function handleImportWatchlist() {
    if (!user || watchlist.length === 0 || importingWatchlist) return

    setImportingWatchlist(true)
    setCollectionsError('')

    try {
      const baseName = 'My Watchlist'
      const existingNames = new Set(
        myCollections.map(col => col.name.trim().toLowerCase())
      )
      let name = baseName
      let counter = 2
      while (existingNames.has(name.toLowerCase())) {
        name = `${baseName} ${counter}`
        counter += 1
      }

      const created = await importWatchlistToCollection({
        userId: user.id,
        ownerName: user.user_metadata?.full_name || '',
        watchlist,
        name,
        isPublic: false
      })
      syncCollectionInState(created)
      setSelectedCollection(created)
      showToast(`Imported ${watchlist.length} title(s) into "${created.name}".`)
    } catch (error) {
      setCollectionsError(error.message || 'Could not import watchlist.')
    } finally {
      setImportingWatchlist(false)
    }
  }

  useEffect(() => {
    if (selectedMovie) {
      loadReviews(selectedMovie.id)
    } else {
      setReviews([])
      setReviewText('')
      setReviewMessage('')
      setSelectedVerdict('MUST WATCH')
    }
  }, [selectedMovie?.id, user?.id])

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

  const displayedMovies = search.trim()
    ? searchResults
    : (showMyList
        ? watchlist
        : showSeries
          ? popularMovies.filter(item => item.mediaType === 'tv')
          : popularMovies
      ).filter(movie => {
        const genreQuery = category === 'Sci-Fi' ? 'science fiction' : category.toLowerCase()
        return category === 'All' || movie.genre.toLowerCase().includes(genreQuery)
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
    if (user?.id) {
      await updatePresence(user.id, false)
    }
    const { error } = await supabase.auth.signOut()

    if (error) {
      alert(error.message)
      return
    }

    setUser(null)
    setShowMyList(false)
    setShowSocial(false)
    setSocialBadges({ requests: 0, unreadDm: 0, unreadGroup: 0, total: 0 })
    setSelectedCollection(null)
  }

  useEffect(() => {
    if (!user?.id) return
    ensureMyProfile(user).catch(() => {})
    updatePresence(user.id, true)
    const handleUnload = () => updatePresence(user.id, false)
    window.addEventListener('beforeunload', handleUnload)
    return () => {
      window.removeEventListener('beforeunload', handleUnload)
      updatePresence(user.id, false)
    }
  }, [user?.id])

  function handleCloseWeekendPopup() {
    setShowWeekendPopup(false)
    dismissPopupForToday()
  }

  function handleExploreWeekendPicks() {
    setShowSocial(false)
    setShowVoting(false)
    setShowMyList(false)
    setShowSeries(false)
    setShowCollections(false)
    setSelectedCollection(null)
    setSearch('')
    window.setTimeout(() => {
      document.getElementById('weekend-picks')?.scrollIntoView({
        behavior: 'smooth'
      })
    }, 60)
  }

  function handleTriggerWeekendRandomPick() {
    handleExploreWeekendPicks()
    window.setTimeout(() => {
      weekendPicksRef.current?.openRandomPicker()
    }, 100)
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
            setShowSocial(false)
            setShowVoting(false)
            setShowMyList(false)
            setShowSeries(false)
            setShowCollections(false)
            setSelectedCollection(null)
            setCategory('All')
          }}>Home</button>

          <button onClick={() => {
            setShowSocial(false)
            setShowVoting(false)
            setShowMyList(false)
            setShowSeries(false)
            setShowCollections(false)
            setSelectedCollection(null)
            setCategory('All')
          }}>Movies</button>

          <button onClick={() => {
            setShowSocial(false)
            setShowVoting(false)
            setShowMyList(false)
            setShowSeries(true)
            setShowCollections(false)
            setSelectedCollection(null)
            setCategory('All')
            document.getElementById('movies')?.scrollIntoView({
              behavior: 'smooth'
            })
          }}>Series</button>

          <button onClick={() => {
            setShowSocial(false)
            setShowVoting(false)
            setShowSeries(false)
            setShowCollections(false)
            setSelectedCollection(null)
            setShowMyList(true)
          }}>
            My List ({watchlist.length})
          </button>

          <button
            className={showCollections ? 'nav-active' : ''}
            onClick={() => {
              setShowSocial(false)
              setShowVoting(false)
              setShowSeries(false)
              setShowMyList(false)
              setShowCollections(true)
              setSelectedCollection(null)
              setSearch('')
              document.getElementById('movies')?.scrollIntoView({
                behavior: 'smooth'
              })
            }}
          >
            Collections{user ? ` (${myCollections.length})` : ''}
          </button>
          <button
            className={showVoting ? 'nav-active' : ''}
            onClick={() => {
              setShowSocial(false)
              setShowVoting(true)
              setShowSeries(false)
              setShowMyList(false)
              setShowCollections(false)
              setSelectedCollection(null)
              setSearch('')
              document.getElementById('movies')?.scrollIntoView({
                behavior: 'smooth'
              })
            }}
          >
            🍿 Movie Voting
          </button>
          <button
            className={showSocial ? 'nav-active' : ''}
            onClick={() => {
              setSocialTab('friends')
              setShowSocial(true)
              setShowVoting(false)
              setShowSeries(false)
              setShowMyList(false)
              setShowCollections(false)
              setSelectedCollection(null)
              setSearch('')
              document.getElementById('movies')?.scrollIntoView({
                behavior: 'smooth'
              })
            }}
          >
            Friends &amp; Chat
            {user && socialBadges.total > 0 && (
              <span className="nav-badge">{socialBadges.total}</span>
            )}
          </button>
        </div>

        <div className="nav-actions">
          <input
            className="search-input"
            type="text"
            placeholder="Search movies or series..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />

          {user ? (
            <>
              <button
                type="button"
                className="social-chip"
                onClick={() => {
                  setSocialTab('profile')
                  setShowSocial(true)
                  setShowVoting(false)
                  setShowSeries(false)
                  setShowMyList(false)
                  setShowCollections(false)
                  setSearch('')
                  document.getElementById('movies')?.scrollIntoView({
                    behavior: 'smooth'
                  })
                }}
              >
                {user.user_metadata?.full_name || user.email}
              </button>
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

      {isWeekend && (
        <WeekendBannerPopup
          showPopup={showWeekendPopup}
          onClosePopup={handleCloseWeekendPopup}
          onExplorePicks={handleExploreWeekendPicks}
          onPickRandom={handleTriggerWeekendRandomPick}
        />
      )}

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
              setShowVoting(false)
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

      {isWeekend &&
        !search.trim() &&
        !showMyList &&
        !showSeries &&
        !showCollections &&
        !showVoting &&
        !showSocial && (
          <WeekendMoviePicks
            ref={weekendPicksRef}
            popularMovies={popularMovies}
            onSelectMovie={setSelectedMovie}
          />
        )}

      <main className="movies-section" id="movies">
        <h2>
          {search.trim()
            ? `Search Results for "${search.trim()}"`
            : showSocial
              ? 'Friends, Messaging & Groups'
              : showVoting
                ? 'Movie Voting'
                : showCollections
                  ? 'Custom Collections'
                  : showMyList
                    ? 'My Watchlist'
                    : showSeries
                      ? 'TV Series'
                      : 'Popular Movies'}
        </h2>

       {showSocial && !search.trim() ? (
  <SocialHub
    user={user}
    initialTab={socialTab}
    popularMovies={popularMovies}
    onOpenAuth={openAuth}
    onBadgesChange={setSocialBadges}
  />
) : showVoting && !search.trim() ? (
  <Voting user={user} />
) : showCollections && !search.trim() ? (
          <CollectionsView
            user={user}
            activeTab={collectionsTab}
            onTabChange={tab => {
              setCollectionsTab(tab)
              setSelectedCollection(null)
            }}
            myCollections={myCollections}
            publicCollections={publicCollections}
            selectedCollection={selectedCollection}
            loading={collectionsLoading}
            error={collectionsError}
            watchlistCount={watchlist.length}
            importingWatchlist={importingWatchlist}
            removingKey={removingItemKey}
            togglingVisibility={togglingVisibility}
            onOpenAuth={openAuth}
            onOpenCreate={() => openCreateCollectionModal(null)}
            onImportWatchlist={handleImportWatchlist}
            onOpenCollection={setSelectedCollection}
            onCloseCollection={() => setSelectedCollection(null)}
            onEditCollection={openEditCollectionModal}
            onDeleteCollection={setCollectionToDelete}
            onToggleVisibility={handleToggleCollectionVisibility}
            onRemoveItem={handleRemoveItemFromCollection}
            onSelectMovie={setSelectedMovie}
          />
        ) : (
          <>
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
            {moviesLoading && !search.trim() && (
              <p className="no-results">
                Loading amazing movies from TMDB...
              </p>
            )}

            {searchLoading && (
              <p className="no-results">
                Searching movies &amp; TV series...
              </p>
            )}

            {moviesError && (
              <p className="no-results">
                {moviesError}
              </p>
            )}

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

            {!moviesLoading && !searchLoading && displayedMovies.length === 0 && (
              <p className="no-results">No movies found!</p>
            )}
          </>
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

                  <AddToCollectionPopover
                    movie={selectedMovie}
                    user={user}
                    collections={myCollections}
                    pendingMap={pendingToggleMap}
                    onToggleMovie={handleToggleMovieInCollection}
                    onCreateNewForMovie={openCreateCollectionModal}
                    onRequireAuth={() => {
                      openAuth()
                      setAuthMessage('Please sign in to save titles to a collection.')
                    }}
                  />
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

                  {trailerLoading ? (
                    <p className="no-results">Loading trailer...</p>
                  ) : selectedMovie.trailer ? (
                    <iframe
                      src={`https://www.youtube-nocookie.com/embed/${selectedMovie.trailer}?autoplay=1&rel=0`}
                      title={`${selectedMovie.title} Trailer`}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                      allowFullScreen
                    ></iframe>
                  ) : (
                    <p className="no-results">Trailer unavailable for this title.</p>
                  )}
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

      <CollectionModal
        isOpen={collectionModalOpen}
        mode={collectionModalMode}
        initialCollection={editingCollection}
        saving={collectionSaving}
        errorMessage={collectionModalError}
        onClose={closeCollectionModal}
        onSubmit={handleSaveCollection}
      />

      {collectionToDelete && (
        <div
          className="modal-overlay"
          onClick={() => !deletingCollection && setCollectionToDelete(null)}
        >
          <div
            className="collection-modal confirm-modal"
            onClick={e => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
          >
            <h2>Delete Collection?</h2>
            <p className="collection-modal-subtitle">
              Are you sure you want to delete{' '}
              <strong>"{collectionToDelete.name}"</strong>? This will remove all
              saved movie associations in this collection and cannot be undone.
            </p>
            <div className="collection-modal-actions">
              <button
                type="button"
                className="secondary-btn"
                onClick={() => setCollectionToDelete(null)}
                disabled={deletingCollection}
              >
                Cancel
              </button>
              <button
                type="button"
                className="danger-btn"
                onClick={handleConfirmDeleteCollection}
                disabled={deletingCollection}
              >
                {deletingCollection ? 'Deleting...' : 'Delete Collection'}
              </button>
            </div>
          </div>
        </div>
      )}

      {collectionToast && (
        <div className="collection-toast" role="status">
          {collectionToast}
        </div>
      )}

      <footer className="footer">
        <div className="footer-brand">
          <h2 className="logo">STREAM<span>FLIX</span></h2>
          <p className="footer-tagline">Discover movies, watch trailers, and share your verdict.</p>
        </div>

        <div className="tmdb-attribution">
          <a
            href="https://www.themoviedb.org/"
            target="_blank"
            rel="noopener noreferrer"
            className="tmdb-logo-link"
            aria-label="The Movie Database (TMDB)"
          >
            <img
              src="/tmdb-logo.svg"
              alt="TMDB"
              className="tmdb-logo"
            />
          </a>
          <p className="tmdb-disclaimer">
            This website uses the{' '}
            <a
              href="https://www.themoviedb.org/"
              target="_blank"
              rel="noopener noreferrer"
            >
              TMDB
            </a>{' '}
            API but is not endorsed or certified by TMDB.
          </p>
        </div>
      </footer>
    </div>
  )
}

export default App