import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { AnimalReport, PublicAssociationProfile, VolunteerProfile } from '../../types';
import {
  escapeHtml,
  getCompactLocation,
  getCompactReportTitle,
  getOperationalStatusMeta,
  getSeverityMeta,
  hasValidCoordinates,
  roundApproxCoord,
} from '../../utils/operationsRoom';
import { getSyriaCityOsmReference } from '../../utils/syrianCitiesOsm';

export interface MapViewport {
  center: [number, number];
  zoom: number;
}

interface SyriaLeafletMapProps {
  reports: AnimalReport[];
  volunteers?: VolunteerProfile[];
  associations?: PublicAssociationProfile[];
  selectedReportId?: string | null;
  hoveredReportId?: string | null;
  /** External center/zoom applied once on mount or when explicitly changed by caller */
  center?: [number, number];
  zoom?: number;
  /** Optional explicit focus trigger (e.g. clicking a report card or resetting view) */
  focusTarget?: { lat: number; lng: number; zoom?: number; token: number } | null;
  onSelectReport?: (report: AnimalReport, source?: 'map' | 'list') => void;
  onHoverReport?: (reportId: string | null) => void;
  onViewReportDetails?: (reportId: string) => void;
  onSelectVolunteer?: (volunteer: VolunteerProfile) => void;
  onSelectAssociation?: (assoc: PublicAssociationProfile) => void;
  onViewportChange?: (viewport: MapViewport) => void;
  /** Return authorized reporter display name or null to omit it from popup */
  getAuthorizedReporterName?: (report: AnimalReport) => string | null;
  height?: string;
  frameless?: boolean;
  showLegend?: boolean;
  isOperational?: boolean;
}

const REFERENCE_LABEL_MIN_ZOOM = 13;

function buildReportPinIcon(
  report: AnimalReport,
  isSelected: boolean,
  isHovered: boolean,
  showLabel: boolean
): L.DivIcon {
  const statusMeta = getOperationalStatusMeta(report);
  const sevMeta = getSeverityMeta(report.severity);
  const isCriticalUnassigned = statusMeta.key === 'unassigned' && sevMeta.isCritical;
  const active = isSelected || isHovered;

  const pinSize = active ? 30 : 24;
  const strokeColor = isSelected ? '#1C1917' : '#FFFFFF';
  const strokeWidth = isSelected ? 2.5 : 2;
  const refLabel = escapeHtml(report.referenceNumber || '');

  const labelHtml =
    showLabel && refLabel
      ? `<div class="hema-pin-label ${active ? 'hema-pin-label--active' : ''}" dir="ltr">${refLabel}</div>`
      : '';

  const criticalRingHtml = isCriticalUnassigned
    ? `<span class="hema-pin-critical-ring" style="border-color:${statusMeta.color};"></span>`
    : '';

  const criticalBadgeHtml = isCriticalUnassigned
    ? `<span class="hema-pin-critical-dot" title="حرج">!</span>`
    : '';

  const svgPin = `
    <svg width="${pinSize}" height="${Math.round(pinSize * 1.25)}" viewBox="0 0 24 30" fill="none" xmlns="http://www.w3.org/2000/svg" style="display:block;filter:drop-shadow(0 2px 4px rgba(28,25,23,0.28));">
      <path d="M12 1C6.477 1 2 5.477 2 11c0 7.25 10 17.5 10 17.5S22 18.25 22 11c0-5.523-4.477-10-10-10z" fill="${statusMeta.color}" stroke="${strokeColor}" stroke-width="${strokeWidth}"/>
      <circle cx="12" cy="11" r="4.2" fill="#FFFFFF"/>
    </svg>
  `;

  return L.divIcon({
    className: 'hema-custom-pin',
    html: `
      <div class="hema-pin-wrap ${active ? 'hema-pin-wrap--active' : ''}">
        ${labelHtml}
        <div class="hema-pin-body" style="width:${pinSize}px;height:${Math.round(pinSize * 1.25)}px;">
          ${criticalRingHtml}
          ${svgPin}
          ${criticalBadgeHtml}
        </div>
      </div>
    `,
    iconSize: [pinSize, Math.round(pinSize * 1.25)],
    iconAnchor: [pinSize / 2, Math.round(pinSize * 1.25)],
    popupAnchor: [0, -Math.round(pinSize * 1.15)],
  });
}

function buildVolunteerIcon(): L.DivIcon {
  return L.divIcon({
    className: 'hema-volunteer-marker',
    html: `<div class="hema-volunteer-dot" aria-label="متطوع"></div>`,
    iconSize: [16, 16],
    iconAnchor: [8, 8],
    tooltipAnchor: [0, -9],
  });
}

function buildAssociationIcon(): L.DivIcon {
  return L.divIcon({
    className: 'hema-assoc-marker',
    html: `<div style="width:20px;height:20px;border-radius:5px;background:#5B4D3F;border:2px solid #FFFFFF;box-shadow:0 2px 6px rgba(28,25,23,0.3);display:flex;align-items:center;justify-content:center;color:#FFFFFF;font-size:10px;font-weight:800;" aria-label="جمعية">ج</div>`,
    iconSize: [20, 20],
    iconAnchor: [10, 10],
    tooltipAnchor: [0, -10],
  });
}

function buildPopupHtml(
  report: AnimalReport,
  reporterName: string | null
): string {
  const statusMeta = getOperationalStatusMeta(report);
  const sevMeta = getSeverityMeta(report.severity);
  const ref = escapeHtml(report.referenceNumber || '');
  const title = escapeHtml(getCompactReportTitle(report));
  const location = escapeHtml(getCompactLocation(report));
  const safeId = escapeHtml(report.id);

  const reporterRow = reporterName
    ? `<div class="hema-popup-row"><span class="hema-popup-label">المبلّغ:</span> <span class="hema-popup-val">${escapeHtml(reporterName)}</span></div>`
    : '';

  return `
    <div class="hema-popup" dir="rtl">
      <div class="hema-popup-head">
        <span class="hema-popup-ref" dir="ltr">${ref}</span>
        <span class="hema-popup-sev" style="color:${sevMeta.textColor};">
          <span aria-hidden="true">${sevMeta.symbol}</span>
          ${escapeHtml(sevMeta.labelAr)}
        </span>
      </div>
      <div class="hema-popup-title">${title}</div>
      <div class="hema-popup-row">
        <span class="hema-popup-label">الموقع:</span>
        <span class="hema-popup-val">${location}</span>
      </div>
      ${reporterRow}
      <div class="hema-popup-status">
        <span class="hema-popup-dot" style="background-color:${statusMeta.color};"></span>
        <span style="color:${statusMeta.textColor};font-weight:700;">${escapeHtml(statusMeta.labelAr)}</span>
      </div>
      <button type="button" class="hema-popup-btn" data-hema-details-id="${safeId}">
        عرض التفاصيل
      </button>
    </div>
  `;
}

export const SyriaLeafletMap: React.FC<SyriaLeafletMapProps> = ({
  reports,
  volunteers = [],
  associations = [],
  selectedReportId = null,
  hoveredReportId = null,
  center = [33.5138, 36.2765],
  zoom = 12,
  focusTarget = null,
  onSelectReport,
  onHoverReport,
  onViewReportDetails,
  onSelectVolunteer,
  onSelectAssociation,
  onViewportChange,
  getAuthorizedReporterName,
  height = '100%',
  frameless = false,
  showLegend = true,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const reportMarkersRef = useRef<Map<string, L.Marker>>(new Map());
  const popupContentRef = useRef<Map<string, string>>(new Map());
  const reportsLayerRef = useRef<L.LayerGroup | null>(null);
  const volunteersLayerRef = useRef<L.LayerGroup | null>(null);
  const associationsLayerRef = useRef<L.LayerGroup | null>(null);
  const hoveredFromMapRef = useRef<string | null>(null);
  const isInitialMountRef = useRef<boolean>(true);
  const prevExternalCenterKeyRef = useRef<string>('');
  const lastFocusTokenRef = useRef<number | null>(null);

  const [currentZoom, setCurrentZoom] = useState<number>(zoom);

  // Keep latest callbacks/values in refs so Leaflet event listeners never go stale
  const callbacksRef = useRef({
    onSelectReport,
    onHoverReport,
    onViewReportDetails,
    onSelectVolunteer,
    onSelectAssociation,
    onViewportChange,
    getAuthorizedReporterName,
  });
  callbacksRef.current = {
    onSelectReport,
    onHoverReport,
    onViewReportDetails,
    onSelectVolunteer,
    onSelectAssociation,
    onViewportChange,
    getAuthorizedReporterName,
  };

  const selectionStateRef = useRef({
    selectedReportId,
    hoveredReportId,
    currentZoom,
  });
  selectionStateRef.current = { selectedReportId, hoveredReportId, currentZoom };

  const reportsByIdRef = useRef<Map<string, AnimalReport>>(new Map());

  // 1. Initialize Leaflet Map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const initialCenter: [number, number] = hasValidCoordinates(center[0], center[1])
      ? [center[0], center[1]]
      : [33.5138, 36.2765];

    const map = L.map(containerRef.current, {
      center: initialCenter,
      zoom,
      zoomControl: false,
      attributionControl: false,
    });

    L.control.zoom({ position: 'topright' }).addTo(map);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      minZoom: 6,
    }).addTo(map);

    L.control
      .attribution({
        position: 'bottomleft',
        prefix: '© OpenStreetMap contributors | حِمى',
      })
      .addTo(map);

    const volunteersLayer = L.layerGroup().addTo(map);
    const associationsLayer = L.layerGroup().addTo(map);
    const reportsLayer = L.layerGroup().addTo(map);

    volunteersLayerRef.current = volunteersLayer;
    associationsLayerRef.current = associationsLayer;
    reportsLayerRef.current = reportsLayer;
    mapRef.current = map;
    prevExternalCenterKeyRef.current = `${initialCenter[0].toFixed(4)}_${initialCenter[1].toFixed(4)}_${zoom}`;

    const emitViewport = () => {
      const z = map.getZoom();
      setCurrentZoom(z);
      if (isInitialMountRef.current) {
        isInitialMountRef.current = false;
        return;
      }
      const c = map.getCenter();
      callbacksRef.current.onViewportChange?.({
        center: [c.lat, c.lng],
        zoom: z,
      });
    };

    map.on('moveend', emitViewport);
    map.on('zoomend', () => setCurrentZoom(map.getZoom()));

    // Observe container resize so map fills workspace smoothly without clipping
    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            if (mapRef.current) {
              mapRef.current.invalidateSize({ animate: false });
            }
          })
        : null;

    if (resizeObserver && containerRef.current) {
      resizeObserver.observe(containerRef.current);
    }

    const handleWindowResize = () => {
      mapRef.current?.invalidateSize({ animate: false });
    };
    window.addEventListener('resize', handleWindowResize);

    // Delegate clicks on popup "عرض التفاصيل" buttons so content updates never drop handlers
    const containerEl = containerRef.current;
    const handleDelegatedPopupClick = (ev: MouseEvent) => {
      const target = ev.target as HTMLElement | null;
      const btn = target?.closest?.('[data-hema-details-id]') as HTMLElement | null;
      if (!btn) return;
      const id = btn.getAttribute('data-hema-details-id');
      if (!id) return;
      ev.preventDefault();
      ev.stopPropagation();
      callbacksRef.current.onViewReportDetails?.(id);
    };
    containerEl.addEventListener('click', handleDelegatedPopupClick, true);

    // Ensure proper tile sizing after initial paint
    const rafId = requestAnimationFrame(() => {
      map.invalidateSize({ animate: false });
    });

    return () => {
      cancelAnimationFrame(rafId);
      containerEl.removeEventListener('click', handleDelegatedPopupClick, true);
      window.removeEventListener('resize', handleWindowResize);
      resizeObserver?.disconnect();
      reportMarkersRef.current.clear();
      popupContentRef.current.clear();
      map.remove();
      mapRef.current = null;
      reportsLayerRef.current = null;
      volunteersLayerRef.current = null;
      associationsLayerRef.current = null;
    };
  }, []);

  // 2. React to external initial center/zoom updates (e.g. responder profile loads)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !hasValidCoordinates(center[0], center[1])) return;
    const key = `${center[0].toFixed(4)}_${center[1].toFixed(4)}_${zoom}`;
    if (key !== prevExternalCenterKeyRef.current) {
      prevExternalCenterKeyRef.current = key;
      map.setView(center, zoom, { animate: false });
      map.invalidateSize({ animate: false });
    }
  }, [center[0], center[1], zoom]);

  // 3. Explicit focus target (e.g., clicking a report card centers map & opens popup)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusTarget || focusTarget.token === lastFocusTokenRef.current) return;
    lastFocusTokenRef.current = focusTarget.token;

    if (!hasValidCoordinates(focusTarget.lat, focusTarget.lng)) return;
    const targetZoom = Math.max(map.getZoom(), focusTarget.zoom ?? 14);
    map.setView([focusTarget.lat, focusTarget.lng], targetZoom, {
      animate: true,
      duration: 0.35,
    });
  }, [focusTarget]);

  // 4. Sync report markers incrementally (no full clearLayers flicker)
  useEffect(() => {
    const map = mapRef.current;
    const layer = reportsLayerRef.current;
    if (!map || !layer) return;

    const existingMarkers = reportMarkersRef.current;
    const activeIds = new Set<string>();
    const nextMap = new Map<string, AnimalReport>();

    reports.forEach((report) => {
      if (!hasValidCoordinates(report.lat, report.lng)) return;
      activeIds.add(report.id);
      nextMap.set(report.id, report);

      const isSelected = selectedReportId === report.id;
      const isHovered = hoveredReportId === report.id;
      const showLabel = currentZoom >= REFERENCE_LABEL_MIN_ZOOM || isSelected || isHovered;
      const reporterName = callbacksRef.current.getAuthorizedReporterName?.(report) ?? null;
      const popupHtml = buildPopupHtml(report, reporterName);
      const icon = buildReportPinIcon(report, isSelected, isHovered, showLabel);
      const zOffset = isSelected ? 1200 : isHovered ? 1000 : getOperationalStatusMeta(report).key === 'unassigned' ? 400 : 200;

      const existing = existingMarkers.get(report.id);
      if (existing) {
        const curLatLng = existing.getLatLng();
        if (
          Math.abs(curLatLng.lat - report.lat) > 1e-6 ||
          Math.abs(curLatLng.lng - report.lng) > 1e-6
        ) {
          existing.setLatLng([report.lat, report.lng]);
        }
        existing.setIcon(icon);
        existing.setZIndexOffset(zOffset);
        if (popupContentRef.current.get(report.id) !== popupHtml) {
          const popup = existing.getPopup();
          if (popup) {
            popup.setContent(popupHtml);
          }
          popupContentRef.current.set(report.id, popupHtml);
        }
        return;
      }

      const marker = L.marker([report.lat, report.lng], {
        icon,
        zIndexOffset: zOffset,
      });

      marker.bindPopup(popupHtml, {
        closeButton: true,
        autoPan: true,
        autoPanPadding: [32, 32],
        maxWidth: 260,
        minWidth: 220,
      });
      popupContentRef.current.set(report.id, popupHtml);

      marker.on('mouseover', () => {
        hoveredFromMapRef.current = report.id;
        callbacksRef.current.onHoverReport?.(report.id);
        if (selectionStateRef.current.selectedReportId !== report.id) {
          marker.openPopup();
        }
      });

      marker.on('mouseout', () => {
        if (hoveredFromMapRef.current === report.id) {
          hoveredFromMapRef.current = null;
          callbacksRef.current.onHoverReport?.(null);
        }
      });

      marker.on('click', () => {
        const freshReport = reportsByIdRef.current.get(report.id) || report;
        callbacksRef.current.onSelectReport?.(freshReport, 'map');
        marker.openPopup();
      });

      marker.addTo(layer);
      existingMarkers.set(report.id, marker);
    });

    // Remove markers no longer in filtered list
    existingMarkers.forEach((marker, id) => {
      if (!activeIds.has(id)) {
        layer.removeLayer(marker);
        existingMarkers.delete(id);
        popupContentRef.current.delete(id);
      }
    });

    reportsByIdRef.current = nextMap;
  }, [reports, selectedReportId, hoveredReportId, currentZoom]);

  // 5. Open popup when selectedReportId changes & gently pan on list hover if outside bounds
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (selectedReportId) {
      const marker = reportMarkersRef.current.get(selectedReportId);
      if (marker && !marker.isPopupOpen()) {
        marker.openPopup();
      }
    }
  }, [selectedReportId, reports]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !hoveredReportId) return;
    // Do not pan if hover originated on the map itself (prevents feedback loop)
    if (hoveredFromMapRef.current === hoveredReportId) return;

    const report = reportsByIdRef.current.get(hoveredReportId);
    if (!report || !hasValidCoordinates(report.lat, report.lng)) return;

    const bounds = map.getBounds();
    const target = L.latLng(report.lat, report.lng);
    if (!bounds.contains(target)) {
      map.panTo(target, { animate: true, duration: 0.3 });
    }
  }, [hoveredReportId]);

  // 6. Sync real authorized volunteer markers (hollow circles at privacy-rounded coords)
  useEffect(() => {
    const layer = volunteersLayerRef.current;
    if (!layer) return;

    layer.clearLayers();
    const icon = buildVolunteerIcon();

    volunteers.forEach((vol) => {
      if (!hasValidCoordinates(vol.lat, vol.lng)) return;
      const approxLat = roundApproxCoord(vol.lat!);
      const approxLng = roundApproxCoord(vol.lng!);
      const marker = L.marker([approxLat, approxLng], {
        icon,
        zIndexOffset: -100,
        interactive: true,
      });

      const city = escapeHtml(vol.city || vol.neighborhood || '');
      const name = escapeHtml(vol.fullName || 'متطوع');
      const vetBadge = vol.isVeterinarian ? ' · طبيب بيطري متطوع' : '';
      marker.bindTooltip(
        `<div dir="rtl" style="font-size:11px;font-family:inherit;text-align:right;">
          <strong>${name}</strong>${vetBadge}${city ? ` · ${city}` : ''}
        </div>`,
        { direction: 'top', offset: [0, -6], opacity: 0.96 }
      );
      marker.on('click', () => {
        callbacksRef.current.onSelectVolunteer?.(vol);
      });

      marker.addTo(layer);
    });
  }, [volunteers]);

  // 7. Sync approved association markers (distinct square markers at city reference point)
  useEffect(() => {
    const layer = associationsLayerRef.current;
    if (!layer) return;

    layer.clearLayers();
    const icon = buildAssociationIcon();

    associations.forEach((assoc) => {
      const city = assoc.citiesServed?.[0] || '';
      const gov = assoc.governoratesServed?.[0] || '';
      const ref = getSyriaCityOsmReference(city || assoc.name, gov);
      if (!hasValidCoordinates(ref.lat, ref.lng)) return;

      const marker = L.marker([ref.lat, ref.lng], {
        icon,
        zIndexOffset: 50,
        interactive: true,
      });

      const safeName = escapeHtml(assoc.name || 'جمعية معتمدة');
      const safeCity = escapeHtml(city || '');
      marker.bindTooltip(
        `<div dir="rtl" style="font-size:11px;font-family:inherit;text-align:right;">
          <strong>${safeName}</strong>${safeCity ? ` · ${safeCity}` : ''}
        </div>`,
        { direction: 'top', offset: [0, -8], opacity: 0.96 }
      );
      marker.on('click', () => {
        callbacksRef.current.onSelectAssociation?.(assoc);
      });

      marker.addTo(layer);
    });
  }, [associations]);

  const wrapperClass = frameless
    ? 'relative w-full h-full overflow-hidden bg-[#F5F2ED]'
    : 'relative w-full rounded-xl overflow-hidden border border-[#E5E1D8] bg-[#F5F2ED]';

  return (
    <div className={wrapperClass} style={frameless ? undefined : { height }}>
      <div ref={containerRef} className="w-full h-full" />

      {/* Compact Corner Legend — دليل الخريطة (3-Color Lifecycle + Participants) */}
      {showLegend && (
        <aside
          dir="rtl"
          aria-label="دليل الخريطة"
          className="absolute bottom-3 right-3 z-[400] bg-white/95 border border-[#E5E1D8] rounded-lg px-3 py-2 shadow-sm text-[11px] text-[#2D2D2D] space-y-1.5 pointer-events-auto"
        >
          <div className="font-bold text-[#5B4D3F] pb-1 border-b border-[#F5F2ED]">
            دليل الخريطة
          </div>
          <div className="flex items-center gap-2 whitespace-nowrap">
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: '#DC2626' }}
              aria-hidden="true"
            />
            <span>غير مستلمة</span>
          </div>
          <div className="flex items-center gap-2 whitespace-nowrap">
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: '#2563EB' }}
              aria-hidden="true"
            />
            <span>تم الاستلام، قيد المتابعة</span>
          </div>
          <div className="flex items-center gap-2 whitespace-nowrap">
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: '#16A34A' }}
              aria-hidden="true"
            />
            <span>تم التكفل بالحالة</span>
          </div>
          <div className="flex items-center gap-2 whitespace-nowrap">
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0 border-2 border-[#5B4D3F] bg-transparent"
              aria-hidden="true"
            />
            <span>متطوع</span>
          </div>
          <div className="flex items-center gap-2 whitespace-nowrap">
            <span
              className="w-3 h-3 rounded-sm shrink-0 bg-[#5B4D3F] text-white text-[8px] font-bold flex items-center justify-center"
              aria-hidden="true"
            >
              ج
            </span>
            <span>جمعية</span>
          </div>
        </aside>
      )}
    </div>
  );
};
