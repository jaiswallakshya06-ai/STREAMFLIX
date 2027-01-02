import { supabase } from './supabaseClient'

function sortItems(items = []) {
  return [...items].sort((a, b) => {
    if (a.position !== b.position) {
      return a.position - b.position
    }
    return new Date(b.added_at) - new Date(a.added_at)
  })
}

function normalizeCollection(collection) {
  return {
    ...collection,
    collection_items: sortItems(collection.collection_items)
  }
}

export function itemToMovie(item) {
  const numericId =
    item.media_type === 'tv'
      ? item.media_key
      : Number.isNaN(Number(item.media_key))
        ? item.media_key
        : Number(item.media_key)

  return {
    id: numericId,
    mediaKey: item.media_key,
    tmdbId: item.tmdb_id ?? null,
    title: item.title,
    genre: item.genre || (item.media_type === 'tv' ? 'TV Series' : 'Movie'),
    rating: item.rating || '0.0',
    year: item.release_year || 'N/A',
    duration: item.media_type === 'tv' ? 'TV Series' : 'Runtime unavailable',
    image: item.poster_url || '',
    trailer: '',
    description: 'Open title details to load the full synopsis and cast.',
    cast: [],
    mediaType: item.media_type === 'tv' ? 'tv' : 'movie'
  }
}

function formatSupabaseError(error, fallbackMessage) {
  if (error?.code === '23505') {
    return 'You already have a collection with that name.'
  }
  if (error?.code === '42P01' || error?.code === 'PGRST205') {
    return 'Collections database tables are not set up yet. Run supabase/migrations/20261231_collections.sql in your Supabase SQL Editor.'
  }
  return error?.message || fallbackMessage
}

function movieToRow(collectionId, movie, position = 0) {
  return {
    collection_id: collectionId,
    media_key: String(movie.id),
    tmdb_id: Number.isInteger(Number(movie.tmdbId)) ? Number(movie.tmdbId) : null,
    media_type: movie.mediaType === 'tv' ? 'tv' : 'movie',
    title: movie.title || 'Untitled',
    poster_url: movie.image || '',
    genre: movie.genre || '',
    release_year: movie.year || 'N/A',
    rating: String(movie.rating ?? '0.0'),
    position
  }
}

export async function getMyCollections(userId) {
  const { data, error } = await supabase
    .from('collections')
    .select('*, collection_items(*)')
    .eq('user_id', userId)
    .order('updated_at', { ascending: false })

  if (error) {
    throw new Error(formatSupabaseError(error, 'Could not load your collections.'))
  }

  return (data || []).map(normalizeCollection)
}

export async function getPublicCollections() {
  const { data, error } = await supabase
    .from('collections')
    .select('*, collection_items(*)')
    .eq('is_public', true)
    .order('updated_at', { ascending: false })

  if (error) {
    throw new Error(formatSupabaseError(error, 'Could not load public collections.'))
  }

  return (data || []).map(normalizeCollection)
}

export async function getCollectionById(collectionId) {
  const { data, error } = await supabase
    .from('collections')
    .select('*, collection_items(*)')
    .eq('id', collectionId)
    .single()

  if (error) {
    if (error.code === 'PGRST116') {
      throw new Error('This collection was not found or is private.')
    }
    throw new Error(formatSupabaseError(error, 'Could not load collection.'))
  }

  return normalizeCollection(data)
}

export async function createCollection({ userId, ownerName, name, description, isPublic }) {
  const trimmedName = name.trim()
  const trimmedDesc = (description || '').trim()

  const { data, error } = await supabase
    .from('collections')
    .insert({
      user_id: userId,
      owner_name: (ownerName || '').trim(),
      name: trimmedName,
      description: trimmedDesc,
      is_public: Boolean(isPublic)
    })
    .select('*, collection_items(*)')
    .single()

  if (error) {
    throw new Error(formatSupabaseError(error, 'Could not create collection.'))
  }

  return normalizeCollection(data)
}

export async function updateCollection(collectionId, { name, description, isPublic }) {
  const payload = {}

  if (name !== undefined) payload.name = name.trim()
  if (description !== undefined) payload.description = description.trim()
  if (isPublic !== undefined) payload.is_public = Boolean(isPublic)

  const { data, error } = await supabase
    .from('collections')
    .update(payload)
    .eq('id', collectionId)
    .select('*, collection_items(*)')
    .single()

  if (error) {
    throw new Error(formatSupabaseError(error, 'Could not update collection.'))
  }

  return normalizeCollection(data)
}

export async function deleteCollection(collectionId) {
  const { error } = await supabase
    .from('collections')
    .delete()
    .eq('id', collectionId)

  if (error) {
    throw new Error(formatSupabaseError(error, 'Could not delete collection.'))
  }
}

export async function addMovieToCollection(collectionId, movie) {
  const row = movieToRow(collectionId, movie)

  const { data, error } = await supabase
    .from('collection_items')
    .insert(row)
    .select('*')
    .single()

  if (error) {
    // Gracefully treat duplicates as already added
    if (error.code === '23505') {
      return null
    }
    throw new Error(formatSupabaseError(error, 'Could not add movie to collection.'))
  }

  return data
}

export async function removeMovieFromCollection(collectionId, mediaKey) {
  const { error } = await supabase
    .from('collection_items')
    .delete()
    .eq('collection_id', collectionId)
    .eq('media_key', String(mediaKey))

  if (error) {
    throw new Error(formatSupabaseError(error, 'Could not remove movie from collection.'))
  }
}

export async function importWatchlistToCollection({ userId, ownerName, watchlist, name, isPublic = false }) {
  const created = await createCollection({
    userId,
    ownerName,
    name,
    description: 'Imported from My List watchlist.',
    isPublic
  })

  if (!watchlist.length) {
    return created
  }

  const rows = watchlist.map((movie, index) => movieToRow(created.id, movie, index))

  const { data: insertedItems, error } = await supabase
    .from('collection_items')
    .insert(rows)
    .select('*')

  if (error) {
    throw new Error(formatSupabaseError(error, 'Collection created, but importing titles failed.'))
  }

  return normalizeCollection({
    ...created,
    collection_items: insertedItems || []
  })
}
