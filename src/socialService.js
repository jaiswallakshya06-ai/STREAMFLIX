import { supabase } from './supabaseClient'

function formatSocialError(error, fallback) {
  if (!error) return fallback
  if (error.code === '42P01' || error.code === 'PGRST205') {
    return 'Social database tables are not set up yet. Run supabase/migrations/20270102_social_system.sql in your Supabase SQL Editor.'
  }
  if (error.code === '23505') {
    return 'This record already exists.'
  }
  if (error.code === '42501') {
    return 'Permission denied. Make sure you are signed in and authorized for this action.'
  }
  return error.message || fallback
}

// =====================================================================
// PROFILES & PRESENCE
// =====================================================================

function deriveUsername(user) {
  const metaName = user?.user_metadata?.username
  if (metaName && metaName.trim().length >= 3) {
    return metaName.trim().toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 24)
  }
  const emailPrefix = (user?.email || 'user').split('@')[0]
  const clean = emailPrefix.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 18)
  const suffix = String(user?.id || '').slice(0, 4)
  return clean.length >= 3 ? `${clean}_${suffix}` : `user_${suffix || '0001'}`
}

export async function ensureMyProfile(user) {
  if (!user?.id) return null

  const { data: existing, error: fetchError } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', user.id)
    .maybeSingle()

  if (fetchError) {
    throw new Error(formatSocialError(fetchError, 'Could not load profile.'))
  }

  if (existing) {
    return existing
  }

  const { data: created, error: insertError } = await supabase
    .from('profiles')
    .insert({
      id: user.id,
      username: deriveUsername(user),
      display_name: user.user_metadata?.full_name || user.email?.split('@')[0] || 'Member',
      avatar_url: user.user_metadata?.avatar_url || '',
      is_online: true,
      last_seen_at: new Date().toISOString()
    })
    .select('*')
    .single()

  if (insertError) {
    throw new Error(formatSocialError(insertError, 'Could not initialize profile.'))
  }

  return created
}

export async function updateMyProfile(userId, { username, displayName, avatarUrl }) {
  const payload = {}
  if (username !== undefined) {
    const clean = username.trim().toLowerCase().replace(/[^a-z0-9_]/g, '')
    if (clean.length < 3 || clean.length > 32) {
      throw new Error('Username must be 3–32 characters (letters, numbers, underscores).')
    }
    payload.username = clean
  }
  if (displayName !== undefined) payload.display_name = displayName.trim().slice(0, 60)
  if (avatarUrl !== undefined) payload.avatar_url = avatarUrl.trim()

  const { data, error } = await supabase
    .from('profiles')
    .update(payload)
    .eq('id', userId)
    .select('*')
    .single()

  if (error) {
    if (error.code === '23505') {
      throw new Error('That username is already taken. Try another one.')
    }
    throw new Error(formatSocialError(error, 'Could not update profile.'))
  }

  return data
}

export async function updatePresence(userId, isOnline) {
  if (!userId) return
  try {
    await supabase
      .from('profiles')
      .update({
        is_online: Boolean(isOnline),
        last_seen_at: new Date().toISOString()
      })
      .eq('id', userId)
  } catch {
    // Presence updates are best-effort
  }
}

export async function searchUsersByUsername(query, excludeUserId) {
  const term = query.trim()
  if (!term) return []

  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .or(`username.ilike.%${term}%,display_name.ilike.%${term}%`)
    .neq('id', excludeUserId)
    .order('username', { ascending: true })
    .limit(20)

  if (error) {
    throw new Error(formatSocialError(error, 'Could not search users.'))
  }

  return data || []
}

export async function getProfilesByIds(ids = []) {
  const uniqueIds = [...new Set(ids.filter(Boolean))]
  if (uniqueIds.length === 0) return {}

  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .in('id', uniqueIds)

  if (error) {
    throw new Error(formatSocialError(error, 'Could not load user profiles.'))
  }

  const map = {}
  ;(data || []).forEach(p => {
    map[p.id] = p
  })
  return map
}

// =====================================================================
// FRIENDSHIPS
// =====================================================================

export async function getFriendships(userId) {
  const { data, error } = await supabase
    .from('friendships')
    .select('*')
    .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`)
    .order('updated_at', { ascending: false })

  if (error) {
    throw new Error(formatSocialError(error, 'Could not load friendships.'))
  }

  const rows = data || []
  const otherIds = rows.map(r => (r.requester_id === userId ? r.addressee_id : r.requester_id))
  const profilesMap = await getProfilesByIds(otherIds)

  return rows.map(row => {
    const otherId = row.requester_id === userId ? row.addressee_id : row.requester_id
    return {
      ...row,
      otherUser: profilesMap[otherId] || {
        id: otherId,
        username: 'unknown',
        display_name: 'Unknown User',
        avatar_url: '',
        is_online: false
      },
      direction: row.requester_id === userId ? 'outgoing' : 'incoming'
    }
  })
}

export async function sendFriendRequest(requesterId, addresseeId) {
  const { data, error } = await supabase
    .from('friendships')
    .insert({
      requester_id: requesterId,
      addressee_id: addresseeId,
      status: 'pending'
    })
    .select('*')
    .single()

  if (error) {
    if (error.code === '23505') {
      throw new Error('A friend request or friendship already exists with this user.')
    }
    throw new Error(formatSocialError(error, 'Could not send friend request.'))
  }

  return data
}

export async function respondToFriendRequest(friendshipId, status) {
  if (!['accepted', 'rejected'].includes(status)) {
    throw new Error('Invalid status')
  }

  const { data, error } = await supabase
    .from('friendships')
    .update({ status })
    .eq('id', friendshipId)
    .select('*')
    .single()

  if (error) {
    throw new Error(formatSocialError(error, 'Could not respond to friend request.'))
  }

  return data
}

export async function removeFriend(friendshipId) {
  const { error } = await supabase
    .from('friendships')
    .delete()
    .eq('id', friendshipId)

  if (error) {
    throw new Error(formatSocialError(error, 'Could not remove friend.'))
  }
}

// =====================================================================
// PRIVATE DIRECT MESSAGES
// =====================================================================

export async function getDirectMessages(userId, friendId) {
  const { data, error } = await supabase
    .from('direct_messages')
    .select('*')
    .or(
      `and(sender_id.eq.${userId},recipient_id.eq.${friendId}),and(sender_id.eq.${friendId},recipient_id.eq.${userId})`
    )
    .order('created_at', { ascending: true })
    .limit(200)

  if (error) {
    throw new Error(formatSocialError(error, 'Could not load messages.'))
  }

  return data || []
}

export async function sendDirectMessage(senderId, recipientId, content) {
  const trimmed = content.trim()
  if (!trimmed) throw new Error('Message cannot be empty.')

  const { data, error } = await supabase
    .from('direct_messages')
    .insert({
      sender_id: senderId,
      recipient_id: recipientId,
      content: trimmed
    })
    .select('*')
    .single()

  if (error) {
    if (error.code === '42501') {
      throw new Error('You can only send private messages to accepted friends.')
    }
    throw new Error(formatSocialError(error, 'Could not send message.'))
  }

  return data
}

export async function markDirectMessagesRead(userId, friendId) {
  const { error } = await supabase
    .from('direct_messages')
    .update({ read_at: new Date().toISOString() })
    .eq('recipient_id', userId)
    .eq('sender_id', friendId)
    .is('read_at', null)

  if (error) {
    console.error('Mark read error:', error.message)
  }
}

export async function getUnreadDirectCounts(userId) {
  const { data, error } = await supabase
    .from('direct_messages')
    .select('sender_id')
    .eq('recipient_id', userId)
    .is('read_at', null)

  if (error) {
    return { total: 0, bySender: {} }
  }

  const bySender = {}
  ;(data || []).forEach(row => {
    bySender[row.sender_id] = (bySender[row.sender_id] || 0) + 1
  })
  return { total: (data || []).length, bySender }
}

// =====================================================================
// MOVIE GROUPS & GROUP MESSAGES
// =====================================================================

export async function getMyGroups(userId) {
  const { data: memberships, error: memError } = await supabase
    .from('group_members')
    .select('group_id, role, last_read_at, joined_at')
    .eq('user_id', userId)

  if (memError) {
    throw new Error(formatSocialError(memError, 'Could not load groups.'))
  }

  const groupIds = (memberships || []).map(m => m.group_id)
  if (groupIds.length === 0) return []

  const [groupsRes, allMembersRes, recentMsgsRes] = await Promise.all([
    supabase
      .from('movie_groups')
      .select('*')
      .in('id', groupIds)
      .order('updated_at', { ascending: false }),
    supabase
      .from('group_members')
      .select('*')
      .in('group_id', groupIds),
    supabase
      .from('group_messages')
      .select('group_id, sender_id, created_at, content')
      .in('group_id', groupIds)
      .order('created_at', { ascending: false })
      .limit(300)
  ])

  if (groupsRes.error) {
    throw new Error(formatSocialError(groupsRes.error, 'Could not load groups.'))
  }

  const allMemberRows = allMembersRes.data || []
  const profilesMap = await getProfilesByIds(allMemberRows.map(m => m.user_id))

  const membersByGroup = {}
  allMemberRows.forEach(m => {
    if (!membersByGroup[m.group_id]) membersByGroup[m.group_id] = []
    membersByGroup[m.group_id].push({
      ...m,
      profile: profilesMap[m.user_id] || {
        id: m.user_id,
        username: 'member',
        display_name: 'Group Member',
        avatar_url: '',
        is_online: false
      }
    })
  })

  const myMemMap = {}
  ;(memberships || []).forEach(m => {
    myMemMap[m.group_id] = m
  })

  const unreadByGroup = {}
  const lastMsgByGroup = {}
  ;(recentMsgsRes.data || []).forEach(msg => {
    if (!lastMsgByGroup[msg.group_id]) {
      lastMsgByGroup[msg.group_id] = msg
    }
    const myMem = myMemMap[msg.group_id]
    if (
      msg.sender_id !== userId &&
      myMem &&
      new Date(msg.created_at) > new Date(myMem.last_read_at)
    ) {
      unreadByGroup[msg.group_id] = (unreadByGroup[msg.group_id] || 0) + 1
    }
  })

  return (groupsRes.data || []).map(group => ({
    ...group,
    myRole: myMemMap[group.id]?.role || 'member',
    members: membersByGroup[group.id] || [],
    unreadCount: unreadByGroup[group.id] || 0,
    lastMessage: lastMsgByGroup[group.id] || null
  }))
}

export async function createGroup({ name, description, avatarUrl, memberIds }) {
  const { data, error } = await supabase.rpc('create_group_with_members', {
    p_name: name.trim(),
    p_description: (description || '').trim(),
    p_avatar_url: (avatarUrl || '').trim(),
    p_member_ids: memberIds || []
  })

  if (error) {
    throw new Error(formatSocialError(error, 'Could not create group.'))
  }

  return data
}

export async function addFriendToGroup(groupId, friendId) {
  const { data, error } = await supabase
    .from('group_members')
    .insert({
      group_id: groupId,
      user_id: friendId,
      role: 'member'
    })
    .select('*')
    .single()

  if (error) {
    if (error.code === '23505') {
      throw new Error('This friend is already a member of the group.')
    }
    if (error.code === '42501') {
      throw new Error('Only group admins can add accepted friends to the group.')
    }
    throw new Error(formatSocialError(error, 'Could not add member to group.'))
  }

  return data
}

export async function removeGroupMember(groupId, memberUserId) {
  const { error } = await supabase
    .from('group_members')
    .delete()
    .eq('group_id', groupId)
    .eq('user_id', memberUserId)

  if (error) {
    throw new Error(formatSocialError(error, 'Could not remove group member.'))
  }
}

export async function getGroupMessages(groupId) {
  const { data, error } = await supabase
    .from('group_messages')
    .select('*')
    .eq('group_id', groupId)
    .order('created_at', { ascending: true })
    .limit(250)

  if (error) {
    throw new Error(formatSocialError(error, 'Could not load group messages.'))
  }

  const rows = data || []
  const profilesMap = await getProfilesByIds(rows.map(r => r.sender_id))
  return rows.map(row => ({
    ...row,
    sender: profilesMap[row.sender_id] || {
      id: row.sender_id,
      username: 'member',
      display_name: 'Member',
      avatar_url: ''
    }
  }))
}

export async function sendGroupMessage(groupId, senderId, content, messageType = 'text', metadata = {}) {
  const trimmed = content.trim()
  if (!trimmed) throw new Error('Message cannot be empty.')

  const { data, error } = await supabase
    .from('group_messages')
    .insert({
      group_id: groupId,
      sender_id: senderId,
      content: trimmed,
      message_type: messageType,
      metadata
    })
    .select('*')
    .single()

  if (error) {
    throw new Error(formatSocialError(error, 'Could not send group message.'))
  }

  return data
}

export async function markGroupRead(groupId, userId) {
  const { error } = await supabase
    .from('group_members')
    .update({ last_read_at: new Date().toISOString() })
    .eq('group_id', groupId)
    .eq('user_id', userId)

  if (error) {
    console.error('Mark group read error:', error.message)
  }
}

// =====================================================================
// GROUP MOVIE POLLS, VOTING & WINNING MOVIE
// =====================================================================

export async function getGroupPolls(groupId) {
  const { data: polls, error } = await supabase
    .from('group_polls')
    .select('*')
    .eq('group_id', groupId)
    .order('created_at', { ascending: false })

  if (error) {
    throw new Error(formatSocialError(error, 'Could not load polls.'))
  }

  if (!polls || polls.length === 0) return []

  const pollIds = polls.map(p => p.id)

  const [optionsRes, votesRes, discussionsRes] = await Promise.all([
    supabase
      .from('group_poll_options')
      .select('*')
      .in('poll_id', pollIds)
      .order('added_at', { ascending: true }),
    supabase
      .from('group_poll_votes')
      .select('*')
      .in('poll_id', pollIds),
    supabase
      .from('group_movie_discussions')
      .select('*')
      .in('poll_id', pollIds)
      .order('created_at', { ascending: true })
  ])

  const allUserIds = [
    ...polls.map(p => p.created_by),
    ...(votesRes.data || []).map(v => v.user_id),
    ...(discussionsRes.data || []).map(d => d.user_id)
  ]
  const profilesMap = await getProfilesByIds(allUserIds)

  return polls.map(poll => ({
    ...poll,
    creator: profilesMap[poll.created_by] || null,
    options: (optionsRes.data || []).filter(o => o.poll_id === poll.id),
    votes: (votesRes.data || [])
      .filter(v => v.poll_id === poll.id)
      .map(v => ({ ...v, voter: profilesMap[v.user_id] || null })),
    discussions: (discussionsRes.data || [])
      .filter(d => d.poll_id === poll.id)
      .map(d => ({ ...d, author: profilesMap[d.user_id] || null }))
  }))
}

export async function createGroupPoll({
  groupId,
  createdBy,
  title,
  deadline,
  options,
  parentPollId = null
}) {
  if (!options || options.length < 2) {
    throw new Error('Add at least 2 movie options to create a poll.')
  }

  const { data: poll, error: pollError } = await supabase
    .from('group_polls')
    .insert({
      group_id: groupId,
      created_by: createdBy,
      title: title.trim(),
      deadline: deadline ? new Date(deadline).toISOString() : null,
      parent_poll_id: parentPollId
    })
    .select('*')
    .single()

  if (pollError) {
    throw new Error(formatSocialError(pollError, 'Could not create poll.'))
  }

  const optionRows = options.map(opt => ({
    poll_id: poll.id,
    tmdb_id: Number.isInteger(Number(opt.tmdbId || opt.tmdb_id))
      ? Number(opt.tmdbId || opt.tmdb_id)
      : null,
    title: opt.title,
    poster_url: opt.image || opt.poster_url || '',
    genre: opt.genre || '',
    release_year: opt.year || opt.release_year || 'N/A',
    rating: String(opt.rating ?? '0.0'),
    overview: (opt.description || opt.overview || '').slice(0, 400)
  }))

  const { error: optError } = await supabase
    .from('group_poll_options')
    .insert(optionRows)

  if (optError) {
    throw new Error(formatSocialError(optError, 'Poll created, but adding movie options failed.'))
  }

  await sendGroupMessage(
    groupId,
    createdBy,
    `Started a new movie poll: "${title.trim()}" (${options.length} movies)`,
    'poll_created',
    { poll_id: poll.id }
  )

  return poll
}

export async function castOrChangeVote(pollId, optionId, userId) {
  const { data, error } = await supabase
    .from('group_poll_votes')
    .upsert(
      {
        poll_id: pollId,
        option_id: optionId,
        user_id: userId,
        updated_at: new Date().toISOString()
      },
      { onConflict: 'poll_id,user_id' }
    )
    .select('*')
    .single()

  if (error) {
    if (error.code === '42501') {
      throw new Error('Voting is closed or the deadline has expired.')
    }
    throw new Error(formatSocialError(error, 'Could not submit your vote.'))
  }

  return data
}

export async function closeGroupPoll(pollId) {
  const { data, error } = await supabase.rpc('close_group_poll', {
    p_poll_id: pollId
  })

  if (error) {
    throw new Error(formatSocialError(error, 'Could not close poll.'))
  }

  return data
}

export async function announceWatchingMovie(pollId) {
  const { error } = await supabase.rpc('announce_watching_movie', {
    p_poll_id: pollId
  })

  if (error) {
    throw new Error(formatSocialError(error, 'Could not post announcement.'))
  }
}

export async function getMyVotingHistory(userId) {
  const { data: votes, error } = await supabase
    .from('group_poll_votes')
    .select('*')
    .eq('user_id', userId)
    .order('updated_at', { ascending: false })
    .limit(50)

  if (error) {
    throw new Error(formatSocialError(error, 'Could not load voting history.'))
  }

  if (!votes || votes.length === 0) return []

  const pollIds = [...new Set(votes.map(v => v.poll_id))]
  const optionIds = [...new Set(votes.map(v => v.option_id))]

  const [pollsRes, optionsRes] = await Promise.all([
    supabase.from('group_polls').select('*').in('id', pollIds),
    supabase.from('group_poll_options').select('*').in('id', optionIds)
  ])

  const pollMap = {}
  ;(pollsRes.data || []).forEach(p => { pollMap[p.id] = p })
  const optMap = {}
  ;(optionsRes.data || []).forEach(o => { optMap[o.id] = o })

  return votes.map(v => ({
    ...v,
    poll: pollMap[v.poll_id] || null,
    option: optMap[v.option_id] || null
  }))
}

// =====================================================================
// WATCHED MOVIES & POST-WATCH DISCUSSIONS
// =====================================================================

export async function markMovieWatched({ userId, groupId, pollId, option }) {
  const mediaKey = String(option.tmdb_id || option.id || option.title)

  const { data, error } = await supabase
    .from('watched_movies')
    .upsert(
      {
        user_id: userId,
        group_id: groupId || null,
        poll_id: pollId || null,
        tmdb_id: Number.isInteger(Number(option.tmdb_id)) ? Number(option.tmdb_id) : null,
        media_key: mediaKey,
        title: option.title,
        poster_url: option.poster_url || option.image || '',
        genre: option.genre || '',
        release_year: option.release_year || option.year || 'N/A',
        rating: String(option.rating ?? '0.0'),
        watched_at: new Date().toISOString()
      },
      { onConflict: 'user_id,media_key' }
    )
    .select('*')
    .single()

  if (error) {
    throw new Error(formatSocialError(error, 'Could not mark movie as watched.'))
  }

  return data
}

export async function getMyWatchedMovies(userId) {
  const { data, error } = await supabase
    .from('watched_movies')
    .select('*')
    .eq('user_id', userId)
    .order('watched_at', { ascending: false })

  if (error) {
    throw new Error(formatSocialError(error, 'Could not load watched movies.'))
  }

  return data || []
}

export async function addGroupDiscussion({ groupId, pollId, userId, rating, comment }) {
  const trimmed = comment.trim()
  if (!trimmed) throw new Error('Please write a short comment or review.')

  const { data, error } = await supabase
    .from('group_movie_discussions')
    .insert({
      group_id: groupId,
      poll_id: pollId,
      user_id: userId,
      rating: rating ? Number(rating) : null,
      comment: trimmed
    })
    .select('*')
    .single()

  if (error) {
    throw new Error(formatSocialError(error, 'Could not post discussion comment.'))
  }

  return data
}
