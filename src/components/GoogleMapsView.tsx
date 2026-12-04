import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  APIProvider,
  Map as GoogleMap,
  AdvancedMarker,
  Pin,
  InfoWindow,
  useMapsLibrary,
  useMap,
  useAdvancedMarkerRef,
} from '@vis.gl/react-google-maps';
import { LocateFixed, Search, Loader2, MapPin, AlertCircle } from 'lucide-react';
import type { Report } from '../types';

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';

interface PlaceSuggestionItem {
  placePrediction?: {
    placeId?: string;
    text: { text: string };
    toPlace: () => {
      displayName?: string;
      formattedAddress?: string;
      location?: { lat: () => number; lng: () => number };
      fetchFields: (opts: { fields: string[] }) => Promise<void>;
    };
  };
}

interface PlacesLibraryCompat {
  AutocompleteSessionToken: new () => unknown;
  AutocompleteSuggestion: {
    fetchAutocompleteSuggestions: (req: {
      input: string;
      sessionToken?: unknown;
    }) => Promise<{ suggestions: PlaceSuggestionItem[] }>;
  };
}

function useAutocompleteSuggestions(inputString: string) {
  const placesLib = useMapsLibrary('places') as unknown as PlacesLibraryCompat | null;
  const sessionTokenRef = useRef<unknown>(null);
  const lastFetchedKeyRef = useRef<string | null>(null);

  const [suggestions, setSuggestions] = useState<PlaceSuggestionItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const trimmed = inputString.trim();

  useEffect(() => {
    if (!placesLib) return;
    if (trimmed.length < 2) {
      lastFetchedKeyRef.current = null;
      setSuggestions([]);
      setError(null);
      setIsLoading(false);
      return;
    }

    const requestKey = trimmed;
    if (lastFetchedKeyRef.current === requestKey) return;

    let cancelled = false;
    let completed = false;

    const timerId = window.setTimeout(() => {
      if (cancelled) return;
      lastFetchedKeyRef.current = requestKey;

      const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
      if (!sessionTokenRef.current) {
        sessionTokenRef.current = new AutocompleteSessionToken();
      }

      setIsLoading(true);
      setError(null);

      AutocompleteSuggestion.fetchAutocompleteSuggestions({
        input: trimmed,
        sessionToken: sessionTokenRef.current,
      })
        .then((res) => {
          if (cancelled) return;
          completed = true;
          setSuggestions(res.suggestions || []);
          setIsLoading(false);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          completed = true;
          setSuggestions([]);
          setIsLoading(false);
          const msg = err instanceof Error ? err.message : String(err);
          if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          }
          setError('Unable to fetch address suggestions.');
        });
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
      if (!completed) {
        if (lastFetchedKeyRef.current === requestKey) {
          lastFetchedKeyRef.current = null;
        }
        setIsLoading(false);
      }
    };
  }, [placesLib, trimmed]);

  const resetSession = useCallback(() => {
    sessionTokenRef.current = null;
    lastFetchedKeyRef.current = null;
    setSuggestions([]);
  }, []);

  return { suggestions, isLoading, error, resetSession };
}

function PlacesSearchControl({
  onSelectLocation,
}: {
  onSelectLocation: (loc: { lat: number; lng: number; label: string; city?: string }) => void;
}) {
  const placesLib = useMapsLibrary('places');
  const map = useMap();
  const [query, setQuery] = useState('');
  const { suggestions, isLoading, error, resetSession } = useAutocompleteSuggestions(query);

  const handleSelect = async (suggestion: PlaceSuggestionItem) => {
    if (!placesLib || !suggestion.placePrediction) return;
    const place = suggestion.placePrediction.toPlace();
    try {
      await place.fetchFields({
        fields: ['displayName', 'formattedAddress', 'location', 'viewport'],
      });
      if (place.location) {
        const lat = place.location.lat();
        const lng = place.location.lng();
        const label = place.formattedAddress || place.displayName || query;
        const parts = label.split(',').map((s) => s.trim());
        const city = parts.length >= 2 ? parts[parts.length - 3] || parts[parts.length - 2] : parts[0];
        if (map) {
          map.panTo({ lat, lng });
          map.setZoom(15);
        }
        onSelectLocation({ lat, lng, label, city });
        setQuery(label);
        resetSession();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429') || msg.includes('OVER_QUERY_LIMIT')) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
      console.error('Place detail fetch halted:', err);
    }
  };

  return (
    <div className="relative w-full">
      <div className="relative flex items-center">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search street, neighbourhood, or city..."
          className="w-full pl-9 pr-8 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600"
        />
        {isLoading && <Loader2 className="w-4 h-4 text-emerald-600 animate-spin absolute right-3" />}
      </div>
      {error && (
        <p className="mt-1 text-xs text-amber-700 dark:text-amber-400">{error}</p>
      )}
      {suggestions.length > 0 && (
        <ul className="absolute z-30 mt-1 w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-lg max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
          {suggestions.map((s) => {
            const pred = s.placePrediction;
            if (!pred) return null;
            return (
              <li key={pred.placeId || pred.text.text}>
                <button
                  type="button"
                  onClick={() => void handleSelect(s)}
                  className="w-full text-left px-3 py-2 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-start gap-2"
                >
                  <MapPin className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{pred.text.text}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function getMarkerPinColors(report: Report): { background: string; borderColor: string; glyphColor: string } {
  if (report.status === 'Resolved') {
    return { background: '#059669', borderColor: '#065F46', glyphColor: '#FFFFFF' };
  }
  if (report.severity === 'Critical') {
    return { background: '#DC2626', borderColor: '#991B1B', glyphColor: '#FFFFFF' };
  }
  if (report.severity === 'Serious') {
    return { background: '#EA580C', borderColor: '#9A3412', glyphColor: '#FFFFFF' };
  }
  if (report.status === 'In Progress' || report.status === 'Verified') {
    return { background: '#0284C7', borderColor: '#075985', glyphColor: '#FFFFFF' };
  }
  return { background: '#D97706', borderColor: '#92400E', glyphColor: '#FFFFFF' };
}

function ReportPinMarker({
  report,
  onSelectReport,
}: {
  report: Report;
  onSelectReport?: (report: Report) => void;
}) {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const [open, setOpen] = useState(false);
  const colors = getMarkerPinColors(report);

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: report.latitude, lng: report.longitude }}
        onClick={() => setOpen(true)}
        title={report.title}
      >
        <Pin background={colors.background} borderColor={colors.borderColor} glyphColor={colors.glyphColor} />
      </AdvancedMarker>
      {open && marker && (
        <InfoWindow anchor={marker} onCloseClick={() => setOpen(false)} maxWidth={260}>
          <div className="p-1 text-slate-900 space-y-1.5">
            <div className="text-xs font-mono text-slate-500">
              {report.reportCode} · {report.status}
            </div>
            <p className="text-sm font-semibold leading-snug">{report.title}</p>
            <p className="text-xs text-slate-600">
              {report.publicLocationLabel} · Severity: {report.severity}
            </p>
            {onSelectReport && (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onSelectReport(report);
                }}
                className="mt-1 inline-flex items-center px-2.5 py-1 text-xs font-medium rounded-md bg-emerald-700 text-white hover:bg-emerald-800"
              >
                View Report Details
              </button>
            )}
          </div>
        </InfoWindow>
      )}
    </>
  );
}

function MapPanController({ center, zoom }: { center: { lat: number; lng: number }; zoom: number }) {
  const map = useMap();
  useEffect(() => {
    if (map) {
      map.panTo(center);
      map.setZoom(zoom);
    }
  }, [map, center.lat, center.lng, zoom]);
  return null;
}

export interface InteractiveMapProps {
  reports?: Report[];
  selectedLocation?: { lat: number; lng: number } | null;
  onPickLocation?: (loc: { lat: number; lng: number; label?: string; city?: string }) => void;
  onSelectReport?: (report: Report) => void;
  heightClass?: string;
  allowPick?: boolean;
  defaultCenter?: { lat: number; lng: number };
  defaultZoom?: number;
}

export function InteractiveCommunityMap({
  reports = [],
  selectedLocation,
  onPickLocation,
  onSelectReport,
  heightClass = 'h-[460px]',
  allowPick = false,
  defaultCenter = { lat: 12.9716, lng: 77.5946 },
  defaultZoom = 5,
}: InteractiveMapProps) {
  const [center, setCenter] = useState(selectedLocation || defaultCenter);
  const [zoom, setZoom] = useState(selectedLocation ? 15 : defaultZoom);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);

  const requestGpsLocation = () => {
    if (!navigator.geolocation) {
      setGpsStatus('Geolocation is not supported by your browser.');
      return;
    }
    setGpsLoading(true);
    setGpsStatus(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setCenter({ lat, lng });
        setZoom(15);
        setGpsLoading(false);
        onPickLocation?.({
          lat,
          lng,
          label: `GPS Location (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
        });
      },
      (err) => {
        setGpsLoading(false);
        setGpsStatus(err.message || 'Location permission declined. Please search or click the map.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  if (!MAPS_API_KEY) {
    return (
      <div className={`${heightClass} w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex flex-col items-center justify-center p-6 text-center`}>
        <AlertCircle className="w-8 h-8 text-amber-600 mb-2" />
        <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Google Maps API key not configured
        </p>
        <p className="text-xs text-slate-500 mt-1 max-w-md">
          Configure VITE_GOOGLE_MAPS_API_KEY in environment secrets to enable live interactive maps.
        </p>
      </div>
    );
  }

  return (
    <APIProvider apiKey={MAPS_API_KEY} language="en" region="IN">
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
          <div className="flex-1">
            <PlacesSearchControl
              onSelectLocation={(loc) => {
                setCenter({ lat: loc.lat, lng: loc.lng });
                setZoom(15);
                onPickLocation?.(loc);
              }}
            />
          </div>
          <button
            type="button"
            onClick={requestGpsLocation}
            disabled={gpsLoading}
            className="inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {gpsLoading ? <Loader2 className="w-4 h-4 animate-spin text-emerald-600" /> : <LocateFixed className="w-4 h-4 text-emerald-600" />}
            Use Current GPS
          </button>
        </div>

        {gpsStatus && (
          <p className="text-xs text-amber-700 dark:text-amber-400">{gpsStatus}</p>
        )}

        <div className={`${heightClass} w-full rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 relative`}>
          <GoogleMap
            mapId="DEMO_MAP_ID"
            defaultCenter={center}
            defaultZoom={zoom}
            gestureHandling="greedy"
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            style={{ width: '100%', height: '100%' }}
            onClick={(ev) => {
              if (!allowPick || !ev.detail.latLng) return;
              const { lat, lng } = ev.detail.latLng;
              onPickLocation?.({
                lat: Number(lat.toFixed(6)),
                lng: Number(lng.toFixed(6)),
              });
            }}
          >
            <MapPanController center={center} zoom={zoom} />

            {selectedLocation && (
              <AdvancedMarker position={selectedLocation} title="Selected Problem Location">
                <Pin background="#0284C7" borderColor="#075985" glyphColor="#FFFFFF" scale={1.25} />
              </AdvancedMarker>
            )}

            {reports.map((rep) => (
              <ReportPinMarker key={rep.id} report={rep} onSelectReport={onSelectReport} />
            ))}
          </GoogleMap>
        </div>
      </div>
    </APIProvider>
  );
}
