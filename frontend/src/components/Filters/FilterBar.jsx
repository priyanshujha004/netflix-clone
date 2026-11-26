import React, { useEffect, useState } from 'react';
import { fetchGenres } from '../../api/tmdbAPI';

const FilterBar = ({ filters, onFilterChange, onReset }) => {
  const [genres, setGenres] = useState([]);

  useEffect(() => {
    fetchGenres()
      .then((data) => setGenres(data))
      .catch((err) => console.error('Failed to load genres in FilterBar :', err));
  }, []);

  const languages = [
    { code: '', label: 'Languages' },
    { code: 'en', label: 'English' },
    { code: 'hi', label: 'Hindi' },
    { code: 'es', label: 'Spanish' },
    { code: 'fr', label: 'French' },
    { code: 'ja', label: 'Japanese' },
    { code: 'ko', label: 'Korean' },
    { code: 'de', label: 'German' },
    { code: 'zh', label: 'Chinese' }
  ];

  const yearRanges = [
    { label: 'Years', gte: '', lte: '' },
    { label: '2020 - Present', gte: '2020', lte: '2026' },
    { label: '2010 - 2019', gte: '2010', lte: '2019' },
    { label: '2000 - 2009', gte: '2000', lte: '2009' },
    { label: '1990 - 1999', gte: '1990', lte: '1999' },
    { label: 'Pre-1990', gte: '1950', lte: '1989' }
  ];

  const countries = [
    { code: '', label: 'Countries' },
    { code: 'AU', label: 'Australia' },
    { code: 'BE', label: 'Belgium' },
    { code: 'BR', label: 'Brazil' },
    { code: 'CA', label: 'Canada' },
    { code: 'CN', label: 'China' },
    { code: 'DK', label: 'Denmark' },
    { code: 'FR', label: 'France' },
    { code: 'DE', label: 'Germany' },
    { code: 'HK', label: 'Hong Kong' },
    { code: 'IN', label: 'India' },
    { code: 'IT', label: 'Italy' },
    { code: 'JP', label: 'Japan' },
    { code: 'MX', label: 'Mexico' },
    { code: 'NL', label: 'Netherlands' },
    { code: 'NZ', label: 'New Zealand' },
    { code: 'NO', label: 'Norway' },
    { code: 'PH', label: 'Philippines' },
    { code: 'RU', label: 'Russia' },
    { code: 'KR', label: 'South Korea' },
    { code: 'ES', label: 'Spain' },
    { code: 'SE', label: 'Sweden' },
    { code: 'CH', label: 'Switzerland' },
    { code: 'TW', label: 'Taiwan' },
    { code: 'GB', label: 'United Kingdom' },
    { code: 'US', label: 'United States' },
    { code: 'VN', label: 'Vietnam' }
  ];

  return (
    <div className="bg-[#181818] border border-zinc-800 rounded-lg p-3 sm:p-4 mb-6 text-sm text-gray-200 shadow-md">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <span className="font-semibold text-red-600 flex items-center gap-1 text-xs sm:text-sm shrink-0">
            <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
              <path d="M10 18h4v-2h-4v2zM3 6v2h18V6H3zm3 7h12v-2H6v2z" />
            </svg>
            Filter Movies:
          </span>

          {/* Genre Dropdown */}
          <select
            value={filters.genre || ''}
            onChange={(e) => onFilterChange('genre', e.target.value)}
            className="w-full sm:w-auto bg-black/60 border border-zinc-700 rounded px-2.5 py-1.5 text-xs sm:text-sm focus:outline-none focus:border-red-600 transition cursor-pointer"
          >
            <option value="">Genres</option>
            {genres.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>

          {/* Language Dropdown */}
          <select
            value={filters.language || ''}
            onChange={(e) => onFilterChange('language', e.target.value)}
            className="w-full sm:w-auto bg-black/60 border border-zinc-700 rounded px-2.5 py-1.5 text-xs sm:text-sm focus:outline-none focus:border-red-600 transition cursor-pointer"
          >
            {languages.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>

          {/* Year Range Dropdown */}
          <select
            value={`${filters.yearGte || ''}-${filters.yearLte || ''}`}
            onChange={(e) => {
              const [gte, lte] = e.target.value.split('-');
              onFilterChange('yearRange', { gte, lte });
            }}
            className="w-full sm:w-auto bg-black/60 border border-zinc-700 rounded px-2.5 py-1.5 text-xs sm:text-sm focus:outline-none focus:border-red-600 transition cursor-pointer"
          >
            {yearRanges.map((y, idx) => (
              <option key={idx} value={`${y.gte}-${y.lte}`}>
                {y.label}
              </option>
            ))}
          </select>

          {/* Country Dropdown */}
          <select
            value={filters.country || ''}
            onChange={(e) => onFilterChange('country', e.target.value)}
            className="w-full sm:w-auto bg-black/60 border border-zinc-700 rounded px-2.5 py-1.5 text-xs sm:text-sm focus:outline-none focus:border-red-600 transition cursor-pointer"
          >
            {countries.map((c) => (
              <option key={c.code} value={c.code}>
                {c.label}
              </option>
            ))}
          </select>
        </div>

        {/* Reset Filters */}
        <button
          onClick={onReset}
          className="text-xs text-gray-400 hover:text-white underline transition self-start sm:self-auto shrink-0 cursor-pointer pt-1 sm:pt-0"
        >
          Reset Filters
        </button>
      </div>
    </div>
  );
};

export default FilterBar;
