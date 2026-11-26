import React, { useEffect, useState, useCallback } from 'react';
import { fetchGenres, discoverMovies } from '../api/tmdbAPI';
import { getPopularMovies } from '../services/api';

/**
 * MovieRandomizer – landing-page section with two randomiser modes:
 *   1. Random Movie  – from all popular/trending movies
 *   2. Genre Randomizer – pick a genre, get a random movie from it
 *
 * Props:
 *   onSelectMovie(movie) – called with the chosen movie object (same pattern as MovieCard)
 */
const MovieRandomizer = ({ onSelectMovie }) => {
  const [genres, setGenres] = useState([]);
  const [selectedGenre, setSelectedGenre] = useState('');
  const [picking, setPicking] = useState(false);
  const [lastPicked, setLastPicked] = useState(null); // id of last picked to avoid immediate repeat
  const [status, setStatus] = useState(''); // user-facing feedback text

  // Load genres on mount (reuse existing fetchGenres from tmdbAPI)
  useEffect(() => {
    fetchGenres()
      .then((data) => setGenres(data))
      .catch((err) => console.warn('Randomizer: failed to load genres', err));
  }, []);

  // Pick a random item from an array, trying not to repeat lastPicked id
  const pickRandom = (pool, lastId) => {
    if (!pool || pool.length === 0) return null;
    const valid = pool.filter((m) => m?.id && m.id !== lastId);
    const source = valid.length > 0 ? valid : pool;
    return source[Math.floor(Math.random() * source.length)];
  };

  // De-duplicate movies by id
  const dedupe = (arr) => {
    const seen = new Set();
    return arr.filter((m) => {
      if (!m?.id || seen.has(m.id)) return false;
      seen.add(m.id);
      return true;
    });
  };

  // ── Random Movie (all genres) ──
  const handleRandomMovie = useCallback(async () => {
    if (picking) return;
    setPicking(true);
    setStatus('Picking a random movie…');
    try {
      const movies = await getPopularMovies();
      const pool = dedupe(movies);
      const chosen = pickRandom(pool, lastPicked);
      if (chosen) {
        setLastPicked(chosen.id);
        setStatus(`🎬 Picked: ${chosen.title || chosen.name}`);
        onSelectMovie(chosen);
      } else {
        setStatus('No movies found. Try again!');
      }
    } catch (err) {
      console.error('Randomizer error:', err);
      setStatus('Something went wrong. Try again.');
    } finally {
      setPicking(false);
    }
  }, [picking, lastPicked, onSelectMovie]);

  // ── Genre-Based Randomizer ──
  const handleGenreRandom = useCallback(async () => {
    if (picking) return;
    if (!selectedGenre) {
      setStatus('Please select a genre first.');
      return;
    }
    setPicking(true);
    const genreName = genres.find((g) => String(g.id) === String(selectedGenre))?.name || 'selected genre';
    setStatus(`Finding a ${genreName} movie…`);
    try {
      // Fetch up to 3 pages for a larger pool, then pick randomly
      const [page1, page2] = await Promise.all([
        discoverMovies({ genre: selectedGenre, page: 1 }),
        discoverMovies({ genre: selectedGenre, page: 2 }),
      ]);
      const combined = dedupe([
        ...(page1?.results || []),
        ...(page2?.results || []),
      ]);
      // Filter to movies that actually carry the genre id in their genre_ids array
      const filtered = combined.filter(
        (m) => !m.genre_ids || m.genre_ids.map(String).includes(String(selectedGenre))
      );
      const pool = filtered.length > 0 ? filtered : combined;
      const chosen = pickRandom(pool, lastPicked);
      if (chosen) {
        setLastPicked(chosen.id);
        setStatus(`🎬 Picked: ${chosen.title || chosen.name}`);
        onSelectMovie(chosen);
      } else {
        setStatus(`No movies found for ${genreName}.`);
      }
    } catch (err) {
      console.error('Genre randomizer error:', err);
      setStatus('Something went wrong. Try again.');
    } finally {
      setPicking(false);
    }
  }, [picking, selectedGenre, genres, lastPicked, onSelectMovie]);

  return (
    <section className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-10 sm:py-14 w-full">
      {/* Section Header */}
      <div className="mb-6 sm:mb-8">
        <div className="flex items-center gap-2 mb-2">
          <span className="w-2 h-2 rounded-full bg-red-600" />
          <span className="text-xs uppercase tracking-widest font-semibold text-red-500">
            Discover Something New
          </span>
        </div>
        <h2 className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-white tracking-tight">
          Let Me Pick Up For You!
        </h2>
        <p className="text-gray-400 text-xs sm:text-sm md:text-base mt-1.5 font-light">
          Can't decide what to watch? Let fate choose for you.
        </p>
      </div>

      {/* Two-card layout */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-6">

        {/* ── Card 1: Random Movie ── */}
        <div className="backdrop-blur-md bg-white/[0.02] hover:bg-white/[0.04] border border-white/[0.08] hover:border-red-600/40 rounded-2xl p-4 sm:p-6 md:p-8 transition-all duration-300 shadow-xl flex flex-col gap-4 sm:gap-5">
          <div className="flex items-start gap-3 sm:gap-4">
            <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-red-600/10 border border-red-500/20 text-red-500 flex items-center justify-center shrink-0">
              {/* Dice icon */}
              <svg className="w-5 h-5 sm:w-6 sm:h-6 fill-none stroke-current" strokeWidth="2" viewBox="0 0 24 24">
                <rect x="2" y="2" width="20" height="20" rx="4" />
                <circle cx="8" cy="8" r="1.5" fill="currentColor" />
                <circle cx="16" cy="8" r="1.5" fill="currentColor" />
                <circle cx="12" cy="12" r="1.5" fill="currentColor" />
                <circle cx="8" cy="16" r="1.5" fill="currentColor" />
                <circle cx="16" cy="16" r="1.5" fill="currentColor" />
              </svg>
            </div>
            <div>
              <h3 className="text-lg sm:text-xl font-bold text-white mb-1 tracking-tight">Pick a Random Movie</h3>
              <p className="text-xs sm:text-sm text-gray-400 leading-relaxed font-light">
                Instantly pick a random title from across all trending movies — no filters, pure surprise.
              </p>
            </div>
          </div>

          <button
            onClick={handleRandomMovie}
            disabled={picking}
            className="mt-auto w-full py-3 px-6 rounded-xl font-bold text-sm text-white bg-[#E50914] hover:bg-[#b9090b] disabled:opacity-60 disabled:cursor-not-allowed transition-all hover:scale-[1.02] active:scale-[0.98] shadow-lg shadow-red-950/40 flex items-center justify-center gap-2 cursor-pointer"
          >
            {picking ? (
              <>
                <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                Picking…
              </>
            ) : (
              <>
                {/* Shuffle icon */}
                <svg className="w-4 h-4 fill-none stroke-current" strokeWidth="2.5" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M16 3h5m0 0v5m0-5-6 6M3 3l5 5m-5 11 6-6m7 6h5m0 0v-5m0 5-6-6" />
                </svg>
                Surprise Me!
              </>
            )}
          </button>
        </div>

        {/* ── Card 2: Genre Randomizer ── */}
        <div className="backdrop-blur-md bg-white/[0.02] hover:bg-white/[0.04] border border-white/[0.08] hover:border-red-600/40 rounded-2xl p-4 sm:p-6 md:p-8 transition-all duration-300 shadow-xl flex flex-col gap-4 sm:gap-5">
          <div className="flex items-start gap-3 sm:gap-4">
            <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-red-600/10 border border-red-500/20 text-red-500 flex items-center justify-center shrink-0">
              {/* Genre/tag icon */}
              <svg className="w-5 h-5 sm:w-6 sm:h-6 fill-none stroke-current" strokeWidth="2" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z" />
              </svg>
            </div>
            <div>
              <h3 className="text-lg sm:text-xl font-bold text-white mb-1 tracking-tight">Pick Up From a Genre</h3>
              <p className="text-xs sm:text-sm text-gray-400 leading-relaxed font-light">
                Select a genre and discover a random title from that category, powered by real movie metadata.
              </p>
            </div>
          </div>

          {/* Genre selector */}
          <select
            value={selectedGenre}
            onChange={(e) => { setSelectedGenre(e.target.value); setStatus(''); }}
            className="w-full bg-black/60 border border-zinc-700 hover:border-red-600/50 focus:border-red-600 rounded-xl px-4 py-3 text-sm text-gray-200 focus:outline-none transition cursor-pointer"
          >
            <option value="">Give Me A Genre</option>
            {genres.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>

          <button
            onClick={handleGenreRandom}
            disabled={picking || !selectedGenre}
            className="mt-auto w-full py-3 px-6 rounded-xl font-bold text-sm text-white bg-zinc-800 hover:bg-zinc-700 border border-zinc-600 hover:border-red-600/60 disabled:opacity-50 disabled:cursor-not-allowed transition-all hover:scale-[1.02] active:scale-[0.98] shadow-lg flex items-center justify-center gap-2 cursor-pointer"
          >
            {picking ? (
              <>
                <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                Picking…
              </>
            ) : (
              <>
                <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                  <path d="M12 2a10 10 0 100 20A10 10 0 0012 2zm0 18a8 8 0 110-16 8 8 0 010 16zm-1-11h2v6h-2zm0-4h2v2h-2z" />
                </svg>
                Pick from Genre
              </>
            )}
          </button>
        </div>
      </div>

      {/* Status feedback bar */}
      {status && (
        <div className="mt-5 flex items-center gap-3 px-5 py-3 rounded-xl bg-zinc-900/80 border border-zinc-800 text-sm text-gray-300 font-medium animate-pulse-once">
          <span className="w-2 h-2 rounded-full bg-red-500 shrink-0" />
          {status}
        </div>
      )}
    </section>
  );
};

export default MovieRandomizer;
