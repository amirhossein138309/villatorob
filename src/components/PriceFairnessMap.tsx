"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  ArrowLeft,
  Compass,
  ExternalLink,
  MapPin,
  Star,
  TrendingDown,
  X,
} from "lucide-react";
import {
  formatShortToman,
  formatToman,
  PLATFORM_META,
  toPersianDigits,
} from "@/lib/persian";
import type { RankedPropertyResult, SpatialSavingTip } from "@/lib/types";

interface PriceFairnessMapProps {
  items: RankedPropertyResult[];
  guests: number;
  spatialSavingTip: SpatialSavingTip | null;
  onJumpToHub?: (hubSlug: string) => void;
  onSelectProperty: (item: RankedPropertyResult) => void;
}

export function PriceFairnessMap({
  items,
  guests,
  spatialSavingTip,
  onJumpToHub,
  onSelectProperty,
}: PriceFairnessMapProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);

  const geoItems = useMemo(
    () =>
      items.filter(
        (it) =>
          typeof it.cluster.lat === "number" &&
          typeof it.cluster.lng === "number" &&
          Math.abs(it.cluster.lat) > 1 &&
          Math.abs(it.cluster.lng) > 1
      ),
    [items]
  );

  const [activeId, setActiveId] = useState<string | null>(geoItems[0]?.cluster.clusterId ?? null);

  useEffect(() => {
    setActiveId(geoItems[0]?.cluster.clusterId ?? null);
  }, [geoItems]);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [35.95, 50.83],
      zoom: 11,
      zoomControl: true,
      scrollWheelZoom: true,
    });

    // Standard keyless OpenStreetMap tiles with full Persian Iranian city/road labels
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 18,
    }).addTo(map);

    markersLayerRef.current = L.layerGroup().addTo(map);
    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      markersLayerRef.current = null;
    };
  }, []);

  // Update markers & fit bounds whenever results or active selection changes
  useEffect(() => {
    const map = mapInstanceRef.current;
    const layer = markersLayerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    if (geoItems.length === 0) return;

    const bounds = L.latLngBounds([]);

    geoItems.forEach((item) => {
      const lat = item.cluster.lat!;
      const lng = item.cluster.lng!;
      bounds.extend([lat, lng]);

      const fairnessClass =
        item.priceFairness === "bargain"
          ? "pin-bargain"
          : item.priceFairness === "premium" || item.priceFairness === "suspicious"
            ? "pin-premium"
            : "pin-fair";

      const isActive = item.cluster.clusterId === activeId;
      const shortLabel = formatShortToman(item.bestOfferPrice.trueTotalToman).replace(" میلیون", "م");

      const icon = L.divIcon({
        className: "vt-map-pin-wrap",
        html: `<div class="vt-price-pill ${fairnessClass} ${isActive ? "is-active" : ""}">${shortLabel}</div>`,
        iconSize: [72, 28],
        iconAnchor: [36, 14],
      });

      const marker = L.marker([lat, lng], {
        icon,
        zIndexOffset: isActive ? 1000 : item.rank <= 3 ? 400 : 100,
      });

      marker.on("click", () => {
        setActiveId(item.cluster.clusterId);
      });

      marker.addTo(layer);
    });

    if (bounds.isValid()) {
      map.fitBounds(bounds, { padding: [46, 46], maxZoom: 13 });
    }
  }, [geoItems, activeId]);

  const activeItem = geoItems.find((x) => x.cluster.clusterId === activeId) || null;

  return (
    <div className="space-y-3">
      {/* Spatial Savings Insight Banner + Legend */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-2xs dark:border-slate-800 dark:bg-[#131924]">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="inline-flex items-center gap-1.5 font-extrabold text-slate-900 dark:text-white">
            <Compass className="h-4 w-4 text-torob-red" />
            نقشه شکار قیمت ({toPersianDigits(geoItems.length)} اقامتگاه دارای مختصات)
          </span>
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
            <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
              <span className="h-2.5 w-2.5 rounded-full bg-[#0f9d58]" />
              شکار (زیر میانگین)
            </span>
            <span className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300">
              <span className="h-2.5 w-2.5 rounded-full border border-slate-400 bg-white dark:bg-slate-800" />
              منصفانه
            </span>
            <span className="inline-flex items-center gap-1 text-torob-red dark:text-rose-400">
              <span className="h-2.5 w-2.5 rounded-full bg-[#d73948]" />
              گران‌تر / جهش بالا
            </span>
          </div>
        </div>

        {spatialSavingTip && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl bg-emerald-50 px-3 py-1.5 text-[11px] text-emerald-950 ring-1 ring-emerald-200/70 dark:bg-emerald-950/50 dark:text-emerald-200 dark:ring-emerald-800/70">
            <TrendingDown className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
            <span className="font-semibold">{spatialSavingTip.messageFa}</span>
            {onJumpToHub && (
              <button
                type="button"
                onClick={() => onJumpToHub(spatialSavingTip.toHubSlug)}
                className="inline-flex items-center gap-0.5 rounded-full bg-emerald-600 px-2.5 py-0.5 font-extrabold text-white hover:bg-emerald-700 transition-colors"
              >
                مشاهده {spatialSavingTip.toHubFa}
                <ArrowLeft className="h-3 w-3" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Map Canvas + Floating Preview Card */}
      <div className="relative h-[540px] w-full overflow-hidden rounded-[24px] border border-slate-200 bg-slate-100 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div ref={mapContainerRef} className="h-full w-full z-0" />

        {geoItems.length === 0 && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/80 text-xs font-bold text-slate-600 dark:bg-slate-950/80 dark:text-slate-300">
            مختصات جغرافیایی برای نتایج این فیلتر ثبت نشده است.
          </div>
        )}

        {/* Floating Interactive Villa Card */}
        {activeItem && (
          <div className="animate-fade-up absolute bottom-4 inset-x-4 z-[500] mx-auto max-w-xl rounded-2xl border border-slate-200/90 bg-white/95 p-3.5 shadow-2xl backdrop-blur-md dark:border-slate-700 dark:bg-[#131924]/95">
            <div className="flex gap-3">
              {activeItem.cluster.images[0] && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={activeItem.cluster.images[0]}
                  alt={activeItem.cluster.canonicalTitle}
                  className="h-24 w-28 shrink-0 rounded-xl object-cover border border-slate-200 dark:border-slate-700"
                />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-full bg-torob-red px-2 py-0.5 text-[10px] font-extrabold text-white">
                      رتبه #{toPersianDigits(activeItem.rank)}
                    </span>
                    <span
                      className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                      style={{
                        backgroundColor: PLATFORM_META[activeItem.bestOfferPrice.platform].bg,
                        color: PLATFORM_META[activeItem.bestOfferPrice.platform].color,
                      }}
                    >
                      {PLATFORM_META[activeItem.bestOfferPrice.platform].nameFa}
                    </span>
                    <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-slate-700 dark:text-slate-200">
                      <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                      {toPersianDigits(activeItem.cluster.rating)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveId(null)}
                    aria-label="بستن پیش‌نمایش"
                    className="rounded-full p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <h3 className="mt-1 truncate text-xs sm:text-sm font-extrabold text-slate-900 dark:text-white">
                  {activeItem.cluster.canonicalTitle}
                </h3>
                <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                  <MapPin className="h-3 w-3 text-torob-red" />
                  {activeItem.cluster.cityFa} •{" "}
                  {activeItem.priceDeltaVsMedianPercent <= 0
                    ? `${toPersianDigits(Math.abs(activeItem.priceDeltaVsMedianPercent))}٪ زیر میانگین شهر`
                    : `${toPersianDigits(activeItem.priceDeltaVsMedianPercent)}٪ بالای میانگین`}
                </p>

                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="tabular-nums">
                    <span className="text-sm font-extrabold text-torob-red dark:text-rose-400">
                      {formatToman(activeItem.bestOfferPrice.trueTotalToman)}
                    </span>
                    <span className="ms-2 text-[11px] text-slate-500 dark:text-slate-400">
                      (دُنگ {toPersianDigits(guests)} نفر: <strong className="dark:text-slate-200">{formatShortToman(activeItem.perPersonToman)}</strong>)
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onSelectProperty(activeItem)}
                      className="rounded-xl bg-slate-900 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-torob-red transition-colors dark:bg-white dark:text-slate-950 dark:hover:bg-torob-red dark:hover:text-white"
                    >
                      جزئیات و مقایسه
                    </button>
                    <a
                      href={activeItem.bestOfferPrice.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-0.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      لینک
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
