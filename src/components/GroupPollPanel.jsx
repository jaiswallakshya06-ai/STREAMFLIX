import { useState, useEffect } from 'react'
import { searchMovies } from '../tmdb'
import {
  createGroupPoll,
  castOrChangeVote,
  closeGroupPoll,
  announceWatchingMovie,
  markMovieWatched,
  addGroupDiscussion
} from '../socialService'

function formatTimeLeft(deadline) {
  if (!deadline) return null
  const diff = new Date(deadline).getTime() - Date.now()
  if (diff <= 0) return 'Expired'
  const mins = Math.floor(diff / 60000)
  const hrs = Math.floor(mins / 60)
  const days = Math.floor(hrs / 24)
  if (days > 0) return `${days}d ${hrs % 24}h left`
  if (hrs > 0) return `${hrs}h ${mins % 60}m left`
  return `${mins}m left`
}

function AvatarCircle({ profile, size = 24 }) {
  const label = (profile?.display_name || profile?.username || '?').charAt(0).toUpperCase()
  if (profile?.avatar_url) {
    return (
      <img
        src={profile.avatar_url}
        alt={profile.username || 'User'}
        className="social-avatar-img"
        style={{ width: size, height: size }}
      />
    )
  }
  return (
    <span
      className="social-avatar-fallback"
      style={{ width: size, height: size, fontSize: Math.max(10, Math.round(size * 0.45)) }}
    >
      {label}
    </span>
  )
}

function GroupPollPanel({
  group,
  polls,
  user,
  popularMovies = [],
  watchedKeys,
  onRefresh,
  onNotify
}) {
  const [showCreateForm, setShowCreateForm] = useState(false)
  const [pollTitle, setPollTitle] = useState('')
  const [deadline, setDeadline] = useState('')
  const [selectedMovies, setSelectedMovies] = useState([])
  const [parentPollId, setParentPollId] = useState(null)

  const [movieQuery, setMovieQuery] = useState('')
  const [searchResults, setSearchResults] = useState([])
  const [searching, setSearching] = useState(false)
  const [creating, setCreating] = useState(false)
  const [busyPollId, setBusyPollId] = useState('')
  const [localError, setLocalError] = useState('')

  const [discussionDrafts, setDiscussionDrafts] = useState({})
  const [discussionRatings, setDiscussionRatings] = useState({})
  const [openDiscussions, setOpenDiscussions] = useState({})
  const [nowTick, setNowTick] = useState(() => Date.now())

  // Update countdown timer every 30s and auto-close expired polls
  useEffect(() => {
    const interval = window.setInterval(() => {
      setNowTick(Date.now())
    }, 30000)
    return () => window.clearInterval(interval)
  }, [])

  useEffect(() => {
    const expiredOpen = polls.filter(
      p => p.status === 'open' && p.deadline && new Date(p.deadline).getTime() <= nowTick
    )
    if (expiredOpen.length === 0) return

    let active = true
    async function autoClose() {
      for (const poll of expiredOpen) {
        try {
          await closeGroupPoll(poll.id)
        } catch {
          // Ignore if another member already closed it
        }
      }
      if (active) onRefresh()
    }
    autoClose()
    return () => {
      active = false
    }
  }, [polls, nowTick, onRefresh])

  // Debounced TMDB search for adding movie options
  useEffect(() => {
    const q = movieQuery.trim()
    if (!q) {
      setSearchResults([])
      return
    }
    let active = true
    const timer = window.setTimeout(async () => {
      try {
        setSearching(true)
        const data = await searchMovies(q)
        if (active) {
          setSearchResults(
            (data.results || []).slice(0, 6).map(m => ({
              tmdbId: m.id,
              title: m.title,
              image: m.poster_path ? `https://image.tmdb.org/t/p/w500${m.poster_path}` : '',
              genre: 'Movie',
              year: m.release_date?.slice(0, 4) || 'N/A',
              rating: m.vote_average ? m.vote_average.toFixed(1) : '0.0',
              description: m.overview || ''
            }))
          )
        }
      } catch {
        if (active) setSearchResults([])
      } finally {
        if (active) setSearching(false)
      }
    }, 350)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [movieQuery])

  function addOption(movie) {
    const key = movie.tmdbId || movie.title
    if (selectedMovies.some(m => (m.tmdbId || m.title) === key)) return
    setSelectedMovies(prev => [...prev, movie])
  }

  function removeOption(index) {
    setSelectedMovies(prev => prev.filter((_, i) => i !== index))
  }

  async function handleCreatePoll(e) {
    e.preventDefault()
    if (!pollTitle.trim()) {
      setLocalError('Please enter a poll title.')
      return
    }
    if (selectedMovies.length < 2) {
      setLocalError('Add at least 2 movie options.')
      return
    }
    try {
      setCreating(true)
      setLocalError('')
      await createGroupPoll({
        groupId: group.id,
        createdBy: user.id,
        title: pollTitle,
        deadline: deadline || null,
        options: selectedMovies,
        parentPollId
      })
      setPollTitle('')
      setDeadline('')
      setSelectedMovies([])
      setMovieQuery('')
      setSearchResults([])
      setParentPollId(null)
      setShowCreateForm(false)
      onNotify?.('Movie poll created!')
      await onRefresh()
    } catch (err) {
      setLocalError(err.message)
    } finally {
      setCreating(false)
    }
  }

  async function handleVote(pollId, optionId) {
    try {
      setBusyPollId(pollId)
      setLocalError('')
      await castOrChangeVote(pollId, optionId, user.id)
      onNotify?.('Vote saved!')
      await onRefresh()
    } catch (err) {
      setLocalError(err.message)
    } finally {
      setBusyPollId('')
    }
  }

  async function handleClosePoll(pollId) {
    try {
      setBusyPollId(pollId)
      setLocalError('')
      const result = await closeGroupPoll(pollId)
      if (result?.status === 'tie') {
        onNotify?.('Poll ended in a tie! Start a tie-breaker vote.')
      } else {
        onNotify?.(`Winner announced: ${result?.title || 'Movie selected'}!`)
      }
      await onRefresh()
    } catch (err) {
      setLocalError(err.message)
    } finally {
      setBusyPollId('')
    }
  }

  async function handleAnnounceWatching(pollId) {
    try {
      setBusyPollId(pollId)
      await announceWatchingMovie(pollId)
      onNotify?.("Announced: We're Watching This Movie!")
      await onRefresh()
    } catch (err) {
      setLocalError(err.message)
    } finally {
      setBusyPollId('')
    }
  }

  async function handleMarkWatched(poll, option) {
    try {
      setBusyPollId(poll.id)
      await markMovieWatched({
        userId: user.id,
        groupId: group.id,
        pollId: poll.id,
        option
      })
      onNotify?.(`Marked "${option.title}" as watched!`)
      await onRefresh()
    } catch (err) {
      setLocalError(err.message)
    } finally {
      setBusyPollId('')
    }
  }

  function startTieBreaker(poll) {
    const counts = {}
    poll.votes.forEach(v => {
      counts[v.option_id] = (counts[v.option_id] || 0) + 1
    })
    const maxVotes = Math.max(0, ...Object.values(counts))
    const tiedOptions = maxVotes > 0
      ? poll.options.filter(o => (counts[o.id] || 0) === maxVotes)
      : poll.options

    setPollTitle(`Tie-Breaker: ${poll.title}`.slice(0, 120))
    setSelectedMovies(
      tiedOptions.map(o => ({
        tmdbId: o.tmdb_id,
        title: o.title,
        image: o.poster_url,
        genre: o.genre,
        year: o.release_year,
        rating: o.rating,
        description: o.overview
      }))
    )
    setParentPollId(poll.id)
    setShowCreateForm(true)
  }

  async function handlePostDiscussion(e, pollId) {
    e.preventDefault()
    const comment = (discussionDrafts[pollId] || '').trim()
    if (!comment) return
    try {
      setBusyPollId(pollId)
      await addGroupDiscussion({
        groupId: group.id,
        pollId,
        userId: user.id,
        rating: discussionRatings[pollId] || null,
        comment
      })
      setDiscussionDrafts(prev => ({ ...prev, [pollId]: '' }))
      setDiscussionRatings(prev => ({ ...prev, [pollId]: '' }))
      onNotify?.('Review posted to group discussion!')
      await onRefresh()
    } catch (err) {
      setLocalError(err.message)
    } finally {
      setBusyPollId('')
    }
  }

  const quickPickMovies = popularMovies
    .filter(m => m && m.mediaType !== 'tv' && m.image)
    .slice(0, 6)

  return (
    <div className="poll-panel">
      <div className="poll-panel-header">
        <div>
          <h4>Group Movie Polls</h4>
          <p>Vote together to decide what to watch next.</p>
        </div>
        <button
          type="button"
          className="social-btn-primary small"
          onClick={() => {
            setShowCreateForm(prev => !prev)
            setLocalError('')
          }}
        >
          {showCreateForm ? 'Cancel' : '+ New Movie Poll'}
        </button>
      </div>

      {localError && <p className="social-error">{localError}</p>}

      {showCreateForm && (
        <form className="poll-create-form" onSubmit={handleCreatePoll}>
          <input
            type="text"
            className="social-input"
            placeholder="Poll title (e.g. Saturday Night Movie)"
            value={pollTitle}
            onChange={e => setPollTitle(e.target.value)}
            maxLength={120}
            required
          />

          <label className="poll-field-label">
            Voting deadline (optional)
            <input
              type="datetime-local"
              className="social-input"
              value={deadline}
              onChange={e => setDeadline(e.target.value)}
            />
          </label>

          <div className="poll-movie-search">
            <input
              type="text"
              className="social-input"
              placeholder="Search TMDB movies to add..."
              value={movieQuery}
              onChange={e => setMovieQuery(e.target.value)}
            />
            {searching && <small className="social-muted">Searching...</small>}
            {searchResults.length > 0 && (
              <div className="poll-search-results">
                {searchResults.map(m => (
                  <button
                    key={m.tmdbId}
                    type="button"
                    className="poll-search-item"
                    onClick={() => addOption(m)}
                  >
                    {m.image && <img src={m.image} alt={m.title} />}
                    <span>
                      <strong>{m.title}</strong>
                      <small>{m.year} · ★ {m.rating}</small>
                    </span>
                    <em className="poll-add-tag">+ Add</em>
                  </button>
                ))}
              </div>
            )}
          </div>

          {!movieQuery.trim() && quickPickMovies.length > 0 && (
            <div className="poll-quick-picks">
              <small className="social-muted">Quick add popular movies:</small>
              <div className="poll-quick-list">
                {quickPickMovies.map(m => (
                  <button
                    key={m.id}
                    type="button"
                    className="social-chip"
                    onClick={() => addOption(m)}
                  >
                    + {m.title}
                  </button>
                ))}
              </div>
            </div>
          )}

          {selectedMovies.length > 0 && (
            <div className="poll-selected-options">
              <small className="social-muted">
                Selected options ({selectedMovies.length}):
              </small>
              <div className="poll-selected-chips">
                {selectedMovies.map((m, idx) => (
                  <span key={`${m.tmdbId || m.title}-${idx}`} className="poll-selected-chip">
                    {m.title} ({m.year})
                    <button
                      type="button"
                      onClick={() => removeOption(idx)}
                      aria-label={`Remove ${m.title}`}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}

          <button
            type="submit"
            className="social-btn-primary"
            disabled={creating || selectedMovies.length < 2}
          >
            {creating ? 'Creating Poll...' : 'Launch Poll'}
          </button>
        </form>
      )}

      {polls.length === 0 && !showCreateForm && (
        <div className="social-empty-box">
          No movie polls in this group yet. Create one to let everyone vote!
        </div>
      )}

      <div className="poll-list">
        {polls.map(poll => {
          const totalVotes = poll.votes.length
          const counts = {}
          poll.votes.forEach(v => {
            counts[v.option_id] = (counts[v.option_id] || 0) + 1
          })

          const myVote = poll.votes.find(v => v.user_id === user.id)
          const voterIds = new Set(poll.votes.map(v => v.user_id))
          const votedMembers = group.members.filter(m => voterIds.has(m.user_id))
          const notVotedMembers = group.members.filter(m => !voterIds.has(m.user_id))

          const winner =
            poll.status === 'closed' && poll.winning_option_id
              ? poll.options.find(o => o.id === poll.winning_option_id)
              : null

          const isExpired =
            poll.deadline && new Date(poll.deadline).getTime() <= nowTick
          const timeLeft = formatTimeLeft(poll.deadline)
          const canClose =
            poll.status === 'open' &&
            (poll.created_by === user.id || group.myRole === 'admin' || isExpired)

          const winnerKey = winner
            ? String(winner.tmdb_id || winner.id || winner.title)
            : ''
          const alreadyWatched = winnerKey && watchedKeys.has(winnerKey)

          return (
            <div key={poll.id} className={`poll-card status-${poll.status}`}>
              <div className="poll-card-top">
                <div>
                  <span className={`poll-status-badge ${poll.status}`}>
                    {poll.status === 'open'
                      ? 'Open'
                      : poll.status === 'tie'
                        ? 'Tie!'
                        : 'Closed · Winner'}
                  </span>
                  <h5>{poll.title}</h5>
                  <small className="social-muted">
                    Created by {poll.creator?.display_name || poll.creator?.username || 'Member'}
                    {timeLeft ? ` · ${timeLeft}` : ''}
                    {` · ${totalVotes} vote${totalVotes === 1 ? '' : 's'}`}
                  </small>
                </div>

                {canClose && (
                  <button
                    type="button"
                    className="social-btn-secondary small"
                    disabled={busyPollId === poll.id}
                    onClick={() => handleClosePoll(poll.id)}
                  >
                    Close Poll
                  </button>
                )}
              </div>

              {/* Winner Highlight Card */}
              {winner && (
                <div className="poll-winner-banner">
                  {winner.poster_url && (
                    <img src={winner.poster_url} alt={winner.title} />
                  )}
                  <div className="poll-winner-info">
                    <span className="poll-winner-label">🏆 Winning Movie</span>
                    <h4>{winner.title}</h4>
                    <small>
                      {winner.genre || 'Movie'} · {winner.release_year} · ★ {winner.rating}
                    </small>
                    <div className="poll-winner-actions">
                      <button
                        type="button"
                        className="social-btn-primary small"
                        disabled={busyPollId === poll.id}
                        onClick={() => handleAnnounceWatching(poll.id)}
                      >
                        🍿 We&apos;re Watching This Movie!
                      </button>
                      <button
                        type="button"
                        className={`social-btn-secondary small ${alreadyWatched ? 'active' : ''}`}
                        disabled={busyPollId === poll.id || alreadyWatched}
                        onClick={() => handleMarkWatched(poll, winner)}
                      >
                        {alreadyWatched ? '✓ Watched' : 'Mark as Watched'}
                      </button>
                      <button
                        type="button"
                        className="social-btn-secondary small"
                        onClick={() =>
                          setOpenDiscussions(prev => ({
                            ...prev,
                            [poll.id]: !prev[poll.id]
                          }))
                        }
                      >
                        💬 Discussion ({poll.discussions?.length || 0})
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Tie Banner */}
              {poll.status === 'tie' && (
                <div className="poll-tie-banner">
                  <p>
                    <strong>It&apos;s a tie!</strong> No clear winner was decided.
                  </p>
                  <button
                    type="button"
                    className="social-btn-primary small"
                    onClick={() => startTieBreaker(poll)}
                  >
                    Start Tie-Breaker Vote
                  </button>
                </div>
              )}

              {/* Poll Options */}
              <div className="poll-options-list">
                {poll.options.map(option => {
                  const optVotes = counts[option.id] || 0
                  const pct = totalVotes > 0 ? Math.round((optVotes / totalVotes) * 100) : 0
                  const isMyChoice = myVote?.option_id === option.id
                  const isWinner = winner?.id === option.id

                  return (
                    <div
                      key={option.id}
                      className={`poll-option-row ${isMyChoice ? 'my-choice' : ''} ${isWinner ? 'is-winner' : ''}`}
                    >
                      {option.poster_url ? (
                        <img src={option.poster_url} alt={option.title} />
                      ) : (
                        <div className="poll-poster-placeholder">🎬</div>
                      )}

                      <div className="poll-option-body">
                        <div className="poll-option-title-row">
                          <strong>{option.title}</strong>
                          <span>{pct}% ({optVotes})</span>
                        </div>
                        <small className="social-muted">
                          {option.genre || 'Movie'} · {option.release_year} · ★ {option.rating}
                        </small>
                        <div className="poll-progress-track">
                          <div
                            className="poll-progress-fill"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>

                      {poll.status === 'open' && !isExpired && (
                        <button
                          type="button"
                          className={`social-btn-vote ${isMyChoice ? 'voted' : ''}`}
                          disabled={busyPollId === poll.id}
                          onClick={() => handleVote(poll.id, option.id)}
                        >
                          {isMyChoice ? '✓ Voted' : myVote ? 'Switch' : 'Vote'}
                        </button>
                      )}
                    </div>
                  )
                })}
              </div>

              {/* Voter Status Breakdown */}
              <div className="poll-voters-meta">
                <div>
                  <span className="poll-voters-label">Voted ({votedMembers.length}):</span>
                  <div className="poll-avatar-row">
                    {votedMembers.map(m => (
                      <span
                        key={m.user_id}
                        className="poll-member-pill voted"
                        title={m.profile?.username}
                      >
                        <AvatarCircle profile={m.profile} size={18} />
                        {m.profile?.display_name || m.profile?.username}
                      </span>
                    ))}
                    {votedMembers.length === 0 && (
                      <small className="social-muted">No votes yet</small>
                    )}
                  </div>
                </div>

                {notVotedMembers.length > 0 && (
                  <div>
                    <span className="poll-voters-label">Waiting ({notVotedMembers.length}):</span>
                    <div className="poll-avatar-row">
                      {notVotedMembers.map(m => (
                        <span
                          key={m.user_id}
                          className="poll-member-pill waiting"
                          title={m.profile?.username}
                        >
                          {m.profile?.display_name || m.profile?.username}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Optional Post-Watch Group Discussion */}
              {winner && openDiscussions[poll.id] && (
                <div className="poll-discussion-box">
                  <h6>Post-Watch Discussion &amp; Reviews</h6>
                  {(poll.discussions || []).length === 0 ? (
                    <p className="social-muted">Be the first to share your thoughts after watching!</p>
                  ) : (
                    <div className="poll-discussion-list">
                      {poll.discussions.map(d => (
                        <div key={d.id} className="poll-discussion-item">
                          <div className="poll-discussion-head">
                            <strong>{d.author?.display_name || d.author?.username || 'Member'}</strong>
                            {d.rating && <span className="poll-rating-tag">★ {d.rating}/10</span>}
                          </div>
                          <p>{d.comment}</p>
                        </div>
                      ))}
                    </div>
                  )}

                  <form
                    className="poll-discussion-form"
                    onSubmit={e => handlePostDiscussion(e, poll.id)}
                  >
                    <select
                      className="social-input rating-select"
                      value={discussionRatings[poll.id] || ''}
                      onChange={e =>
                        setDiscussionRatings(prev => ({
                          ...prev,
                          [poll.id]: e.target.value
                        }))
                      }
                    >
                      <option value="">Rating</option>
                      {[10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map(n => (
                        <option key={n} value={n}>★ {n}</option>
                      ))}
                    </select>
                    <input
                      type="text"
                      className="social-input"
                      placeholder="Write a quick review..."
                      value={discussionDrafts[poll.id] || ''}
                      onChange={e =>
                        setDiscussionDrafts(prev => ({
                          ...prev,
                          [poll.id]: e.target.value
                        }))
                      }
                    />
                    <button
                      type="submit"
                      className="social-btn-primary small"
                      disabled={busyPollId === poll.id}
                    >
                      Post
                    </button>
                  </form>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

export default GroupPollPanel
