import React, { useEffect, useState } from 'react';

import { supabase } from '../supabaseClient';

import {
  getVotingSessions,
  getSessionMovies,
  getMyVote,
  submitVote,
  getVotingResults
} from '../votingservice';

export default function Voting({ user }) {
  const [sessions, setSessions] = useState([]);
  const [selectedSession, setSelectedSession] = useState(null);
  const [movies, setMovies] = useState([]);
  const [myVote, setMyVote] = useState(null);
  const [results, setResults] = useState({});
  const [loading, setLoading] = useState(true);
  const [voting, setVoting] = useState(false);
  const [error, setError] = useState('');

  const userId = user?.id;
  const sessionId = selectedSession?.id;
  const sessionStatus = selectedSession?.status;

  // Load voting sessions
  useEffect(() => {
    if (!userId) return;

    let mounted = true;

    async function loadSessions() {
      try {
        setLoading(true);
        setError('');
        const data = await getVotingSessions();
        if (mounted) {
          setSessions(data || []);
        }
      } catch (err) {
        if (mounted) setError(err.message);
      } finally {
        if (mounted) setLoading(false);
      }
    }

    loadSessions();

    return () => {
      mounted = false;
    };
  }, [userId]);

  // Load selected session details
  useEffect(() => {
    if (!sessionId || !userId) return;

    let mounted = true;

    async function loadSessionData() {
      try {
        setError('');

        const [movieData, voteData] = await Promise.all([
          getSessionMovies(sessionId),
          getMyVote(sessionId, userId)
        ]);

        if (!mounted) return;

        setMovies(movieData || []);
        setMyVote(voteData);

        if (sessionStatus === 'revealed') {
          const resultData = await getVotingResults(sessionId);

          if (mounted) setResults(resultData);
        } else {
          setResults({});
        }
      } catch (err) {
        if (mounted) setError(err.message);
      }
    }

    loadSessionData();

    // Listen for new votes and session status changes
    const channel = supabase
      .channel(`voting-session-${sessionId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'votes',
          filter: `session_id=eq.${sessionId}`
        },
        async () => {
          try {
            const vote = await getMyVote(sessionId, userId);
            if (mounted) setMyVote(vote);

            if (sessionStatus === 'revealed') {
              const updated = await getVotingResults(sessionId);

              if (mounted) setResults(updated);
            }
          } catch (err) {
            console.error(err);
          }
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'voting_sessions',
          filter: `id=eq.${sessionId}`
        },
        async () => {
          try {
            const updatedSessions = await getVotingSessions();

            if (!mounted) return;

            setSessions(updatedSessions || []);

            const updatedSession = (updatedSessions || []).find(
              session => session.id === sessionId
            );

            if (updatedSession) {
              setSelectedSession(updatedSession);
            }
          } catch (err) {
            console.error(err);
          }
        }
      )
      .subscribe();

    return () => {
      mounted = false;
      supabase.removeChannel(channel);
    };
  }, [sessionId, sessionStatus, userId]);

  // Submit vote
  async function handleVote(tmdbId) {
    if (!user) {
      setError('Please log in first.');
      return;
    }

    if (selectedSession?.status !== 'voting') return;

    if (myVote) {
      setError('You have already voted in this session.');
      return;
    }

    try {
      setVoting(true);
      setError('');

      const vote = await submitVote(
        selectedSession.id,
        tmdbId
      );

      setMyVote(vote);
    } catch (err) {
      setError(err.message);
    } finally {
      setVoting(false);
    }
  }

  if (!user) {
    return (
      <div style={styles.container}>
        <h2>Movie Voting</h2>
        <p>Please log in to participate in movie voting.</p>
      </div>
    );
  }

  if (loading) {
    return <div style={styles.container}>Loading voting sessions...</div>;
  }

  return (
    <div style={styles.container}>

      <h1 style={styles.heading}>🍿 Streamflix Movie Voting</h1>

      <p style={styles.subtitle}>
        Choose a movie and vote with the community!
      </p>

      {error && (
        <p style={styles.error}>{error}</p>
      )}

      <h2>Available Voting Sessions</h2>

      {sessions.length === 0 && (
        <p>No voting sessions available yet.</p>
      )}

      <div style={styles.sessionList}>
        {sessions.map(session => (
          <button
            key={session.id}
            onClick={() => {
              if (selectedSession?.id !== session.id) {
                setMovies([]);
                setMyVote(null);
                setResults({});
                setError('');
                setSelectedSession(session);
              }
            }}
            style={{
              ...styles.sessionButton,
              background:
                selectedSession?.id === session.id
                  ? '#e50914'
                  : '#252525'
            }}
          >
            {session.title}
            {' — '}
            {session.status}
          </button>
        ))}
      </div>

      {selectedSession && (
        <div style={styles.votingArea}>

          <h2>{selectedSession.title}</h2>

          {selectedSession.status === 'voting' ? (
            <p style={styles.status}>
              🗳️ Voting is currently active
            </p>
          ) : (
            <p style={styles.status}>
              🎉 Voting results have been revealed!
            </p>
          )}

          {myVote && selectedSession.status === 'voting' && (
            <p style={styles.success}>
              ✓ Your vote has been submitted!
            </p>
          )}

          <div style={styles.movieGrid}>

            {movies.map(movie => (
              <div key={movie.id} style={styles.movieCard}>

                <h3>{movie.title}</h3>

                {selectedSession.status === 'voting' ? (
                  <button
                    disabled={!!myVote || voting}
                    onClick={() => handleVote(movie.tmdb_id)}
                    style={{
                      ...styles.voteButton,
                      opacity: myVote || voting ? 0.5 : 1
                    }}
                  >
                    {myVote?.tmdb_id === movie.tmdb_id
                      ? '✓ Your Vote'
                      : myVote
                        ? 'Already Voted'
                        : voting
                          ? 'Submitting...'
                          : 'Vote for this Movie'}
                  </button>
                ) : (
                  <div style={styles.result}>
                    <h3>
                      {results[movie.tmdb_id] || 0} Votes
                    </h3>
                  </div>
                )}

              </div>
            ))}

          </div>

          {selectedSession.status === 'voting' && (
            <p style={styles.hidden}>
              🔒 Voting results are hidden until the admin reveals them.
            </p>
          )}

        </div>
      )}

    </div>
  );
}

const styles = {
  container: {
    background: '#111',
    color: 'white',
    minHeight: '400px',
    padding: '25px',
    borderRadius: '12px'
  },

  heading: {
    color: '#e50914',
    fontSize: '28px'
  },

  subtitle: {
    color: '#bbb',
    marginBottom: '25px'
  },

  sessionList: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: '10px',
    marginBottom: '25px'
  },

  sessionButton: {
    color: 'white',
    padding: '12px 18px',
    border: 'none',
    borderRadius: '7px',
    cursor: 'pointer'
  },

  votingArea: {
    marginTop: '25px'
  },

  status: {
    color: '#46d369',
    fontWeight: 'bold'
  },

  movieGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
    gap: '15px',
    marginTop: '20px'
  },

  movieCard: {
    background: '#252525',
    padding: '20px',
    borderRadius: '10px'
  },

  voteButton: {
    background: '#e50914',
    color: 'white',
    padding: '12px',
    width: '100%',
    border: 'none',
    borderRadius: '6px',
    cursor: 'pointer'
  },

  result: {
    background: '#333',
    padding: '10px',
    borderRadius: '7px',
    textAlign: 'center'
  },

  hidden: {
    color: '#aaa',
    marginTop: '25px'
  },

  success: {
    color: '#46d369'
  },

  error: {
    color: '#ff6464',
    padding: '10px'
  }
};