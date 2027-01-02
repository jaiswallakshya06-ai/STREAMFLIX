import { useState, useRef, useEffect } from 'react'

function AddToCollectionPopover({
  movie,
  user,
  collections,
  pendingMap,
  onToggleMovie,
  onCreateNewForMovie,
  onRequireAuth
}) {
  const [open, setOpen] = useState(false)
  const wrapperRef = useRef(null)

  useEffect(() => {
    function handleOutsideClick(event) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
        setOpen(false)
      }
    }

    if (open) {
      document.addEventListener('mousedown', handleOutsideClick)
    }

    return () => document.removeEventListener('mousedown', handleOutsideClick)
  }, [open])

  const movieKey = String(movie.id)
  const savedCount = collections.filter(col =>
    (col.collection_items || []).some(item => item.media_key === movieKey)
  ).length

  function handleTriggerClick() {
    if (!user) {
      onRequireAuth()
      return
    }
    setOpen(prev => !prev)
  }

  return (
    <div className="collection-popover-wrapper" ref={wrapperRef}>
      <button
        type="button"
        className="add-list-btn"
        onClick={handleTriggerClick}
        aria-expanded={open}
      >
        {savedCount > 0
          ? `📁 In ${savedCount} Collection${savedCount > 1 ? 's' : ''}`
          : '📁 Add to Collection'}
      </button>

      {open && user && (
        <div className="collection-popover" role="menu">
          <div className="collection-popover-header">
            <strong>Save to collection</strong>
            <button
              type="button"
              className="popover-close-btn"
              onClick={() => setOpen(false)}
              aria-label="Close collection picker"
            >
              ×
            </button>
          </div>

          {collections.length === 0 ? (
            <p className="collection-popover-empty">
              No collections yet. Create one below!
            </p>
          ) : (
            <div className="collection-popover-list">
              {collections.map(col => {
                const isIncluded = (col.collection_items || []).some(
                  item => item.media_key === movieKey
                )
                const isPending = Boolean(pendingMap[col.id])

                return (
                  <label
                    key={col.id}
                    className={`collection-popover-item ${isPending ? 'is-pending' : ''}`}
                  >
                    <input
                      type="checkbox"
                      checked={isIncluded}
                      disabled={isPending}
                      onChange={() => onToggleMovie(col, movie, isIncluded)}
                    />
                    <span className="popover-item-name">{col.name}</span>
                    <span className="popover-item-vis" title={col.is_public ? 'Public' : 'Private'}>
                      {col.is_public ? '🌐' : '🔒'}
                    </span>
                  </label>
                )
              })}
            </div>
          )}

          <button
            type="button"
            className="popover-create-btn"
            onClick={() => {
              setOpen(false)
              onCreateNewForMovie(movie)
            }}
          >
            ＋ Create New Collection
          </button>
        </div>
      )}
    </div>
  )
}

export default AddToCollectionPopover
