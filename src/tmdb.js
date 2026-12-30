const API_KEY = import.meta.env.VITE_TMDB_API_KEY;

const BASE_URL = "https://api.themoviedb.org/3";

export const IMAGE_BASE_URL = "https://image.tmdb.org/t/p/";

async function tmdbFetch(endpoint) {
  if (!API_KEY) {
    throw new Error("TMDB API key is missing. Check .env.local");
  }

  const response = await fetch(
    `${BASE_URL}${endpoint}${endpoint.includes("?") ? "&" : "?"}api_key=${API_KEY}`
  );

  if (!response.ok) {
    throw new Error(`TMDB Error: ${response.status}`);
  }

  return response.json();
}

export const getPopularMovies = () =>
  tmdbFetch("/movie/popular");

export const getUpcomingMovies = () =>
  tmdbFetch("/movie/upcoming");

export const getNowPlayingMovies = () =>
  tmdbFetch("/movie/now_playing");

export const getTopRatedMovies = () =>
  tmdbFetch("/movie/top_rated");

export const getMovieDetails = (movieId) =>
  tmdbFetch(`/movie/${movieId}?append_to_response=credits,videos`);
export const getTVDetails = (tvId) =>
  tmdbFetch(`/tv/${tvId}?append_to_response=credits,videos`);

export const getMovieGenres = () =>
  tmdbFetch("/genre/movie/list");

export const searchMovies = (query) =>
  tmdbFetch(`/search/movie?query=${encodeURIComponent(query)}`);
export const searchTV = (query) =>
  tmdbFetch(`/search/tv?query=${encodeURIComponent(query)}`);