import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  MAIN_CATEGORIES,
  PROVINCES,
  PROVINCE_VIEWPORTS,
} from '../data/categories';
import {
  UI_TEXT,
  translateCategory,
  translateProvince,
} from '../data/i18n';
import type { HeritageEntry, MainCategory, Province, UiLang } from '../types';

interface MapViewProps {
  entries: HeritageEntry[];
  uiLang: UiLang;
  onSelectEntry: (entry: HeritageEntry) => void;
}

const CATEGORY_PIN_COLOR: Record<MainCategory, string> = {
  Places: '#C2562B',
  Food: '#D9A441',
  Clothes: '#0F3D2E',
  Crafts: '#1E6091',
  'Folk Stories': '#7C3AED',
  Remedies: '#2D6A4F',
  Farming: '#588157',
};

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function createPinIcon(category: MainCategory): L.DivIcon {
  const color = CATEGORY_PIN_COLOR[category] ?? '#0F3D2E';
  const isPlace = category === 'Places';
  const size = isPlace ? 32 : 26;
  const html = `
    <div style="width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center;filter:drop-shadow(0 3px 6px rgba(0,0,0,0.32));">
      <svg width="${size}" height="${size}" viewBox="0 0 28 34" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M14 1C7.37 1 2 6.37 2 13C2 21.8 14 33 14 33C14 33 26 21.8 26 13C26 6.37 20.63 1 14 1Z" fill="${color}" stroke="#FAF6EE" stroke-width="2"/>
        <circle cx="14" cy="13" r="${isPlace ? 4.8 : 4}" fill="#FAF6EE"/>
      </svg>
    </div>
  `;
  return L.divIcon({
    html,
    className: 'virsa-map-pin',
    iconSize: [size, size],
    iconAnchor: [size / 2, size],
    popupAnchor: [0, -size + 4],
  });
}

export function MapView({ entries, uiLang, onSelectEntry }: MapViewProps) {
  const t = UI_TEXT[uiLang];
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);

  const [selectedProvince, setSelectedProvince] = useState<'All' | Province>('All');
  const [selectedCategory, setSelectedCategory] = useState<'All' | MainCategory>('All');

  const pinnedEntries = useMemo(() => {
    return entries.filter((entry) => {
      if (
        typeof entry.latitude !== 'number' ||
        typeof entry.longitude !== 'number'
      ) {
        return false;
      }
      if (selectedProvince !== 'All' && entry.province !== selectedProvince) {
        return false;
      }
      if (
        selectedCategory !== 'All' &&
        entry.mainCategory !== selectedCategory
      ) {
        return false;
      }
      return true;
    });
  }, [entries, selectedProvince, selectedCategory]);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const initial = PROVINCE_VIEWPORTS.All;
    const map = L.map(mapContainerRef.current, {
      center: [initial.lat, initial.lng],
      zoom: initial.zoom,
      minZoom: 4,
      maxZoom: 16,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);

    const layer = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;
    markersLayerRef.current = layer;

    const timer = window.setTimeout(() => {
      map.invalidateSize();
    }, 150);

    return () => {
      window.clearTimeout(timer);
      map.remove();
      mapInstanceRef.current = null;
      markersLayerRef.current = null;
    };
  }, []);

  // Fly to selected province
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    const target = PROVINCE_VIEWPORTS[selectedProvince] ?? PROVINCE_VIEWPORTS.All;
    map.flyTo([target.lat, target.lng], target.zoom, { duration: 0.7 });
  }, [selectedProvince]);

  // Sync markers whenever filtered entries or language changes
  useEffect(() => {
    const layer = markersLayerRef.current;
    if (!layer) return;
    layer.clearLayers();

    for (const entry of pinnedEntries) {
      if (
        typeof entry.latitude !== 'number' ||
        typeof entry.longitude !== 'number'
      ) {
        continue;
      }

      const displayTitle =
        uiLang === 'ur' ? entry.urduTitle || entry.title : entry.title;
      const displaySummary =
        uiLang === 'ur' ? entry.urduSummary || entry.summary : entry.summary;
      const catLabel = translateCategory(entry.mainCategory, uiLang);
      const provLabel = translateProvince(entry.province, uiLang);
      const dirAttr = uiLang === 'ur' ? 'rtl' : 'ltr';

      const popupHtml = `
        <div dir="${dirAttr}" style="min-width:210px;max-width:255px;font-family:inherit;">
          <div style="font-size:11px;font-weight:600;color:#C2562B;margin-bottom:4px;">
            ${escapeHtml(catLabel)} · ${escapeHtml(provLabel)}
          </div>
          <div style="font-weight:700;font-size:14px;line-height:1.35;margin-bottom:6px;">
            ${escapeHtml(displayTitle)}
          </div>
          <p style="font-size:12px;line-height:1.45;opacity:0.85;margin:0 0 10px 0;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;">
            ${escapeHtml(displaySummary)}
          </p>
          <button
            type="button"
            data-virsa-open="${escapeHtml(entry.id)}"
            style="width:100%;padding:7px 10px;border-radius:8px;border:none;background:#0F3D2E;color:#FAF6EE;font-size:12px;font-weight:600;cursor:pointer;"
          >
            ${escapeHtml(t.mapViewEntry)}
          </button>
        </div>
      `;

      const marker = L.marker([entry.latitude, entry.longitude], {
        icon: createPinIcon(entry.mainCategory),
      });

      marker.bindPopup(popupHtml);
      marker.on('popupopen', (e) => {
        const popupEl = e.popup.getElement();
        const btn = popupEl?.querySelector<HTMLButtonElement>(
          `[data-virsa-open="${entry.id}"]`,
        );
        if (btn) {
          btn.onclick = () => onSelectEntry(entry);
        }
      });
      marker.addTo(layer);
    }
  }, [pinnedEntries, uiLang, t.mapViewEntry, onSelectEntry]);

  return (
    <section aria-labelledby="map-heading" className="space-y-6">
      {/* Heading + Province selector */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[var(--virsa-border)] pb-5">
        <div>
          <h2
            id="map-heading"
            className="font-display text-3xl md:text-4xl font-semibold text-[var(--virsa-text)]"
          >
            {t.mapHeading}
          </h2>
          <p className="text-sm text-[var(--virsa-text-muted)] mt-1">
            {t.mapSub}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <label
            htmlFor="map-province-select"
            className="text-xs font-semibold uppercase tracking-wider text-[var(--virsa-text-muted)]"
          >
            {t.mapSelectProvince}
          </label>
          <select
            id="map-province-select"
            value={selectedProvince}
            onChange={(e) =>
              setSelectedProvince(e.target.value as 'All' | Province)
            }
            className="px-3.5 py-2 text-sm bg-[var(--virsa-surface)] border border-[var(--virsa-border)] rounded-xl text-[var(--virsa-text)] focus:outline-2 focus:outline-[var(--virsa-primary)]"
          >
            <option value="All">{t.allProvinces}</option>
            {PROVINCES.map((prov) => (
              <option key={prov} value={prov}>
                {translateProvince(prov, uiLang)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Category Filter Chips */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setSelectedCategory('All')}
          className={`px-3.5 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
            selectedCategory === 'All'
              ? 'bg-[var(--virsa-primary)] text-[var(--virsa-primary-fg)] border-transparent'
              : 'bg-[var(--virsa-surface)] text-[var(--virsa-text)] border-[var(--virsa-border)] hover:bg-[var(--virsa-surface-alt)]'
          }`}
        >
          {t.navAllCategories}
        </button>
        {MAIN_CATEGORIES.map((cat) => {
          const active = selectedCategory === cat;
          return (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                active
                  ? 'bg-[var(--virsa-primary)] text-[var(--virsa-primary-fg)] border-transparent'
                  : 'bg-[var(--virsa-surface)] text-[var(--virsa-text)] border-[var(--virsa-border)] hover:bg-[var(--virsa-surface-alt)]'
              }`}
            >
              {translateCategory(cat, uiLang)}
            </button>
          );
        })}
      </div>

      {/* Full-page Leaflet Map Container */}
      <div className="virsa-card virsa-map-container rounded-2xl overflow-hidden relative">
        <div
          ref={mapContainerRef}
          className="w-full h-[65vh] min-h-[420px] max-h-[720px] z-10"
        />
        {pinnedEntries.length === 0 && (
          <div className="absolute bottom-4 inset-x-4 z-20 mx-auto max-w-md virsa-card rounded-xl px-4 py-3 text-center text-xs text-[var(--virsa-text-muted)]">
            {t.mapNoPins}
          </div>
        )}
      </div>
    </section>
  );
}
