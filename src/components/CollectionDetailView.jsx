import { itemToMovie } from '../collectionsService'

function CollectionDetailView({
  collection,
  isOwner,
  removingKey,
  togglingVisibility,
  onBack,
  onEdit,
  onToggleVisibility,
  onDelete,
  onRemoveItem,
  onSelectMovie
}) {
  const items = collection.collection_items || []
  const countLabel = items.length === 1 ? '1 title' : `${items.length} titles`

  return (
    <section className="collection-detail">
      <button type="button" className="back-link-btn" onClick={onBack}>
        ← Back to Collections
      </button>

      <div className="collection-detail-header">
        <div className="collection-detail-info">
          <div className="collection-detail-badges">
            <span
              className={`visibility-badge inline ${collection.is_public ? 'is-public' : 'is-private'}`}
            >
              {collection.is_public ? '🌐 Public' : '🔒 Private'}
            </span>
            <span className="collection-detail-meta">{countLabel}</span>
            <span className="collection-detail-meta">
              {isOwner
                ? 'By You'
                : collection.owner_name
                  ? `By ${collection.owner_name}`
                  : 'Community Collection'}
            </span>
          </div>

          <h2>{collection.name}</h2>

          {collection.description && (
            <p className="collection-detail-desc">{collection.description}</p>
          )}
        </div>

        {isOwner && (
          <div className="collection-detail-actions">
            <button
              type="button"
              className="secondary-btn"
              onClick={() => onToggleVisibility(collection)}
              disabled={togglingVisibility}
            >
              {togglingVisibility
                ? 'Updating...'
                : collection.is_public
                  ? 'Make Private'
                  : 'Make Public'}
            </button>
            <button
              type="button"
              className="secondary-btn"
              onClick={() => onEdit(collection)}
            >
              Edit
            </button>
            <button
              type="button"
              className="danger-btn"
              onClick={() => onDelete(collection)}
            >
              Delete
            </button>
          </div>
        )}
      </div>

      {items.length === 0 ? (
        <div className="collection-empty-state">
          <span className="empty-icon">🍿</span>
          <h3>No titles in this collection yet</h3>
          <p>
            Open any movie or TV series and click <strong>Add to Collection</strong> to start building this list.
          </p>
        </div>
      ) : (
        <div className="movie-grid">
          {items.map(item => {
            const movieObj = itemToMovie(item)
            const isRemoving = removingKey === item.media_key

            return (
              <div
                className="movie-card collection-movie-card"
                key={item.id}
                onClick={() => onSelectMovie(movieObj)}
              >
                {isOwner && (
                  <button
                    type="button"
                    className="remove-item-btn"
                    title="Remove from collection"
                    aria-label={`Remove ${item.title} from ${collection.name}`}
                    disabled={isRemoving}
                    onClick={e => {
                      e.stopPropagation()
                      onRemoveItem(collection.id, item.media_key)
                    }}
                  >
                    {isRemoving ? '…' : '×'}
                  </button>
                )}

                {item.poster_url ? (
                  <img src={item.poster_url} alt={item.title} />
                ) : (
                  <div className="poster-fallback">🎬</div>
                )}
                <h3>{item.title}</h3>
                <p>
                  {item.genre || (item.media_type === 'tv' ? 'TV Series' : 'Movie')} · ⭐ {item.rating || '0.0'}
                </p>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}

export default CollectionDetailView
