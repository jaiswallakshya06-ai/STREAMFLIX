import CollectionCard from './CollectionCard'
import CollectionDetailView from './CollectionDetailView'

function CollectionsView({
  user,
  activeTab,
  onTabChange,
  myCollections,
  publicCollections,
  selectedCollection,
  loading,
  error,
  watchlistCount,
  importingWatchlist,
  removingKey,
  togglingVisibility,
  onOpenAuth,
  onOpenCreate,
  onImportWatchlist,
  onOpenCollection,
  onCloseCollection,
  onEditCollection,
  onDeleteCollection,
  onToggleVisibility,
  onRemoveItem,
  onSelectMovie
}) {
  const activeList = activeTab === 'mine' ? myCollections : publicCollections

  if (selectedCollection) {
    const isOwner = Boolean(user && selectedCollection.user_id === user.id)
    return (
      <CollectionDetailView
        collection={selectedCollection}
        isOwner={isOwner}
        removingKey={removingKey}
        togglingVisibility={togglingVisibility}
        onBack={onCloseCollection}
        onEdit={onEditCollection}
        onToggleVisibility={onToggleVisibility}
        onDelete={onDeleteCollection}
        onRemoveItem={onRemoveItem}
        onSelectMovie={onSelectMovie}
      />
    )
  }

  return (
    <section className="collections-view">
      <div className="collections-toolbar">
        <div className="category-buttons collections-tabs">
          <button
            type="button"
            className={activeTab === 'mine' ? 'active' : ''}
            onClick={() => onTabChange('mine')}
          >
            My Collections ({myCollections.length})
          </button>
          <button
            type="button"
            className={activeTab === 'public' ? 'active' : ''}
            onClick={() => onTabChange('public')}
          >
            Public Collections ({publicCollections.length})
          </button>
        </div>

        <div className="collections-cta-group">
          {user && watchlistCount > 0 && activeTab === 'mine' && (
            <button
              type="button"
              className="secondary-btn"
              onClick={onImportWatchlist}
              disabled={importingWatchlist}
            >
              {importingWatchlist
                ? 'Importing...'
                : `Import My List (${watchlistCount})`}
            </button>
          )}
          <button
            type="button"
            className="signin-btn"
            onClick={user ? onOpenCreate : onOpenAuth}
          >
            ＋ New Collection
          </button>
        </div>
      </div>

      {error && (
        <p className="collection-error banner" role="alert">
          {error}
        </p>
      )}

      {loading && (
        <p className="no-results">Loading collections...</p>
      )}

      {!loading && activeTab === 'mine' && !user && (
        <div className="collection-empty-state">
          <span className="empty-icon">🔐</span>
          <h3>Sign in to create personal collections</h3>
          <p>
            Save your favorite movies into custom public or private lists synced across devices.
          </p>
          <button type="button" className="signin-btn" onClick={onOpenAuth}>
            Sign In / Create Account
          </button>
        </div>
      )}

      {!loading && (activeTab === 'public' || user) && activeList.length === 0 && (
        <div className="collection-empty-state">
          <span className="empty-icon">🎞️</span>
          <h3>
            {activeTab === 'mine'
              ? 'You have no collections yet'
              : 'No public collections yet'}
          </h3>
          <p>
            {activeTab === 'mine'
              ? 'Create your first collection to organize movies by mood, genre, or watchlist.'
              : 'Make one of your collections public to share it with the STREAMFLIX community.'}
          </p>
          {activeTab === 'mine' && (
            <button type="button" className="signin-btn" onClick={onOpenCreate}>
              ＋ Create First Collection
            </button>
          )}
        </div>
      )}

      {!loading && (activeTab === 'public' || user) && activeList.length > 0 && (
        <div className="collection-grid">
          {activeList.map(collection => (
            <CollectionCard
              key={collection.id}
              collection={collection}
              isOwner={Boolean(user && collection.user_id === user.id)}
              onOpen={onOpenCollection}
              onEdit={onEditCollection}
              onDelete={onDeleteCollection}
            />
          ))}
        </div>
      )}
    </section>
  )
}

export default CollectionsView
