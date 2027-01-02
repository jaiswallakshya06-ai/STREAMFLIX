export const WEEKEND_GENRES = [
  'All',
  'Action',
  'Comedy',
  'Horror',
  'Thriller',
  'Romance',
  'Sci-Fi'
]

export const WEEKEND_VIBES = [
  { id: 'any', label: 'Any Vibe' },
  { id: 'crowd-pleaser', label: 'Crowd-Pleaser' },
  { id: 'mind-bender', label: 'Mind-Bender' },
  { id: 'date-night', label: 'Date Night' },
  { id: 'late-night', label: 'Late-Night Thrills' }
]

export const WEEKEND_MIN_RATINGS = [
  { value: 0, label: 'Any' },
  { value: 7.0, label: '7.0+' },
  { value: 7.5, label: '7.5+' },
  { value: 8.0, label: '8.0+' },
  { value: 8.5, label: '8.5+' }
]

export const WEEKEND_PREFS_KEY = 'streamflix-weekend-preferences'
export const WEEKEND_POPUP_DISMISSED_KEY = 'streamflix-weekend-popup-dismissed'

const DEFAULT_PREFERENCES = {
  preferredGenres: [],
  minRating: 0,
  vibe: 'any',
  savedMovieIds: []
}

/**
 * Returns true on Friday (5), Saturday (6), or Sunday (0).
 */
export function isWeekendDay(date = new Date()) {
  const day = date.getDay()
  return day === 0 || day === 5 || day === 6
}

export function getWeekendDayName(date = new Date()) {
  const names = [
    'Sunday',
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday'
  ]
  return names[date.getDay()]
}

export function getTodayDateKey(date = new Date()) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function loadWeekendPreferences() {
  try {
    const raw = localStorage.getItem(WEEKEND_PREFS_KEY)
    if (!raw) return { ...DEFAULT_PREFERENCES }
    const parsed = JSON.parse(raw)
    return {
      preferredGenres: Array.isArray(parsed.preferredGenres)
        ? parsed.preferredGenres
        : [],
      minRating: Number.isFinite(Number(parsed.minRating))
        ? Number(parsed.minRating)
        : 0,
      vibe: typeof parsed.vibe === 'string' ? parsed.vibe : 'any',
      savedMovieIds: Array.isArray(parsed.savedMovieIds)
        ? parsed.savedMovieIds
        : []
    }
  } catch {
    return { ...DEFAULT_PREFERENCES }
  }
}

export function saveWeekendPreferences(prefs) {
  try {
    localStorage.setItem(WEEKEND_PREFS_KEY, JSON.stringify(prefs))
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function isPopupDismissedToday() {
  try {
    return localStorage.getItem(WEEKEND_POPUP_DISMISSED_KEY) === getTodayDateKey()
  } catch {
    return false
  }
}

export function dismissPopupForToday() {
  try {
    localStorage.setItem(WEEKEND_POPUP_DISMISSED_KEY, getTodayDateKey())
  } catch {
    // Ignore storage errors
  }
}

export function normalizeGenreString(genre = '') {
  return String(genre).toLowerCase().replace(/science fiction/g, 'sci-fi')
}

export function movieMatchesGenre(movie, selectedGenre) {
  if (!selectedGenre || selectedGenre === 'All') return true
  const normalized = normalizeGenreString(movie.genre)
  return normalized.includes(selectedGenre.toLowerCase())
}

/**
 * Curated weekend-ready movie picks covering all filter genres
 * (Action, Comedy, Horror, Thriller, Romance, Sci-Fi).
 * Compatible with App.jsx's selectedMovie modal format (includes tmdbId).
 */
export const CURATED_WEEKEND_MOVIES = [
  {
    id: 1,
    tmdbId: 157336,
    title: 'Interstellar',
    genre: 'Sci-Fi, Adventure, Drama',
    rating: '8.7',
    year: '2014',
    duration: '2h 49m',
    vibe: 'mind-bender',
    image: 'https://image.tmdb.org/t/p/w500/gEU2QniE6E77NI6lCU6MxlNBvIx.jpg',
    backdrop: 'https://image.tmdb.org/t/p/w1280/rAiYTfKGqDCRIIqo664sY9XZIvQ.jpg',
    trailer: 'zSWdZVtXT7E',
    description:
      'A team of explorers travels through a wormhole in space in an attempt to ensure humanity’s survival.',
    cast: ['Matthew McConaughey', 'Anne Hathaway', 'Jessica Chastain'],
    mediaType: 'movie'
  },
  {
    id: 2,
    tmdbId: 27205,
    title: 'Inception',
    genre: 'Sci-Fi, Thriller, Action',
    rating: '8.8',
    year: '2010',
    duration: '2h 28m',
    vibe: 'mind-bender',
    image: 'https://image.tmdb.org/t/p/w500/oYuLEt3zVCKq57qu2F8dT7NIa6f.jpg',
    backdrop: 'https://image.tmdb.org/t/p/w1280/8ZTVqvKDQ8emSGUEMjsS4yHAwrp.jpg',
    trailer: 'YoHD9XEInc0',
    description:
      'A skilled thief who enters people’s dreams to steal secrets faces his most impossible mission yet: planting an idea.',
    cast: ['Leonardo DiCaprio', 'Joseph Gordon-Levitt', 'Elliot Page'],
    mediaType: 'movie'
  },
  {
    id: 3,
    tmdbId: 155,
    title: 'The Dark Knight',
    genre: 'Action, Thriller, Crime',
    rating: '9.0',
    year: '2008',
    duration: '2h 32m',
    vibe: 'crowd-pleaser',
    image: 'https://image.tmdb.org/t/p/w500/qJ2tW6WMUDux911r6m7haRef0WH.jpg',
    backdrop: 'https://image.tmdb.org/t/p/w1280/nMKdUUepR0i5zn0y1T4CsSB5chy.jpg',
    trailer: 'EXeTwQWrcwY',
    description:
      'Batman raises the stakes in his war on crime as the anarchic Joker unleashes chaos across Gotham City.',
    cast: ['Christian Bale', 'Heath Ledger', 'Aaron Eckhart'],
    mediaType: 'movie'
  },
  {
    id: 120467,
    tmdbId: 120467,
    title: 'The Grand Budapest Hotel',
    genre: 'Comedy, Adventure, Drama',
    rating: '8.1',
    year: '2014',
    duration: '1h 39m',
    vibe: 'crowd-pleaser',
    image: 'https://image.tmdb.org/t/p/w500/eWdyYQreja6JGCzqHWXpWHDrrPo.jpg',
    backdrop: 'https://image.tmdb.org/t/p/w1280/nX5XotM9yprCKarRH4fzOq1VM1J.jpg',
    trailer: '1Fg5iWmQjwk',
    description:
      'A quirky concierge and his trusted lobby boy get swept up in the theft of a priceless Renaissance painting.',
    cast: ['Ralph Fiennes', 'Tony Revolori', 'Saoirse Ronan'],
    mediaType: 'movie'
  },
  {
    id: 546554,
    tmdbId: 546554,
    title: 'Knives Out',
    genre: 'Comedy, Thriller, Mystery',
    rating: '7.9',
    year: '2019',
    duration: '2h 10m',
    vibe: 'crowd-pleaser',
    image: 'https://image.tmdb.org/t/p/w500/pThyQovXQrw2m0s9x82twj48Jq4.jpg',
    backdrop: 'https://image.tmdb.org/t/p/w1280/4HWAQu28e2yaWrtupFPGFkdNU7V.jpg',
    trailer: 'qGqiHJTsRkQ',
    description:
      'A razor-sharp detective investigates the suspicious death of a wealthy crime novelist surrounded by his scheming family.',
    cast: ['Daniel Craig', 'Ana de Armas', 'Chris Evans'],
    mediaType: 'movie'
  },
  {
    id: 419430,
    tmdbId: 419430,
    title: 'Get Out',
    genre: 'Horror, Thriller, Mystery',
    rating: '7.8',
    year: '2017',
    duration: '1h 44m',
    vibe: 'late-night',
    image: 'https://image.tmdb.org/t/p/w500/tFXcEccSQMf3lfhfXKSU9iRBpa3.jpg',
    backdrop: 'https://image.tmdb.org/t/p/w1280/3P52oz9HPQWxcwHOwxtyrVV1LKi.jpg',
    trailer: 'DzfpyUB60YY',
    description:
      'A young man’s weekend visit to meet his girlfriend’s family spirals into a chilling, unforgettable nightmare.',
    cast: ['Daniel Kaluuya', 'Allison Williams', 'Bradley Whitford'],
    mediaType: 'movie'
  },
  {
    id: 447332,
    tmdbId: 447332,
    title: 'A Quiet Place',
    genre: 'Horror, Sci-Fi, Thriller',
    rating: '7.5',
    year: '2018',
    duration: '1h 30m',
    vibe: 'late-night',
    image: 'https://image.tmdb.org/t/p/w500/nAU74GmpUk7t5iklEp3bufwDq4n.jpg',
    backdrop: 'https://image.tmdb.org/t/p/w1280/roYyPiQDQKmIKUEhO912693tSja.jpg',
    trailer: 'WR7cc5t7tv8',
    description:
      'In a post-apocalyptic world, a family must live in absolute silence while hiding from creatures that hunt by sound.',
    cast: ['Emily Blunt', 'John Krasinski', 'Millicent Simmonds'],
    mediaType: 'movie'
  },
  {
    id: 313369,
    tmdbId: 313369,
    title: 'La La Land',
    genre: 'Romance, Comedy, Drama',
    rating: '8.0',
    year: '2016',
    duration: '2h 8m',
    vibe: 'date-night',
    image: 'https://image.tmdb.org/t/p/w500/uDO8zWDhfWwoFdKS4fzkUJt0Rf0.jpg',
    backdrop: 'https://image.tmdb.org/t/p/w1280/nadTlnTE6DdgmYsN4iWc2a2wiaI.jpg',
    trailer: '0pdqf4P9MB8',
    description:
      'An aspiring actress and a passionate jazz pianist fall in love while chasing big dreams in glittering Los Angeles.',
    cast: ['Ryan Gosling', 'Emma Stone', 'John Legend'],
    mediaType: 'movie'
  },
  {
    id: 122906,
    tmdbId: 122906,
    title: 'About Time',
    genre: 'Romance, Comedy, Drama',
    rating: '7.8',
    year: '2013',
    duration: '2h 3m',
    vibe: 'date-night',
    image: 'https://image.tmdb.org/t/p/w500/iR1bQtSJgN42n41N5h6h7tO2K0K.jpg',
    backdrop: 'https://image.tmdb.org/t/p/w1280/bL2gM3h5mR1l8U3H2z6H9q3qW3A.jpg',
    trailer: 'T7A810duHvw',
    description:
      'Upon learning the men in his family can time travel, a young man uses the gift to improve his love life and savor every moment.',
    cast: ['Domhnall Gleeson', 'Rachel McAdams', 'Bill Nighy'],
    mediaType: 'movie'
  },
  {
    id: 76341,
    tmdbId: 76341,
    title: 'Mad Max: Fury Road',
    genre: 'Action, Sci-Fi, Adventure',
    rating: '8.1',
    year: '2015',
    duration: '2h 0m',
    vibe: 'crowd-pleaser',
    image: 'https://image.tmdb.org/t/p/w500/hA2ple9q4qnwxp3hKVNhroipsir.jpg',
    backdrop: 'https://image.tmdb.org/t/p/w1280/gqrnQA6Xppdl8vIb2eJc58VC1tW.jpg',
    trailer: 'hEJnMQG9ev8',
    description:
      'In a stark desert wasteland, a lone drifter joins a fierce rebel warrior on a high-octane race for freedom.',
    cast: ['Tom Hardy', 'Charlize Theron', 'Nicholas Hoult'],
    mediaType: 'movie'
  },
  {
    id: 438631,
    tmdbId: 438631,
    title: 'Dune',
    genre: 'Sci-Fi, Adventure, Action',
    rating: '8.0',
    year: '2021',
    duration: '2h 35m',
    vibe: 'mind-bender',
    image: 'https://image.tmdb.org/t/p/w500/d5NXSklXo0qyIYkgV94XAgMIckC.jpg',
    backdrop: 'https://image.tmdb.org/t/p/w1280/jYEW5xZkZk2WTrdbMGAPFuBqbDc.jpg',
    trailer: 'n9xhJrPXop4',
    description:
      'A gifted young noble must journey to the most dangerous desert planet in the universe to protect his family’s future.',
    cast: ['Timothée Chalamet', 'Rebecca Ferguson', 'Zendaya'],
    mediaType: 'movie'
  },
  {
    id: 372058,
    tmdbId: 372058,
    title: 'Your Name.',
    genre: 'Romance, Drama, Fantasy',
    rating: '8.4',
    year: '2016',
    duration: '1h 46m',
    vibe: 'date-night',
    image: 'https://image.tmdb.org/t/p/w500/q719jXXEzOoYaps6babgKnONONX.jpg',
    backdrop: 'https://image.tmdb.org/t/p/w1280/dIWwZW7dJJtqC6CgWzYkNVKIUm8.jpg',
    trailer: 'xU47nhruN-Q',
    description:
      'Two strangers mysteriously begin swapping bodies across time and distance, forging an unforgettable connection.',
    cast: ['Ryunosuke Kamiki', 'Mone Kamishiraishi', 'Ryo Narita'],
    mediaType: 'movie'
  }
]
