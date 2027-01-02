function CollectionCard({ collection, isOwner, onOpen, onEdit, onDelete }) {
  const items = collection.collection_items || []
  const previewPosters = items
    .map(item => ({ id: item.id, url: item.poster_url, title: item.title }))
    .filter(item => item.url)
    .slice(0, 4)

  const countLabel = items.length === 1 ? '1 title' : `${items.length} titles`

  return (
    <article
      className="collection-card"
      onClick={() => onOpen(collection)}
      role="button"
      tabIndex={0}
      onKeyDown={e => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onOpen(collection)
        }
      }}
    >
      <div className="poster-collage">
        {previewPosters.length === 0 ? (
          <div className="poster-collage-empty">
            <span>🎬</span>
            <p>Empty Collection</p>
          </div>
        ) : (
          <div className={`collage-grid count-${previewPosters.length}`}>
            {previewPosters.map(poster => (
              <img key={poster.id} src={poster.url} alt={poster.title} />
            ))}
          </div>
        )}

        <span
          className={`visibility-badge ${collection.is_public ? 'is-public' : 'is-private'}`}
        >
          {collection.is_public ? '🌐 Public' : '🔒 Private'}
        </span>
      </div>

      <div className="collection-card-body">
        <div className="collection-card-header">
          <h3>{collection.name}</h3>
          <span className="collection-count">{countLabel}</span>
        </div>

        {collection.description && (
          <p className="collection-card-desc">{collection.description}</p>
        )}

        <div className="collection-card-footer">
          <small className="collection-owner">
            {isOwner
              ? 'By You'
              : collection.owner_name
                ? `By ${collection.owner_name}`
                : 'Community Collection'}
          </small>

          {isOwner && (
            <div
              className="collection-card-actions"
              onClick={e => e.stopPropagation()}
            >
              <button
                type="button"
                className="icon-action-btn"
                title="Edit collection"
                aria-label={`Edit ${collection.name}`}
                onClick={() => onEdit(collection)}
              >
                Edit
              </button>
              <button
                type="button"
                className="icon-action-btn danger"
                title="Delete collection"
                aria-label={`Delete ${collection.name}`}
                onClick={() => onDelete(collection)}
              >
                Delete
              </button>
            </div>
          )}
        </div>
      </div>
    </article>
  )
}

export default CollectionCard
