import { supabase } from './supabaseClient';

// Get all voting sessions
export async function getVotingSessions() {
  const { data, error } = await supabase
    .from('voting_sessions')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) throw error;
  return data;
}

// Get movies in a voting session
export async function getSessionMovies(sessionId) {
  const { data, error } = await supabase
    .from('session_movies')
    .select('*')
    .eq('session_id', sessionId);

  if (error) throw error;
  return data;
}

// Get the current user's vote
export async function getMyVote(sessionId, userId) {
  let targetUserId = userId;

  if (!targetUserId) {
    const { data: { user }, error: authError } =
      await supabase.auth.getUser();

    if (authError) throw authError;
    if (!user) return null;
    targetUserId = user.id;
  }

  const { data, error } = await supabase
    .from('votes')
    .select('*')
    .eq('session_id', sessionId)
    .eq('user_id', targetUserId)
    .maybeSingle();

  if (error) throw error;
  return data;
}

// Submit a vote
export async function submitVote(sessionId, tmdbId) {
  const { data: { user }, error: authError } =
    await supabase.auth.getUser();

  if (authError) throw authError;
  if (!user) throw new Error('Please log in to vote.');

  const { data, error } = await supabase
    .from('votes')
    .insert({
      session_id: sessionId,
      user_id: user.id,
      tmdb_id: tmdbId
    })
    .select()
    .single();

  if (error) throw error;
  return data;
}

// Get aggregated results after reveal
export async function getVotingResults(sessionId) {
  const { data, error } = await supabase
    .from('votes')
    .select('tmdb_id')
    .eq('session_id', sessionId);

  if (error) throw error;

  const results = {};

  data.forEach(vote => {
    results[vote.tmdb_id] =
      (results[vote.tmdb_id] || 0) + 1;
  });

  return results;
}

// Listen for real-time vote changes
export function subscribeToVotes(sessionId, callback) {
  return supabase
    .channel(`votes-${sessionId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'votes',
        filter: `session_id=eq.${sessionId}`
      },
      callback
    )
    .subscribe();
}

// Stop listening for real-time changes
export async function unsubscribeFromVotes(channel) {
  if (channel) {
    await supabase.removeChannel(channel);
  }
}