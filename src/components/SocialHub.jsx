import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { supabase } from '../supabaseClient'
import {
  ensureMyProfile,
  updateMyProfile,
  searchUsersByUsername,
  getFriendships,
  sendFriendRequest,
  respondToFriendRequest,
  removeFriend,
  getDirectMessages,
  sendDirectMessage,
  markDirectMessagesRead,
  getUnreadDirectCounts,
  getMyGroups,
  createGroup,
  addFriendToGroup,
  removeGroupMember,
  getGroupMessages,
  sendGroupMessage,
  markGroupRead,
  getGroupPolls,
  getMyVotingHistory,
  getMyWatchedMovies
} from '../socialService'
import GroupPollPanel from './GroupPollPanel'
import './SocialHub.css'

function formatTime(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function Avatar({ profile, size = 38, showStatus = false }) {
  const letter = (profile?.display_name || profile?.username || '?').charAt(0).toUpperCase()
  return (
    <span className="social-avatar-wrap" style={{ width: size, height: size }}>
      {profile?.avatar_url ? (
        <img
          src={profile.avatar_url}
          alt={profile.username || 'User'}
          className="social-avatar-img"
          style={{ width: size, height: size }}
        />
      ) : (
        <span
          className="social-avatar-fallback"
          style={{ width: size, height: size, fontSize: Math.max(12, Math.round(size * 0.44)) }}
        >
          {letter}
        </span>
      )}
      {showStatus && (
        <span
          className={`social-status-dot ${profile?.is_online ? 'online' : 'offline'}`}
          title={profile?.is_online ? 'Online' : 'Offline'}
        />
      )}
    </span>
  )
}

function SocialHub({
  user,
  initialTab = 'friends',
  popularMovies = [],
  onOpenAuth,
  onBadgesChange
}) {
  const [activeTab, setActiveTab] = useState(initialTab)
  const [myProfile, setMyProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [toast, setToast] = useState('')

  // Friends state
  const [friendships, setFriendships] = useState([])
  const [userSearch, setUserSearch] = useState('')
  const [searchResults, setSearchResults] = useState([])
  const [searchingUsers, setSearchingUsers] = useState(false)

  // Direct Messages state
  const [selectedFriendId, setSelectedFriendId] = useState(null)
  const [dmMessages, setDmMessages] = useState([])
  const [dmDraft, setDmDraft] = useState('')
  const [unreadDmCounts, setUnreadDmCounts] = useState({ total: 0, bySender: {} })

  // Groups state
  const [groups, setGroups] = useState([])
  const [selectedGroupId, setSelectedGroupId] = useState(null)
  const [groupViewMode, setGroupViewMode] = useState('chat') // 'chat' | 'polls' | 'members'
  const [groupMessages, setGroupMessages] = useState([])
  const [groupPolls, setGroupPolls] = useState([])
  const [groupDraft, setGroupDraft] = useState('')
  const [showCreateGroupModal, setShowCreateGroupModal] = useState(false)
  const [newGroupName, setNewGroupName] = useState('')
  const [newGroupDesc, setNewGroupDesc] = useState('')
  const [newGroupAvatar, setNewGroupAvatar] = useState('')
  const [newGroupMemberIds, setNewGroupMemberIds] = useState([])
  const [creatingGroup, setCreatingGroup] = useState(false)

  // Profile tab state
  const [profileSection, setProfileSection] = useState('friends')
  const [votingHistory, setVotingHistory] = useState([])
  const [watchedMovies, setWatchedMovies] = useState([])
  const [editUsername, setEditUsername] = useState('')
  const [editDisplayName, setEditDisplayName] = useState('')
  const [editAvatarUrl, setEditAvatarUrl] = useState('')
  const [savingProfile, setSavingProfile] = useState(false)

  const chatEndRef = useRef(null)

  useEffect(() => {
    setActiveTab(initialTab)
  }, [initialTab])

  const notify = useCallback(msg => {
    setToast(msg)
    window.clearTimeout(window.__socialToastTimer)
    window.__socialToastTimer = window.setTimeout(() => setToast(''), 3000)
  }, [])

  const acceptedFriends = useMemo(
    () => friendships.filter(f => f.status === 'accepted'),
    [friendships]
  )

  const incomingRequests = useMemo(
    () => friendships.filter(f => f.status === 'pending' && f.direction === 'incoming'),
    [friendships]
  )

  const outgoingRequests = useMemo(
    () => friendships.filter(f => f.status === 'pending' && f.direction === 'outgoing'),
    [friendships]
  )

  const selectedFriend = useMemo(
    () => acceptedFriends.find(f => f.otherUser.id === selectedFriendId)?.otherUser || null,
    [acceptedFriends, selectedFriendId]
  )

  const selectedGroup = useMemo(
    () => groups.find(g => g.id === selectedGroupId) || null,
    [groups, selectedGroupId]
  )

  const totalGroupUnread = useMemo(
    () => groups.reduce((sum, g) => sum + (g.unreadCount || 0), 0),
    [groups]
  )

  const watchedKeys = useMemo(
    () => new Set(watchedMovies.map(m => String(m.media_key))),
    [watchedMovies]
  )

  // Inform navbar of live badge counts
  useEffect(() => {
    onBadgesChange?.({
      requests: incomingRequests.length,
      unreadDm: unreadDmCounts.total,
      unreadGroup: totalGroupUnread,
      total: incomingRequests.length + unreadDmCounts.total + totalGroupUnread
    })
  }, [incomingRequests.length, unreadDmCounts.total, totalGroupUnread, onBadgesChange])

  // Load core social data
  const refreshAll = useCallback(async () => {
    if (!user?.id) return
    try {
      setError('')
      const [profile, fs, unreads, grps, history, watched] = await Promise.all([
        ensureMyProfile(user),
        getFriendships(user.id),
        getUnreadDirectCounts(user.id),
        getMyGroups(user.id),
        getMyVotingHistory(user.id),
        getMyWatchedMovies(user.id)
      ])
      setMyProfile(profile)
      if (profile) {
        setEditUsername(profile.username || '')
        setEditDisplayName(profile.display_name || '')
        setEditAvatarUrl(profile.avatar_url || '')
      }
      setFriendships(fs)
      setUnreadDmCounts(unreads)
      setGroups(grps)
      setVotingHistory(history)
      setWatchedMovies(watched)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => {
    if (!user?.id) {
      setLoading(false)
      return
    }
    refreshAll()
  }, [user?.id, refreshAll])

  // Load DM history when selecting a friend
  const refreshDmThread = useCallback(async () => {
    if (!user?.id || !selectedFriendId) return
    try {
      const msgs = await getDirectMessages(user.id, selectedFriendId)
      setDmMessages(msgs)
      await markDirectMessagesRead(user.id, selectedFriendId)
      const unreads = await getUnreadDirectCounts(user.id)
      setUnreadDmCounts(unreads)
    } catch (err) {
      setError(err.message)
    }
  }, [user?.id, selectedFriendId])

  useEffect(() => {
    refreshDmThread()
  }, [refreshDmThread])

  // Load group chat & polls when selecting a group
  const refreshGroupData = useCallback(async () => {
    if (!user?.id || !selectedGroupId) return
    try {
      const [msgs, polls, watched, history] = await Promise.all([
        getGroupMessages(selectedGroupId),
        getGroupPolls(selectedGroupId),
        getMyWatchedMovies(user.id),
        getMyVotingHistory(user.id)
      ])
      setGroupMessages(msgs)
      setGroupPolls(polls)
      setWatchedMovies(watched)
      setVotingHistory(history)
      await markGroupRead(selectedGroupId, user.id)
      setGroups(prev =>
        prev.map(g => (g.id === selectedGroupId ? { ...g, unreadCount: 0 } : g))
      )
    } catch (err) {
      setError(err.message)
    }
  }, [user?.id, selectedGroupId])

  useEffect(() => {
    refreshGroupData()
  }, [refreshGroupData])

  // Scroll chat to bottom when new messages arrive
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [dmMessages.length, groupMessages.length, groupViewMode, activeTab])

  // Realtime subscriptions
  useEffect(() => {
    if (!user?.id) return

    const channel = supabase
      .channel(`social-hub-${user.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'friendships' },
        () => {
          getFriendships(user.id).then(setFriendships).catch(() => {})
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'direct_messages' },
        payload => {
          const msg = payload.new
          if (msg.sender_id === user.id || msg.recipient_id === user.id) {
            const partnerId = msg.sender_id === user.id ? msg.recipient_id : msg.sender_id
            if (partnerId === selectedFriendId && activeTab === 'messages') {
              refreshDmThread()
            } else {
              getUnreadDirectCounts(user.id).then(setUnreadDmCounts).catch(() => {})
            }
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'group_messages' },
        payload => {
          const gid = payload.new?.group_id
          if (gid && gid === selectedGroupId) {
            refreshGroupData()
          } else {
            getMyGroups(user.id).then(setGroups).catch(() => {})
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'group_members' },
        () => {
          getMyGroups(user.id).then(setGroups).catch(() => {})
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'group_polls' },
        () => {
          if (selectedGroupId) refreshGroupData()
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'group_poll_votes' },
        () => {
          if (selectedGroupId) refreshGroupData()
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'group_movie_discussions' },
        () => {
          if (selectedGroupId) refreshGroupData()
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [user?.id, selectedFriendId, selectedGroupId, activeTab, refreshDmThread, refreshGroupData])

  // Debounced username search
  useEffect(() => {
    const q = userSearch.trim()
    if (!q || !user?.id) {
      setSearchResults([])
      return
    }
    let active = true
    const timer = window.setTimeout(async () => {
      try {
        setSearchingUsers(true)
        const results = await searchUsersByUsername(q, user.id)
        if (active) setSearchResults(results)
      } catch (err) {
        if (active) setError(err.message)
      } finally {
        if (active) setSearchingUsers(false)
      }
    }, 300)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [userSearch, user?.id])

  // Actions
  async function handleAddFriend(targetId) {
    try {
      await sendFriendRequest(user.id, targetId)
      notify('Friend request sent!')
      setFriendships(await getFriendships(user.id))
    } catch (err) {
      setError(err.message)
    }
  }

  async function handleRespondRequest(friendshipId, status) {
    try {
      await respondToFriendRequest(friendshipId, status)
      notify(status === 'accepted' ? 'Friend request accepted!' : 'Request rejected.')
      setFriendships(await getFriendships(user.id))
    } catch (err) {
      setError(err.message)
    }
  }

  async function handleRemoveFriend(friendshipId) {
    try {
      await removeFriend(friendshipId)
      notify('Friend removed.')
      setFriendships(await getFriendships(user.id))
      if (selectedFriendId) setSelectedFriendId(null)
    } catch (err) {
      setError(err.message)
    }
  }

  async function handleSendDm(e) {
    e.preventDefault()
    if (!dmDraft.trim() || !selectedFriendId) return
    try {
      const sent = await sendDirectMessage(user.id, selectedFriendId, dmDraft)
      setDmMessages(prev => [...prev, sent])
      setDmDraft('')
    } catch (err) {
      setError(err.message)
    }
  }

  async function handleCreateGroup(e) {
    e.preventDefault()
    if (!newGroupName.trim()) return
    try {
      setCreatingGroup(true)
      const created = await createGroup({
        name: newGroupName,
        description: newGroupDesc,
        avatarUrl: newGroupAvatar,
        memberIds: newGroupMemberIds
      })
      setNewGroupName('')
      setNewGroupDesc('')
      setNewGroupAvatar('')
      setNewGroupMemberIds([])
      setShowCreateGroupModal(false)
      const updated = await getMyGroups(user.id)
      setGroups(updated)
      setSelectedGroupId(created.id)
      setActiveTab('groups')
      setGroupViewMode('chat')
      notify(`Created group "${created.name}"!`)
    } catch (err) {
      setError(err.message)
    } finally {
      setCreatingGroup(false)
    }
  }

  async function handleSendGroupMessage(e) {
    e.preventDefault()
    if (!groupDraft.trim() || !selectedGroupId) return
    try {
      await sendGroupMessage(selectedGroupId, user.id, groupDraft)
      setGroupDraft('')
      await refreshGroupData()
    } catch (err) {
      setError(err.message)
    }
  }

  async function handleAddMemberToGroup(friendId) {
    if (!selectedGroupId) return
    try {
      await addFriendToGroup(selectedGroupId, friendId)
      notify('Friend added to group!')
      setGroups(await getMyGroups(user.id))
    } catch (err) {
      setError(err.message)
    }
  }

  async function handleRemoveMemberFromGroup(memberUserId) {
    if (!selectedGroupId) return
    try {
      await removeGroupMember(selectedGroupId, memberUserId)
      notify('Member removed.')
      const updated = await getMyGroups(user.id)
      setGroups(updated)
      if (memberUserId === user.id) {
        setSelectedGroupId(null)
      }
    } catch (err) {
      setError(err.message)
    }
  }

  async function handleSaveProfile(e) {
    e.preventDefault()
    try {
      setSavingProfile(true)
      setError('')
      const updated = await updateMyProfile(user.id, {
        username: editUsername,
        displayName: editDisplayName,
        avatarUrl: editAvatarUrl
      })
      setMyProfile(updated)
      notify('Profile updated!')
    } catch (err) {
      setError(err.message)
    } finally {
      setSavingProfile(false)
    }
  }

  function getFriendshipStatusForUser(targetId) {
    return friendships.find(f => f.otherUser.id === targetId) || null
  }

  if (!user) {
    return (
      <div className="social-auth-prompt">
        <h2>Friends, Messaging &amp; Group Movie Voting</h2>
        <p>
          Sign in to connect with friends, chat privately, create movie-watching
          groups, and vote on what to watch together in real time.
        </p>
        <button type="button" className="social-btn-primary" onClick={onOpenAuth}>
          Sign In / Create Account
        </button>
      </div>
    )
  }

  if (loading) {
    return <div className="social-loading">Loading your social hub...</div>
  }

  return (
    <div className="social-hub">
      {/* Top Sub-Navigation */}
      <div className="social-tabs" role="tablist">
        <button
          type="button"
          className={activeTab === 'friends' ? 'active' : ''}
          onClick={() => setActiveTab('friends')}
        >
          👥 Friends
          {incomingRequests.length > 0 && (
            <span className="social-badge">{incomingRequests.length}</span>
          )}
        </button>
        <button
          type="button"
          className={activeTab === 'messages' ? 'active' : ''}
          onClick={() => setActiveTab('messages')}
        >
          💬 Messages
          {unreadDmCounts.total > 0 && (
            <span className="social-badge">{unreadDmCounts.total}</span>
          )}
        </button>
        <button
          type="button"
          className={activeTab === 'groups' ? 'active' : ''}
          onClick={() => setActiveTab('groups')}
        >
          🎬 Groups
          {totalGroupUnread > 0 && (
            <span className="social-badge">{totalGroupUnread}</span>
          )}
        </button>
        <button
          type="button"
          className={activeTab === 'profile' ? 'active' : ''}
          onClick={() => setActiveTab('profile')}
        >
          👤 My Profile
        </button>
      </div>

      {error && (
        <div className="social-error-banner" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')}>×</button>
        </div>
      )}

      {/* ======================== FRIENDS TAB ======================== */}
      {activeTab === 'friends' && (
        <div className="social-panel">
          <div className="social-section-box">
            <h3>Find Friends by Username</h3>
            <input
              type="text"
              className="social-input"
              placeholder="Search registered users by username or name..."
              value={userSearch}
              onChange={e => setUserSearch(e.target.value)}
            />
            {searchingUsers && <p className="social-muted">Searching users...</p>}
            {!searchingUsers && userSearch.trim() && searchResults.length === 0 && (
              <p className="social-muted">No users found matching &ldquo;{userSearch.trim()}&rdquo;.</p>
            )}
            {searchResults.length > 0 && (
              <div className="social-user-list">
                {searchResults.map(u => {
                  const rel = getFriendshipStatusForUser(u.id)
                  return (
                    <div key={u.id} className="social-user-card">
                      <div className="social-user-info">
                        <Avatar profile={u} showStatus />
                        <div>
                          <strong>{u.display_name || u.username}</strong>
                          <small>@{u.username}</small>
                        </div>
                      </div>
                      <div className="social-user-actions">
                        {rel?.status === 'accepted' ? (
                          <button
                            type="button"
                            className="social-btn-secondary small"
                            onClick={() => {
                              setSelectedFriendId(u.id)
                              setActiveTab('messages')
                            }}
                          >
                            Message
                          </button>
                        ) : rel?.status === 'pending' && rel.direction === 'outgoing' ? (
                          <span className="social-pill pending">Request Sent</span>
                        ) : rel?.status === 'pending' && rel.direction === 'incoming' ? (
                          <button
                            type="button"
                            className="social-btn-primary small"
                            onClick={() => handleRespondRequest(rel.id, 'accepted')}
                          >
                            Accept Request
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="social-btn-primary small"
                            onClick={() => handleAddFriend(u.id)}
                          >
                            + Add Friend
                          </button>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {incomingRequests.length > 0 && (
            <div className="social-section-box">
              <h3>Incoming Friend Requests ({incomingRequests.length})</h3>
              <div className="social-user-list">
                {incomingRequests.map(req => (
                  <div key={req.id} className="social-user-card">
                    <div className="social-user-info">
                      <Avatar profile={req.otherUser} showStatus />
                      <div>
                        <strong>{req.otherUser.display_name || req.otherUser.username}</strong>
                        <small>@{req.otherUser.username}</small>
                      </div>
                    </div>
                    <div className="social-user-actions">
                      <button
                        type="button"
                        className="social-btn-primary small"
                        onClick={() => handleRespondRequest(req.id, 'accepted')}
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        className="social-btn-secondary small"
                        onClick={() => handleRespondRequest(req.id, 'rejected')}
                      >
                        Reject
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="social-section-box">
            <h3>My Friends ({acceptedFriends.length})</h3>
            {acceptedFriends.length === 0 ? (
              <div className="social-empty-box">
                You haven&apos;t added any friends yet. Search by username above to connect!
              </div>
            ) : (
              <div className="social-user-list">
                {acceptedFriends.map(f => (
                  <div key={f.id} className="social-user-card">
                    <div className="social-user-info">
                      <Avatar profile={f.otherUser} showStatus />
                      <div>
                        <strong>{f.otherUser.display_name || f.otherUser.username}</strong>
                        <small>
                          @{f.otherUser.username} · {f.otherUser.is_online ? 'Online' : 'Offline'}
                        </small>
                      </div>
                    </div>
                    <div className="social-user-actions">
                      <button
                        type="button"
                        className="social-btn-primary small"
                        onClick={() => {
                          setSelectedFriendId(f.otherUser.id)
                          setActiveTab('messages')
                        }}
                      >
                        Message
                      </button>
                      <button
                        type="button"
                        className="social-btn-danger small"
                        onClick={() => handleRemoveFriend(f.id)}
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {outgoingRequests.length > 0 && (
            <div className="social-section-box">
              <h3>Sent Requests ({outgoingRequests.length})</h3>
              <div className="social-user-list">
                {outgoingRequests.map(req => (
                  <div key={req.id} className="social-user-card">
                    <div className="social-user-info">
                      <Avatar profile={req.otherUser} />
                      <div>
                        <strong>{req.otherUser.display_name || req.otherUser.username}</strong>
                        <small>@{req.otherUser.username} · Pending</small>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="social-btn-secondary small"
                      onClick={() => handleRemoveFriend(req.id)}
                    >
                      Cancel
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ======================== MESSAGES TAB ======================== */}
      {activeTab === 'messages' && (
        <div className={`social-chat-layout ${selectedFriend ? 'has-selection' : ''}`}>
          <aside className="social-sidebar">
            <div className="social-sidebar-header">
              <h3>Direct Messages</h3>
              <small className="social-muted">Accepted friends only</small>
            </div>
            {acceptedFriends.length === 0 ? (
              <div className="social-empty-box small">
                Add friends first to start private conversations.
              </div>
            ) : (
              <div className="social-conversation-list">
                {acceptedFriends.map(f => {
                  const unread = unreadDmCounts.bySender[f.otherUser.id] || 0
                  return (
                    <button
                      key={f.id}
                      type="button"
                      className={`social-conv-item ${selectedFriendId === f.otherUser.id ? 'active' : ''}`}
                      onClick={() => setSelectedFriendId(f.otherUser.id)}
                    >
                      <Avatar profile={f.otherUser} size={40} showStatus />
                      <div className="social-conv-meta">
                        <strong>{f.otherUser.display_name || f.otherUser.username}</strong>
                        <small>
                          {f.otherUser.is_online ? 'Online' : 'Offline'} · @{f.otherUser.username}
                        </small>
                      </div>
                      {unread > 0 && <span className="social-badge">{unread}</span>}
                    </button>
                  )
                })}
              </div>
            )}
          </aside>

          <section className="social-chat-main">
            {!selectedFriend ? (
              <div className="social-chat-placeholder">
                <p>Select a friend from the sidebar to view your conversation and chat privately.</p>
              </div>
            ) : (
              <>
                <header className="social-chat-header">
                  <button
                    type="button"
                    className="social-mobile-back"
                    onClick={() => setSelectedFriendId(null)}
                  >
                    ←
                  </button>
                  <Avatar profile={selectedFriend} size={38} showStatus />
                  <div>
                    <strong>{selectedFriend.display_name || selectedFriend.username}</strong>
                    <small>
                      @{selectedFriend.username} · {selectedFriend.is_online ? 'Online' : 'Offline'}
                    </small>
                  </div>
                </header>

                <div className="social-messages-scroll">
                  {dmMessages.length === 0 && (
                    <p className="social-chat-empty">
                      Say hi to {selectedFriend.display_name || selectedFriend.username}!
                    </p>
                  )}
                  {dmMessages.map(msg => {
                    const isMine = msg.sender_id === user.id
                    const senderProfile = isMine ? myProfile : selectedFriend
                    return (
                      <div
                        key={msg.id}
                        className={`social-msg-row ${isMine ? 'mine' : 'theirs'}`}
                      >
                        {!isMine && <Avatar profile={senderProfile} size={28} />}
                        <div className="social-msg-bubble">
                          <div className="social-msg-meta">
                            <span>@{senderProfile?.username || 'user'}</span>
                            <time>{formatTime(msg.created_at)}</time>
                          </div>
                          <p>{msg.content}</p>
                        </div>
                      </div>
                    )
                  })}
                  <div ref={chatEndRef} />
                </div>

                <form className="social-chat-composer" onSubmit={handleSendDm}>
                  <input
                    type="text"
                    className="social-input"
                    placeholder={`Message @${selectedFriend.username}...`}
                    value={dmDraft}
                    onChange={e => setDmDraft(e.target.value)}
                    maxLength={2000}
                  />
                  <button type="submit" className="social-btn-primary">
                    Send
                  </button>
                </form>
              </>
            )}
          </section>
        </div>
      )}

      {/* ======================== GROUPS TAB ======================== */}
      {activeTab === 'groups' && (
        <div className={`social-chat-layout ${selectedGroup ? 'has-selection' : ''}`}>
          <aside className="social-sidebar">
            <div className="social-sidebar-header row">
              <div>
                <h3>Movie Groups</h3>
                <small className="social-muted">{groups.length} group(s)</small>
              </div>
              <button
                type="button"
                className="social-btn-primary small"
                onClick={() => setShowCreateGroupModal(true)}
              >
                + New
              </button>
            </div>

            {groups.length === 0 ? (
              <div className="social-empty-box small">
                Create a movie-watching group and invite your friends!
              </div>
            ) : (
              <div className="social-conversation-list">
                {groups.map(g => (
                  <button
                    key={g.id}
                    type="button"
                    className={`social-conv-item ${selectedGroupId === g.id ? 'active' : ''}`}
                    onClick={() => {
                      setSelectedGroupId(g.id)
                      setGroupViewMode('chat')
                    }}
                  >
                    <Avatar
                      profile={{
                        display_name: g.name,
                        avatar_url: g.avatar_url
                      }}
                      size={40}
                    />
                    <div className="social-conv-meta">
                      <strong>{g.name}</strong>
                      <small>{g.members.length} member(s)</small>
                    </div>
                    {g.unreadCount > 0 && (
                      <span className="social-badge">{g.unreadCount}</span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </aside>

          <section className="social-chat-main">
            {!selectedGroup ? (
              <div className="social-chat-placeholder">
                <p>Select a group or create a new one to chat and run movie polls.</p>
                <button
                  type="button"
                  className="social-btn-primary"
                  onClick={() => setShowCreateGroupModal(true)}
                >
                  + Create Movie Group
                </button>
              </div>
            ) : (
              <>
                <header className="social-chat-header group-head">
                  <div className="social-group-title-wrap">
                    <button
                      type="button"
                      className="social-mobile-back"
                      onClick={() => setSelectedGroupId(null)}
                    >
                      ←
                    </button>
                    <Avatar
                      profile={{
                        display_name: selectedGroup.name,
                        avatar_url: selectedGroup.avatar_url
                      }}
                      size={38}
                    />
                    <div>
                      <strong>{selectedGroup.name}</strong>
                      <small>{selectedGroup.members.length} members</small>
                    </div>
                  </div>

                  <div className="social-group-subtabs">
                    <button
                      type="button"
                      className={groupViewMode === 'chat' ? 'active' : ''}
                      onClick={() => setGroupViewMode('chat')}
                    >
                      Chat
                    </button>
                    <button
                      type="button"
                      className={groupViewMode === 'polls' ? 'active' : ''}
                      onClick={() => setGroupViewMode('polls')}
                    >
                      Polls ({groupPolls.length})
                    </button>
                    <button
                      type="button"
                      className={groupViewMode === 'members' ? 'active' : ''}
                      onClick={() => setGroupViewMode('members')}
                    >
                      Members
                    </button>
                  </div>
                </header>

                {groupViewMode === 'chat' && (
                  <>
                    <div className="social-messages-scroll">
                      {groupMessages.map(msg => {
                        const isMine = msg.sender_id === user.id
                        if (msg.message_type !== 'text') {
                          return (
                            <div
                              key={msg.id}
                              className={`social-system-msg type-${msg.message_type}`}
                            >
                              <span>{msg.content}</span>
                              <time>{formatTime(msg.created_at)}</time>
                            </div>
                          )
                        }
                        return (
                          <div
                            key={msg.id}
                            className={`social-msg-row ${isMine ? 'mine' : 'theirs'}`}
                          >
                            {!isMine && <Avatar profile={msg.sender} size={28} />}
                            <div className="social-msg-bubble">
                              <div className="social-msg-meta">
                                <span>{msg.sender?.display_name || msg.sender?.username}</span>
                                <time>{formatTime(msg.created_at)}</time>
                              </div>
                              <p>{msg.content}</p>
                            </div>
                          </div>
                        )
                      })}
                      <div ref={chatEndRef} />
                    </div>

                    <form className="social-chat-composer" onSubmit={handleSendGroupMessage}>
                      <input
                        type="text"
                        className="social-input"
                        placeholder={`Message ${selectedGroup.name}...`}
                        value={groupDraft}
                        onChange={e => setGroupDraft(e.target.value)}
                        maxLength={2000}
                      />
                      <button type="submit" className="social-btn-primary">
                        Send
                      </button>
                    </form>
                  </>
                )}

                {groupViewMode === 'polls' && (
                  <div className="social-messages-scroll polls-scroll">
                    <GroupPollPanel
                      group={selectedGroup}
                      polls={groupPolls}
                      user={user}
                      popularMovies={popularMovies}
                      watchedKeys={watchedKeys}
                      onRefresh={refreshGroupData}
                      onNotify={notify}
                    />
                  </div>
                )}

                {groupViewMode === 'members' && (
                  <div className="social-messages-scroll">
                    <h4>Group Members ({selectedGroup.members.length})</h4>
                    <div className="social-user-list">
                      {selectedGroup.members.map(m => (
                        <div key={m.user_id} className="social-user-card">
                          <div className="social-user-info">
                            <Avatar profile={m.profile} showStatus />
                            <div>
                              <strong>
                                {m.profile?.display_name || m.profile?.username}
                                {m.role === 'admin' && (
                                  <span className="social-pill admin">Admin</span>
                                )}
                              </strong>
                              <small>@{m.profile?.username}</small>
                            </div>
                          </div>
                          {(selectedGroup.myRole === 'admin' && m.user_id !== user.id) ||
                          (m.user_id === user.id && m.role !== 'admin') ? (
                            <button
                              type="button"
                              className="social-btn-danger small"
                              onClick={() => handleRemoveMemberFromGroup(m.user_id)}
                            >
                              {m.user_id === user.id ? 'Leave' : 'Remove'}
                            </button>
                          ) : null}
                        </div>
                      ))}
                    </div>

                    {selectedGroup.myRole === 'admin' && (
                      <div className="social-invite-box">
                        <h4>Add Friends to Group</h4>
                        {acceptedFriends.filter(
                          f => !selectedGroup.members.some(m => m.user_id === f.otherUser.id)
                        ).length === 0 ? (
                          <p className="social-muted">All of your accepted friends are already in this group.</p>
                        ) : (
                          <div className="social-user-list">
                            {acceptedFriends
                              .filter(
                                f => !selectedGroup.members.some(m => m.user_id === f.otherUser.id)
                              )
                              .map(f => (
                                <div key={f.otherUser.id} className="social-user-card">
                                  <div className="social-user-info">
                                    <Avatar profile={f.otherUser} />
                                    <div>
                                      <strong>{f.otherUser.display_name || f.otherUser.username}</strong>
                                      <small>@{f.otherUser.username}</small>
                                    </div>
                                  </div>
                                  <button
                                    type="button"
                                    className="social-btn-primary small"
                                    onClick={() => handleAddMemberToGroup(f.otherUser.id)}
                                  >
                                    + Add
                                  </button>
                                </div>
                              ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      )}

      {/* ======================== PROFILE TAB ======================== */}
      {activeTab === 'profile' && (
        <div className="social-panel">
          <form className="social-section-box social-profile-card" onSubmit={handleSaveProfile}>
            <div className="social-profile-top">
              <Avatar profile={myProfile} size={64} showStatus />
              <div>
                <h3>{myProfile?.display_name || myProfile?.username || 'Your Profile'}</h3>
                <p className="social-muted">@{myProfile?.username} · {user.email}</p>
              </div>
            </div>
            <div className="social-profile-fields">
              <label>
                Username
                <input
                  type="text"
                  className="social-input"
                  value={editUsername}
                  onChange={e => setEditUsername(e.target.value)}
                  minLength={3}
                  maxLength={32}
                />
              </label>
              <label>
                Display Name
                <input
                  type="text"
                  className="social-input"
                  value={editDisplayName}
                  onChange={e => setEditDisplayName(e.target.value)}
                  maxLength={60}
                />
              </label>
              <label>
                Profile Picture URL (optional)
                <input
                  type="url"
                  className="social-input"
                  placeholder="https://..."
                  value={editAvatarUrl}
                  onChange={e => setEditAvatarUrl(e.target.value)}
                />
              </label>
            </div>
            <button type="submit" className="social-btn-primary small" disabled={savingProfile}>
              {savingProfile ? 'Saving...' : 'Save Profile'}
            </button>
          </form>

          <div className="social-profile-nav">
            {[
              { id: 'friends', label: `My Friends (${acceptedFriends.length})` },
              { id: 'requests', label: `Friend Requests (${incomingRequests.length})` },
              { id: 'messages', label: `My Messages (${unreadDmCounts.total})` },
              { id: 'groups', label: `My Groups (${groups.length})` },
              { id: 'voting', label: `My Voting History (${votingHistory.length})` },
              { id: 'watched', label: `My Watched Movies (${watchedMovies.length})` }
            ].map(sec => (
              <button
                key={sec.id}
                type="button"
                className={`social-chip ${profileSection === sec.id ? 'selected' : ''}`}
                onClick={() => setProfileSection(sec.id)}
              >
                {sec.label}
              </button>
            ))}
          </div>

          <div className="social-section-box">
            {profileSection === 'friends' && (
              acceptedFriends.length === 0 ? (
                <p className="social-muted">No accepted friends yet.</p>
              ) : (
                <div className="social-user-list">
                  {acceptedFriends.map(f => (
                    <div key={f.id} className="social-user-card">
                      <div className="social-user-info">
                        <Avatar profile={f.otherUser} showStatus />
                        <div>
                          <strong>{f.otherUser.display_name || f.otherUser.username}</strong>
                          <small>@{f.otherUser.username}</small>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="social-btn-secondary small"
                        onClick={() => {
                          setSelectedFriendId(f.otherUser.id)
                          setActiveTab('messages')
                        }}
                      >
                        Chat
                      </button>
                    </div>
                  ))}
                </div>
              )
            )}

            {profileSection === 'requests' && (
              incomingRequests.length === 0 ? (
                <p className="social-muted">No pending friend requests.</p>
              ) : (
                <div className="social-user-list">
                  {incomingRequests.map(req => (
                    <div key={req.id} className="social-user-card">
                      <div className="social-user-info">
                        <Avatar profile={req.otherUser} />
                        <strong>@{req.otherUser.username}</strong>
                      </div>
                      <div className="social-user-actions">
                        <button
                          type="button"
                          className="social-btn-primary small"
                          onClick={() => handleRespondRequest(req.id, 'accepted')}
                        >
                          Accept
                        </button>
                        <button
                          type="button"
                          className="social-btn-secondary small"
                          onClick={() => handleRespondRequest(req.id, 'rejected')}
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )
            )}

            {profileSection === 'messages' && (
              <div className="social-empty-box">
                <p>{unreadDmCounts.total} unread direct message(s).</p>
                <button
                  type="button"
                  className="social-btn-primary small"
                  onClick={() => setActiveTab('messages')}
                >
                  Open Messages
                </button>
              </div>
            )}

            {profileSection === 'groups' && (
              groups.length === 0 ? (
                <p className="social-muted">You are not in any groups yet.</p>
              ) : (
                <div className="social-user-list">
                  {groups.map(g => (
                    <div key={g.id} className="social-user-card">
                      <div className="social-user-info">
                        <Avatar profile={{ display_name: g.name, avatar_url: g.avatar_url }} />
                        <div>
                          <strong>{g.name}</strong>
                          <small>{g.members.length} members</small>
                        </div>
                      </div>
                      <button
                        type="button"
                        className="social-btn-secondary small"
                        onClick={() => {
                          setSelectedGroupId(g.id)
                          setActiveTab('groups')
                        }}
                      >
                        Open Group
                      </button>
                    </div>
                  ))}
                </div>
              )
            )}

            {profileSection === 'voting' && (
              votingHistory.length === 0 ? (
                <p className="social-muted">You haven&apos;t voted in any group polls yet.</p>
              ) : (
                <div className="social-history-list">
                  {votingHistory.map(v => (
                    <div key={v.id} className="social-history-card">
                      {v.option?.poster_url && (
                        <img src={v.option.poster_url} alt={v.option.title} />
                      )}
                      <div>
                        <strong>{v.option?.title || 'Movie'}</strong>
                        <small>Poll: {v.poll?.title || 'Group Poll'} · Status: {v.poll?.status || 'open'}</small>
                      </div>
                    </div>
                  ))}
                </div>
              )
            )}

            {profileSection === 'watched' && (
              watchedMovies.length === 0 ? (
                <p className="social-muted">No watched group movies marked yet.</p>
              ) : (
                <div className="social-watched-grid">
                  {watchedMovies.map(m => (
                    <div key={m.id} className="social-watched-card">
                      {m.poster_url && <img src={m.poster_url} alt={m.title} />}
                      <strong>{m.title}</strong>
                      <small>{m.release_year} · ★ {m.rating}</small>
                    </div>
                  ))}
                </div>
              )
            )}
          </div>
        </div>
      )}

      {/* Create Group Modal */}
      {showCreateGroupModal && (
        <div
          className="modal-overlay"
          onClick={() => !creatingGroup && setShowCreateGroupModal(false)}
        >
          <div className="collection-modal" onClick={e => e.stopPropagation()}>
            <button
              type="button"
              className="close-btn"
              onClick={() => setShowCreateGroupModal(false)}
            >
              ×
            </button>
            <h2>Create Movie Group</h2>
            <p className="collection-modal-subtitle">
              Invite accepted friends to chat and vote on what to watch together.
            </p>
            <form className="social-modal-form" onSubmit={handleCreateGroup}>
              <input
                type="text"
                className="social-input"
                placeholder="Group name (e.g. Friday Night Crew)"
                value={newGroupName}
                onChange={e => setNewGroupName(e.target.value)}
                maxLength={80}
                required
              />
              <input
                type="text"
                className="social-input"
                placeholder="Description (optional)"
                value={newGroupDesc}
                onChange={e => setNewGroupDesc(e.target.value)}
                maxLength={300}
              />
              <input
                type="url"
                className="social-input"
                placeholder="Group picture URL (optional)"
                value={newGroupAvatar}
                onChange={e => setNewGroupAvatar(e.target.value)}
              />

              <div className="social-invite-picker">
                <small className="social-muted">Invite accepted friends:</small>
                {acceptedFriends.length === 0 ? (
                  <p className="social-muted">No accepted friends yet. You can add them later.</p>
                ) : (
                  <div className="social-invite-chips">
                    {acceptedFriends.map(f => {
                      const fid = f.otherUser.id
                      const selected = newGroupMemberIds.includes(fid)
                      return (
                        <button
                          key={fid}
                          type="button"
                          className={`social-chip ${selected ? 'selected' : ''}`}
                          onClick={() =>
                            setNewGroupMemberIds(prev =>
                              prev.includes(fid)
                                ? prev.filter(id => id !== fid)
                                : [...prev, fid]
                            )
                          }
                        >
                          {selected ? '✓ ' : '+ '}@{f.otherUser.username}
                        </button>
                      )
                    })}
                  </div>
                )}
              </div>

              <button
                type="submit"
                className="social-btn-primary"
                disabled={creatingGroup}
              >
                {creatingGroup ? 'Creating...' : 'Create Group'}
              </button>
            </form>
          </div>
        </div>
      )}

      {toast && (
        <div className="collection-toast" role="status">
          {toast}
        </div>
      )}
    </div>
  )
}

export default SocialHub
