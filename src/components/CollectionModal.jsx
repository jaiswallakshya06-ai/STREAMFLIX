import { useState, useEffect } from 'react'

function CollectionModal({
  isOpen,
  mode = 'create',
  initialCollection = null,
  saving = false,
  errorMessage = '',
  onClose,
  onSubmit
}) {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [isPublic, setIsPublic] = useState(false)
  const [localError, setLocalError] = useState('')

  useEffect(() => {
    if (isOpen) {
      setName(initialCollection?.name || '')
      setDescription(initialCollection?.description || '')
      setIsPublic(Boolean(initialCollection?.is_public))
      setLocalError('')
    }
  }, [isOpen, initialCollection])

  if (!isOpen) return null

  const displayedError = localError || errorMessage

  async function handleSubmit(event) {
    event.preventDefault()

    const trimmedName = name.trim()
    if (!trimmedName) {
      setLocalError('Please enter a collection name.')
      return
    }
    if (trimmedName.length > 80) {
      setLocalError('Collection name must be 80 characters or fewer.')
      return
    }
    if (description.length > 300) {
      setLocalError('Description must be 300 characters or fewer.')
      return
    }

    setLocalError('')
    await onSubmit({
      name: trimmedName,
      description: description.trim(),
      isPublic
    })
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="collection-modal"
        onClick={e => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="collection-modal-title"
      >
        <button className="close-btn" onClick={onClose} aria-label="Close modal">
          ×
        </button>

        <h2 id="collection-modal-title">
          {mode === 'edit' ? 'Edit Collection' : 'Create New Collection'}
        </h2>
        <p className="collection-modal-subtitle">
          Organize your favorite movies and TV series and choose who can view them.
        </p>

        <form onSubmit={handleSubmit} className="collection-form">
          <label className="collection-field">
            <span className="field-label">
              Collection Name
              <small>{name.length}/80</small>
            </span>
            <input
              type="text"
              placeholder="e.g. Weekend Sci-Fi Picks"
              value={name}
              onChange={e => setName(e.target.value)}
              maxLength={80}
              required
              autoFocus
            />
          </label>

          <label className="collection-field">
            <span className="field-label">
              Description <em>(optional)</em>
              <small>{description.length}/300</small>
            </span>
            <textarea
              placeholder="What ties these movies together?"
              value={description}
              onChange={e => setDescription(e.target.value)}
              maxLength={300}
              rows={3}
            />
          </label>

          <div className="collection-field">
            <span className="field-label">Visibility</span>
            <div className="visibility-options">
              <button
                type="button"
                className={`visibility-option ${!isPublic ? 'selected' : ''}`}
                onClick={() => setIsPublic(false)}
              >
                <strong>🔒 Private</strong>
                <small>Only you can see this collection</small>
              </button>

              <button
                type="button"
                className={`visibility-option ${isPublic ? 'selected' : ''}`}
                onClick={() => setIsPublic(true)}
              >
                <strong>🌐 Public</strong>
                <small>Visible to everyone on STREAMFLIX</small>
              </button>
            </div>
          </div>

          {displayedError && (
            <p className="collection-error" role="alert">
              {displayedError}
            </p>
          )}

          <div className="collection-modal-actions">
            <button
              type="button"
              className="secondary-btn"
              onClick={onClose}
              disabled={saving}
            >
              Cancel
            </button>
            <button type="submit" className="signin-btn" disabled={saving}>
              {saving
                ? 'Saving...'
                : mode === 'edit'
                  ? 'Save Changes'
                  : 'Create Collection'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default CollectionModal
