import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useMovieContext } from '../../context/MovieContext';
import { useNavigate } from 'react-router-dom';
import { fetchMovieTrailer } from '../../api/tmdbAPI';

// ─── Utility: extract YouTube video ID from key or URL ───────────────────────
const extractYoutubeId = (input) => {
  if (!input) return null;
  if (/^[a-zA-Z0-9_-]{11}$/.test(input)) return input;
  try {
    const url = new URL(input.startsWith('http') ? input : `https://${input}`);
    return (
      url.searchParams.get('v') ||
      (url.hostname === 'youtu.be' ? url.pathname.slice(1) : null) ||
      (/embed\/([^?&]+)/.exec(url.pathname)?.[1] ?? null)
    );
  } catch {
    return null;
  }
};

// ─── Global YouTube IFrame API loader (runs once per app lifecycle) ───────────
let _ytApiPromise = null;
const loadYTApi = () => {
  if (_ytApiPromise) return _ytApiPromise;
  _ytApiPromise = new Promise((resolve) => {
    if (window.YT?.Player) { resolve(window.YT); return; }
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (prev) prev();
      resolve(window.YT);
    };
    if (!document.getElementById('yt-iframe-api')) {
      const s = document.createElement('script');
      s.id = 'yt-iframe-api';
      s.src = 'https://www.youtube.com/iframe_api';
      s.async = true;
      document.head.appendChild(s);
    }
  });
  return _ytApiPromise;
};

// ─── Component ────────────────────────────────────────────────────────────────
const HeroBanner = ({ movie, details }) => {
  const { user } = useAuth();
  const { isFavorite, addToFavorites, removeFromFavorites } = useMovieContext();
  const navigate = useNavigate();

  // Trailer fetch state
  const [videoId, setVideoId] = useState(null);
  const [trailerLoading, setTrailerLoading] = useState(true);
  const [trailerError, setTrailerError] = useState(false);

  // Player UI state
  const [playerReady, setPlayerReady] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isMuted, setIsMuted] = useState(true);   // starts muted (autoplay policy)
  const [ccOn, setCcOn] = useState(false);  // captions off by default

  // Image Fallback Priority: 0 = backdrop, 1 = poster, 2 = themed placeholder
  const rawBackdrop = movie?.backdrop_path || details?.backdrop_path;
  const rawPoster = movie?.poster_path || details?.poster_path;

  const backdropUrl = rawBackdrop
    ? (rawBackdrop.startsWith('http') ? rawBackdrop : `https://image.tmdb.org/t/p/w1280${rawBackdrop}`)
    : null;

  const posterUrl = rawPoster
    ? (rawPoster.startsWith('http') ? rawPoster : `https://image.tmdb.org/t/p/w780${rawPoster}`)
    : null;

  const [fallbackStage, setFallbackStage] = useState(() => {
    if (backdropUrl) return 0;
    if (posterUrl) return 1;
    return 2;
  });

  useEffect(() => {
    if (backdropUrl) setFallbackStage(0);
    else if (posterUrl) setFallbackStage(1);
    else setFallbackStage(2);
  }, [backdropUrl, posterUrl]);

  const handleImageError = () => {
    setFallbackStage((prev) => {
      if (prev === 0 && posterUrl) return 1;
      return 2;
    });
  };

  // Refs
  const wrapperRef = useRef(null); // the div we fullscreen
  const playerContainerRef = useRef(null); // empty div that YT.Player renders into
  const playerRef = useRef(null); // YT.Player instance
  const isMountedRef = useRef(true);

  // Track mount state
  useEffect(() => {
    isMountedRef.current = true;
    return () => { isMountedRef.current = false; };
  }, []);

  // ── Fetch trailer key whenever movie changes ──────────────────────────────
  useEffect(() => {
    if (!movie?.id) return;

    // Destroy any existing YT player for the previous movie
    if (playerRef.current) {
      try { playerRef.current.destroy(); } catch { }
      playerRef.current = null;
    }

    setVideoId(null);
    setTrailerError(false);
    setTrailerLoading(true);
    setPlayerReady(false);
    setCcOn(false);
    setIsMuted(true);

    const year = (movie.release_date || movie.first_air_date || '').substring(0, 4);
    let cancelled = false;

    fetchMovieTrailer({ id: movie.id, title: movie.title || movie.name, year })
      .then((data) => {
        if (cancelled) return;
        const id =
          extractYoutubeId(data?.videoKey) ||
          extractYoutubeId(data?.youtubeUrl);
        if (id) setVideoId(id);
        else setTrailerError(true);
      })
      .catch(() => { if (!cancelled) setTrailerError(true); })
      .finally(() => { if (!cancelled) setTrailerLoading(false); });

    return () => {
      cancelled = true;
      if (playerRef.current) {
        try { playerRef.current.destroy(); } catch { }
        playerRef.current = null;
      }
    };
  }, [movie?.id]);

  // ── Initialize YT.Player once videoId is set and container is in the DOM ──
  useEffect(() => {
    if (!videoId || trailerError) return;

    let ytPlayer = null;
    let cancelled = false;

    const initPlayer = async () => {
      let YT;
      try { YT = await loadYTApi(); } catch { return; }
      if (cancelled || !isMountedRef.current) return;

      const container = playerContainerRef.current;
      if (!container) return;

      // Timeout: if player never reaches a playable state within 8 s, treat as unavailable
      const readinessTimeout = setTimeout(() => {
        if (cancelled || !isMountedRef.current) return;
        // If playerReady was never set, the video silently failed
        setTrailerError(true);
        setPlayerReady(false);
      }, 8000);

      ytPlayer = new YT.Player(container, {
        videoId,
        playerVars: {
          autoplay: 1,
          mute: 1,         // browser autoplay policy requires muted start
          controls: 0,     // hide YouTube's default controls
          rel: 0,
          modestbranding: 1,
          playsinline: 1,  // iOS inline play
          cc_load_policy: 0, // captions off by default
          iv_load_policy: 3, // hide video annotations
        },
        events: {
          onReady: (e) => {
            if (cancelled || !isMountedRef.current) return;
            clearTimeout(readinessTimeout);
            playerRef.current = ytPlayer;
            setPlayerReady(true);
            // Pre-load captions module so it's available when user enables CC
            try { ytPlayer.loadModule('captions'); } catch { }
          },
          onError: (e) => {
            // Codes: 2=bad id, 5=html5 error, 100=not found/private, 101/150=embed blocked
            if (cancelled || !isMountedRef.current) return;
            clearTimeout(readinessTimeout);
            console.warn('YouTube player error:', e.data);
            setTrailerError(true);
            setPlayerReady(false);
          },
          onStateChange: (e) => {
            // State -1 = unstarted: video loaded but cannot play (region-lock, embed block, etc.)
            // Only treat as error if the player has never become ready (playerRef not yet set)
            if (cancelled || !isMountedRef.current) return;
            if (e.data === -1 && !playerRef.current) {
              // Give it one extra second before giving up — some videos briefly hit -1 before buffering
              setTimeout(() => {
                if (cancelled || !isMountedRef.current || playerRef.current) return;
                clearTimeout(readinessTimeout);
                console.warn('YouTube player stuck in unstarted state, switching to fallback');
                setTrailerError(true);
                setPlayerReady(false);
              }, 1000);
            }
          },
        },
      });
    };

    // Defer one frame to ensure playerContainerRef.current is in the DOM
    const raf = requestAnimationFrame(() => { initPlayer(); });

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      if (ytPlayer) {
        try { ytPlayer.destroy(); } catch { }
      }
      if (playerRef.current === ytPlayer) playerRef.current = null;
      // Note: readinessTimeout is cleared by the cancelled flag check inside the callback
    };
  }, [videoId, trailerError]);

  // ── Fullscreen change listener ────────────────────────────────────────────
  useEffect(() => {
    const onFsChange = () => {
      const fs = !!(document.fullscreenElement || document.webkitFullscreenElement);
      setIsFullscreen(fs);
      // Synchronize muted state with actual YouTube player state on fullscreen change
      if (playerRef.current && typeof playerRef.current.isMuted === 'function') {
        try {
          setIsMuted(playerRef.current.isMuted());
        } catch { }
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
    };
  }, []);

  if (!movie) return null;

  const favorited = isFavorite(movie.id);

  // ── Handlers ───────────────────────────────────────────────────────────────
  const handlePlay = () => {
    if (!user) { navigate('/login'); return; }
    window.open(
      `https://www.netflix.com/search?q=${encodeURIComponent(movie.title || movie.name)}`,
      '_blank', 'noopener,noreferrer'
    );
  };

  const handleFavoriteClick = (e) => {
    e.stopPropagation();
    if (!user) { navigate('/login'); return; }
    if (favorited) removeFromFavorites(movie.id);
    else addToFavorites(movie);
  };

  // Enter fullscreen on the wrapper div and unmute via YT.Player method
  const handleFullscreen = useCallback(() => {
    const wrapper = wrapperRef.current;
    const player = playerRef.current;
    if (!wrapper) return;
    // Unmute directly via player instance (requires user gesture — this click IS one)
    if (player) {
      try { player.unMute(); player.setVolume(100); } catch { }
    }
    setIsMuted(false);
    if (wrapper.requestFullscreen) wrapper.requestFullscreen();
    else if (wrapper.webkitRequestFullscreen) wrapper.webkitRequestFullscreen();
  }, []);

  // Exit fullscreen handler
  const handleExitFullscreen = useCallback(() => {
    if (document.exitFullscreen) document.exitFullscreen();
    else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
  }, []);

  // Speaker toggle — uses YT.Player methods directly
  const handleMuteToggle = useCallback(() => {
    const player = playerRef.current;
    if (!player) return;
    try {
      const currentlyMuted = typeof player.isMuted === 'function' ? player.isMuted() : isMuted;
      if (currentlyMuted) {
        player.unMute();
        player.setVolume(100);
        setIsMuted(false);
      } else {
        player.mute();
        setIsMuted(true);
      }
    } catch { }
  }, [isMuted]);

  // CC toggle — loadModule/unloadModule are well-supported undocumented YT methods
  const handleCcToggle = useCallback(() => {
    const player = playerRef.current;
    if (!player) return;
    try {
      if (!ccOn) {
        // Load the captions module then select the first available track (English preferred)
        player.loadModule('captions');
        player.setOption('captions', 'track', { languageCode: 'en' });
        setCcOn(true);
      } else {
        player.unloadModule('captions');
        setCcOn(false);
      }
    } catch { }
  }, [ccOn]);

  const handleWatchTrailerFallback = async () => {
    try {
      const year = (movie.release_date || movie.first_air_date || '').substring(0, 4);
      const data = await fetchMovieTrailer({ id: movie.id, title: movie.title || movie.name, year });
      if (data?.youtubeUrl) window.open(data.youtubeUrl, '_blank', 'noopener,noreferrer');
      else alert(`Trailer Unavailable For ${movie.title}`);
    } catch { alert(`Trailer Unavailable For ${movie.title}`); }
  };

  // hasTrailer: true only while we have a valid videoId AND no YT error has fired
  const hasTrailer = !!videoId && !trailerError;

  return (
    <div className="relative w-full overflow-hidden rounded-t-xl bg-black">

      {/* ── Trailer player or fallback image ─────────────────────────────── */}
      {hasTrailer ? (
        // Wrapper div is what gets fullscreened; custom controls live inside it
        <div
          ref={wrapperRef}
          className="relative w-full bg-black"
          style={{
            paddingBottom: isFullscreen ? undefined : '56.25%',
            height: isFullscreen ? '100vh' : undefined,
          }}
        >
          {/*
            YT.Player renders its iframe INSIDE this div.
            React never puts children here, so there's no reconciliation conflict.
          */}
          <div
            ref={playerContainerRef}
            className={isFullscreen
              ? 'w-full h-full'
              : 'absolute inset-0 w-full h-full'}
          />

          {/* Spinner until player fires onReady */}
          {!playerReady && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/60 pointer-events-none z-10">
              <div className="w-8 h-8 border-2 border-red-600 border-t-transparent rounded-full animate-spin" />
            </div>
          )}

          {/* Bottom gradient — normal mode only */}
          {!isFullscreen && (
            <div className="absolute inset-0 bg-gradient-to-t from-[#141414] via-transparent to-transparent pointer-events-none" />
          )}

          {/* Normal mode: mute toggle + fullscreen button, bottom-right */}
          {!isFullscreen && playerReady && (
            <div className="absolute bottom-2 right-2 sm:bottom-4 sm:right-4 z-20 flex items-center gap-1.5 sm:gap-2">
              {/* Speaker / mute toggle — available without entering fullscreen */}
              <button
                onClick={handleMuteToggle}
                title={isMuted ? 'Unmute trailer' : 'Mute trailer'}
                aria-label={isMuted ? 'Unmute trailer' : 'Mute trailer'}
                className="bg-black/75 hover:bg-black/95 text-white border border-white/30 hover:border-white rounded-md p-2 transition-all hover:scale-105 backdrop-blur-sm shadow-lg cursor-pointer"
              >
                {isMuted ? (
                  <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                    <path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z" />
                  </svg>
                ) : (
                  <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                    <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.97z" />
                  </svg>
                )}
              </button>

              {/* Fullscreen button */}
              <button
                onClick={handleFullscreen}
                title="Enter fullscreen"
                aria-label="Enter fullscreen"
                className="bg-black/75 hover:bg-black/95 text-white border border-white/30 hover:border-white rounded-md p-2 transition-all hover:scale-105 backdrop-blur-sm shadow-lg cursor-pointer"
              >
                <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
                  <path d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z" />
                </svg>
              </button>
            </div>
          )}

          {/* Fullscreen mode: speaker + CC + exit fullscreen buttons, bottom-right */}
          {isFullscreen && (
            <div className="absolute bottom-6 right-6 z-30 flex items-center gap-3">
              {/* Speaker / mute toggle */}
              <button
                onClick={handleMuteToggle}
                title={isMuted ? 'Unmute' : 'Mute'}
                aria-label={isMuted ? 'Unmute trailer' : 'Mute trailer'}
                className="bg-black/70 hover:bg-black/90 text-white border border-white/30 hover:border-white rounded-md p-2.5 transition-all backdrop-blur-sm shadow-lg cursor-pointer"
              >
                {isMuted ? (
                  // Muted speaker
                  <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                    <path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51C20.63 14.91 21 13.5 21 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v2.06c1.38-.31 2.63-.95 3.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z" />
                  </svg>
                ) : (
                  // Unmuted speaker
                  <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                    <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.97z" />
                  </svg>
                )}
              </button>

              {/* CC toggle */}
              <button
                onClick={handleCcToggle}
                title={ccOn ? 'Captions off' : 'Captions on'}
                aria-label={ccOn ? 'Disable captions' : 'Enable captions'}
                className={`border rounded-md p-2.5 transition-all backdrop-blur-sm shadow-lg text-white cursor-pointer ${ccOn
                    ? 'bg-white/20 border-white hover:bg-white/30'
                    : 'bg-black/70 border-white/30 hover:bg-black/90 hover:border-white'
                  }`}
              >
                <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                  <path d="M19 4H5c-1.11 0-2 .9-2 2v12c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm-8 7H9.5v-.5h-2v3h2V13H11v1c0 .55-.45 1-1 1H7c-.55 0-1-.45-1-1v-4c0-.55.45-1 1-1h3c.55 0 1 .45 1 1v1zm7 0h-1.5v-.5h-2v3h2V13H18v1c0 .55-.45 1-1 1h-3c-.55 0-1-.45-1-1v-4c0-.55.45-1 1-1h3c.55 0 1 .45 1 1v1z" />
                </svg>
              </button>

              {/* Exit Fullscreen button */}
              <button
                onClick={handleExitFullscreen}
                title="Exit fullscreen"
                aria-label="Exit fullscreen"
                className="bg-black/70 hover:bg-black/90 text-white border border-white/30 hover:border-white rounded-md p-2.5 transition-all backdrop-blur-sm shadow-lg cursor-pointer"
              >
                <svg className="w-5 h-5 fill-current" viewBox="0 0 24 24">
                  <path d="M5 16h3v3h2v-5H5v2zm3-8H5v2h5V5H8v3zm6 11h2v-3h3v-2h-5v5zm2-14v3h3v2h-5V5h2z" />
                </svg>
              </button>
            </div>
          )}
        </div>
      ) : (
        // ── Fallback Priority: Backdrop -> Poster -> Themed Placeholder ──────
        <div className="relative w-full" style={{ paddingBottom: '56.25%' }}>
          {fallbackStage === 0 && backdropUrl ? (
            <img
              src={backdropUrl}
              alt={movie.title || movie.name}
              className="absolute inset-0 w-full h-full object-cover"
              onError={handleImageError}
            />
          ) : fallbackStage <= 1 && posterUrl ? (
            <img
              src={posterUrl}
              alt={movie.title || movie.name}
              className="absolute inset-0 w-full h-full object-cover"
              onError={handleImageError}
            />
          ) : (
            // Visually consistent dark placeholder using website theme
            <div className="absolute inset-0 bg-gradient-to-br from-[#1e1e1e] via-[#141414] to-black flex flex-col items-center justify-center p-6 text-center select-none">
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-red-950/30 border border-red-600/30 flex items-center justify-center text-red-600 mb-3 shadow-lg">
                <svg className="w-8 h-8 sm:w-10 sm:h-10 fill-current" viewBox="0 0 24 24">
                  <path d="M18 4l2 4h-3l-2-4h-2l2 4h-3l-2-4H8l2 4H7L5 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V4h-4z" />
                </svg>
              </div>
              <h3 className="text-base sm:text-xl font-bold text-white max-w-md line-clamp-1">
                {movie.title || movie.name}
              </h3>
              <p className="text-xs sm:text-sm text-gray-400 mt-1">
                Preview image unavailable
              </p>
            </div>
          )}

          {/* Loading spinner while trailer fetch is in-flight */}
          {trailerLoading && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/40 pointer-events-none z-10">
              <div className="w-8 h-8 border-2 border-red-600 border-t-transparent rounded-full animate-spin" />
            </div>
          )}

          {/* Gradient */}
          <div className="absolute inset-0 bg-gradient-to-t from-[#141414] via-[#141414]/30 to-transparent pointer-events-none" />

          {/* Compact "Trailer not available" pill — only after confirmed unavailable */}
          {trailerError && !trailerLoading && (
            <div className="absolute bottom-2 right-2 sm:bottom-4 sm:right-4 z-20 pointer-events-none">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-black/80 backdrop-blur-md border border-white/10 text-xs text-gray-300 font-medium shadow-lg">
                <svg className="w-3 h-3 fill-current text-gray-400 shrink-0" viewBox="0 0 24 24">
                  <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z" />
                </svg>
                Trailer not available
              </span>
            </div>
          )}
        </div>
      )}

      {/* ── Poster + Action Bar (always shown over video/image) ───────────── */}
      <div className="absolute bottom-2 left-3 right-3 sm:bottom-4 sm:left-6 sm:right-6 pr-24 sm:pr-28 flex items-end justify-between z-10 gap-2 sm:gap-4 pointer-events-none">
        <div className="flex items-end gap-2 sm:gap-4 min-w-0 pointer-events-auto">
          {/* Overlapping poster thumbnail */}
          {posterUrl && (
            <img
              src={posterUrl}
              alt={movie.title}
              className="w-20 h-28 sm:w-24 sm:h-36 md:w-32 md:h-48 object-cover rounded-md shadow-2xl border-2 border-zinc-700/50 hidden sm:block flex-shrink-0"
            />
          )}
          <div className="min-w-0">
            <h1 className="text-lg sm:text-2xl md:text-4xl font-extrabold text-white drop-shadow-md mb-1.5 sm:mb-2 leading-tight line-clamp-2">
              {movie.title || movie.name}
            </h1>

            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              {/* Play button */}
              <button
                onClick={handlePlay}
                className="flex items-center gap-1.5 sm:gap-2 bg-white hover:bg-gray-200 text-black font-semibold px-3 py-1.5 sm:px-5 sm:py-2 md:px-7 md:py-2.5 rounded-md transition transform hover:scale-105 shadow-lg text-xs sm:text-sm md:text-base"
              >
                <svg className="w-4 h-4 sm:w-5 sm:h-5 fill-current" viewBox="0 0 24 24">
                  <path d="M8 5v14l11-7z" />
                </svg>
                Play
              </button>

              {/* Fallback "Watch Trailer" button — only when inline player failed */}
              {trailerError && !trailerLoading && (
                <button
                  onClick={handleWatchTrailerFallback}
                  className="flex items-center gap-1.5 sm:gap-2 bg-black/60 hover:bg-black/80 text-white font-semibold px-3 py-1.5 sm:px-5 sm:py-2 md:px-6 md:py-2.5 rounded-md border border-gray-400 hover:border-white transition transform hover:scale-105 shadow-lg text-xs sm:text-sm md:text-base"
                >
                  <svg className="w-4 h-4 sm:w-5 sm:h-5 fill-red-600" viewBox="0 0 24 24">
                    <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
                  </svg>
                  Trailer
                </button>
              )}

              {/* Favourite button */}
              <button
                onClick={handleFavoriteClick}
                className={`p-2 sm:p-2.5 rounded-full border-2 transition transform hover:scale-110 flex items-center justify-center flex-shrink-0 ${favorited
                    ? 'border-red-600 bg-red-600/20 text-red-500'
                    : 'border-gray-400 bg-black/40 text-white hover:border-white'
                  }`}
                title={favorited ? 'Remove from Favorites' : 'Add to Favorites'}
              >
                <svg
                  className={`w-4 h-4 sm:w-5 sm:h-5 ${favorited ? 'fill-current text-red-600' : 'fill-none stroke-current'}`}
                  viewBox="0 0 24 24"
                  strokeWidth="2"
                >
                  <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
                </svg>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default HeroBanner;
