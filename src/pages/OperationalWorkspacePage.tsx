import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SlidersHorizontal, MapPin, ChevronDown, Check, RotateCcw, Map as MapIcon, List } from 'lucide-react';
import { AnimalReport, PublicAssociationProfile, VolunteerProfile } from '../types';
import { useAuth } from '../context/AuthContext';
import { dataService } from '../services/dataService';
import { MapViewport, SyriaLeafletMap } from '../components/map/SyriaLeafletMap';
import { PublicVolunteerProfileModal } from '../components/modals/PublicVolunteerProfileModal';
import { PublicAssociationProfileModal } from '../components/modals/PublicAssociationProfileModal';
import { getSyriaCityOsmReference } from '../utils/syrianCitiesOsm';
import {
  filterAndSortReports,
  getCompactLocation,
  getCompactReportTitle,
  getOperationalStatusMeta,
  getSeverityMeta,
  hasValidCoordinates,
  isResponderParticipating,
  loadOpsRoomState,
  OPS_FILTER_OPTIONS,
  OPS_SORT_OPTIONS,
  OpsFilterMode,
  OpsSortMode,
  saveOpsRoomState,
} from '../utils/operationsRoom';

interface OperationalWorkspacePageProps {
  reports: AnimalReport[];
  onSelectReportId?: (id: string) => void;
  onNavigate?: (view: string, param?: string) => void;
}

export const OperationalWorkspacePage: React.FC<OperationalWorkspacePageProps> = ({
  reports,
  onSelectReportId,
}) => {
  const { user, responderProfile, volunteerProfile, canAccessOperationsRoom } = useAuth();
  const isAuthorizedResponder = canAccessOperationsRoom;

  // Restore saved Operations Room state across navigation to/from ReportDetailsPage
  const initialSavedState = useMemo(() => loadOpsRoomState(), []);

  const [filterMode, setFilterMode] = useState<OpsFilterMode>(
    initialSavedState.filter || 'all'
  );
  const [sortMode, setSortMode] = useState<OpsSortMode>(
    initialSavedState.sort || 'recommended'
  );
  const [selectedReportId, setSelectedReportId] = useState<string | null>(
    initialSavedState.selectedReportId ?? null
  );
  const [hoveredReportId, setHoveredReportId] = useState<string | null>(null);
  const [filterMenuOpen, setFilterMenuOpen] = useState(false);
  const [mobileView, setMobileView] = useState<'list' | 'map'>('list');
  const [volunteers, setVolunteers] = useState<VolunteerProfile[]>(() =>
    dataService.getAllVolunteers()
  );
  const [associations, setAssociations] = useState<PublicAssociationProfile[]>([]);
  const [activeVolunteer, setActiveVolunteer] = useState<VolunteerProfile | null>(null);
  const [activeAssociationId, setActiveAssociationId] = useState<string | null>(null);
  const [focusTarget, setFocusTarget] = useState<{
    lat: number;
    lng: number;
    zoom?: number;
    token: number;
  } | null>(null);

  const filterMenuRef = useRef<HTMLDivElement>(null);
  const listContainerRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<Map<string, HTMLElement>>(new Map());
  const scrollRestoredRef = useRef(false);
  const focusTokenRef = useRef(1);

  // Determine default OpenStreetMap city reference point for association/vet
  const responderCity = responderProfile?.citiesServed?.[0] || user?.city || '';
  const responderGovId = responderProfile?.governoratesServed?.[0] || user?.governorate || '';

  const responderOsmRef = useMemo(() => {
    return getSyriaCityOsmReference(
      responderCity || responderProfile?.name || '',
      responderGovId
    );
  }, [responderCity, responderGovId, responderProfile?.name]);

  const initialMapCenter = useMemo<[number, number]>(() => {
    if (
      initialSavedState.center &&
      hasValidCoordinates(initialSavedState.center[0], initialSavedState.center[1])
    ) {
      return initialSavedState.center;
    }
    return [responderOsmRef.lat, responderOsmRef.lng];
  }, [initialSavedState.center, responderOsmRef.lat, responderOsmRef.lng]);

  const initialMapZoom = useMemo<number>(() => {
    if (typeof initialSavedState.zoom === 'number' && Number.isFinite(initialSavedState.zoom)) {
      return initialSavedState.zoom;
    }
    return responderOsmRef.zoom || 13;
  }, [initialSavedState.zoom, responderOsmRef.zoom]);

  // Fetch real authorized volunteer locations & approved associations
  useEffect(() => {
    let cancelled = false;
    dataService
      .getVolunteers()
      .then((list) => {
        if (!cancelled) {
          setVolunteers(list);
        }
      })
      .catch(() => {});
    dataService
      .getPublicAssociationProfiles()
      .then((list) => {
        if (!cancelled) {
          setAssociations(list);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Close filter/sort popover on outside click or Escape
  useEffect(() => {
    if (!filterMenuOpen) return;

    const handlePointerDown = (e: MouseEvent) => {
      if (filterMenuRef.current && !filterMenuRef.current.contains(e.target as Node)) {
        setFilterMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setFilterMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [filterMenuOpen]);

  // Persist filter, sort, and selected report
  useEffect(() => {
    saveOpsRoomState({
      filter: filterMode,
      sort: sortMode,
      selectedReportId,
    });
  }, [filterMode, sortMode, selectedReportId]);

  const referencePoint = useMemo<{ lat: number; lng: number }>(() => {
    if (volunteerProfile && hasValidCoordinates(volunteerProfile.lat, volunteerProfile.lng)) {
      return { lat: volunteerProfile.lat!, lng: volunteerProfile.lng! };
    }
    return { lat: responderOsmRef.lat, lng: responderOsmRef.lng };
  }, [volunteerProfile, responderOsmRef.lat, responderOsmRef.lng]);

  // Filtered and sorted reports (drives BOTH sidebar list and map markers; excludes >30d archived green cases)
  const visibleReports = useMemo(() => {
    return filterAndSortReports(
      reports,
      filterMode,
      sortMode,
      responderProfile?.id,
      user?.id,
      referencePoint
    );
  }, [reports, filterMode, sortMode, responderProfile?.id, user?.id, referencePoint]);

  // Restore sidebar internal scroll position after initial list render
  useEffect(() => {
    if (scrollRestoredRef.current) return;
    if (!listContainerRef.current || visibleReports.length === 0) return;

    scrollRestoredRef.current = true;
    const savedTop = initialSavedState.scrollTop;
    if (typeof savedTop === 'number' && savedTop > 0) {
      requestAnimationFrame(() => {
        if (listContainerRef.current) {
          listContainerRef.current.scrollTop = savedTop;
        }
      });
    }
  }, [visibleReports.length, initialSavedState.scrollTop]);

  // Save internal scroll position (throttled via ref/timer)
  const scrollSaveTimerRef = useRef<number | null>(null);
  const handleListScroll = useCallback(() => {
    if (scrollSaveTimerRef.current !== null) {
      window.clearTimeout(scrollSaveTimerRef.current);
    }
    scrollSaveTimerRef.current = window.setTimeout(() => {
      if (listContainerRef.current) {
        saveOpsRoomState({ scrollTop: listContainerRef.current.scrollTop });
      }
    }, 150);
  }, []);

  useEffect(() => {
    return () => {
      if (scrollSaveTimerRef.current !== null) {
        window.clearTimeout(scrollSaveTimerRef.current);
      }
    };
  }, []);

  // Only pass volunteers with real valid coordinates
  const mappableVolunteers = useMemo(() => {
    return volunteers.filter((v) => hasValidCoordinates(v.lat, v.lng));
  }, [volunteers]);

  // Navigate to ReportDetailsPage while saving current scroll/state
  const handleViewDetails = useCallback(
    (reportId: string) => {
      if (listContainerRef.current) {
        saveOpsRoomState({
          selectedReportId: reportId,
          scrollTop: listContainerRef.current.scrollTop,
        });
      }
      onSelectReportId?.(reportId);
    },
    [onSelectReportId]
  );

  // Clicking a card centers map & opens popup
  const handleCardSelect = useCallback((report: AnimalReport) => {
    setSelectedReportId(report.id);
    if (hasValidCoordinates(report.lat, report.lng)) {
      focusTokenRef.current += 1;
      setFocusTarget({
        lat: report.lat,
        lng: report.lng,
        zoom: 14,
        token: focusTokenRef.current,
      });
    }
  }, []);

  // Clicking a marker selects card & scrolls INTERNAL sidebar container only
  const handleMapSelect = useCallback((report: AnimalReport, source?: 'map' | 'list') => {
    setSelectedReportId(report.id);
    if (source === 'map') {
      const cardEl = cardRefs.current.get(report.id);
      if (cardEl && listContainerRef.current) {
        cardEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }
  }, []);

  const handleViewportChange = useCallback((viewport: MapViewport) => {
    saveOpsRoomState({
      center: viewport.center,
      zoom: viewport.zoom,
    });
  }, []);

  // Authorized reporter name for popup ONLY (no phone, no private address)
  const getAuthorizedReporterName = useCallback(
    (report: AnimalReport): string | null => {
      if (!isAuthorizedResponder) return null;
      const participating = isResponderParticipating(report, responderProfile?.id);
      const rawName = (report.reporterContactName || report.reporterName || '').trim();
      if (!rawName) return null;
      if (participating || Boolean(report.reporterContactName)) {
        return rawName;
      }
      return null;
    },
    [isAuthorizedResponder, responderProfile?.id]
  );

  const activeFilterLabel =
    OPS_FILTER_OPTIONS.find((opt) => opt.value === filterMode)?.labelAr || 'جميع البلاغات';
  const activeSortLabel =
    OPS_SORT_OPTIONS.find((opt) => opt.value === sortMode)?.labelAr || 'الأولوية المقترحة';
  const isNonDefaultFilterOrSort = filterMode !== 'all' || sortMode !== 'recommended';

  const handleResetFilters = () => {
    setFilterMode('all');
    setSortMode('recommended');
  };

  return (
    /* Physical layout forced via dir="ltr": LEFT = Reports List, RIGHT = Interactive Map */
    <div className="h-full w-full min-h-0 flex flex-col overflow-hidden bg-[#FDFCF9]">
      {/* Mobile-only Map / List Switcher */}
      <div
        dir="rtl"
        className="md:hidden shrink-0 px-3 py-2 bg-white border-b border-[#E5E1D8] flex gap-1.5"
      >
        <button
          type="button"
          onClick={() => setMobileView('list')}
          className={`flex-1 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition ${
            mobileView === 'list'
              ? 'bg-[#5B4D3F] text-white'
              : 'bg-[#F5F2ED] text-[#5B4D3F]'
          }`}
        >
          <List className="w-3.5 h-3.5" />
          <span>القائمة ({visibleReports.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setMobileView('map')}
          className={`flex-1 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition ${
            mobileView === 'map'
              ? 'bg-[#5B4D3F] text-white'
              : 'bg-[#F5F2ED] text-[#5B4D3F]'
          }`}
        >
          <MapIcon className="w-3.5 h-3.5" />
          <span>الخريطة</span>
        </button>
      </div>

      <div
        dir="ltr"
        className="flex-1 min-h-0 flex overflow-hidden bg-[#FDFCF9]"
      >
        {/* PHYSICAL LEFT — REPORTS LIST SIDEBAR */}
        <aside
          dir="rtl"
          aria-label="قائمة البلاغات"
          className={`${
            mobileView === 'list' ? 'flex' : 'hidden'
          } md:flex w-full md:w-[320px] lg:w-[352px] xl:w-[384px] 2xl:w-[410px] shrink-0 h-full min-h-0 flex-col bg-white md:border-r md:border-[#E5E1D8]`}
        >
        {/* Pinned Sidebar Title Bar */}
        <div className="shrink-0 px-4 py-3 bg-[#F7F3EC] border-b border-[#E5E1D8] flex items-center justify-between gap-2">
          <h1 className="text-sm font-bold text-[#5B4D3F] whitespace-nowrap">
            قائمة البلاغات
          </h1>
          <span className="text-xs font-semibold text-[#7A7167] tabular-nums whitespace-nowrap">
            {visibleReports.length}
          </span>
        </div>

        {/* Pinned Compact Filter & Sort Bar */}
        <div
          ref={filterMenuRef}
          className="relative shrink-0 px-3 py-2.5 bg-white border-b border-[#E5E1D8]"
        >
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setFilterMenuOpen((prev) => !prev)}
              aria-expanded={filterMenuOpen}
              aria-haspopup="true"
              className={`flex-1 min-w-0 flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A373] ${
                isNonDefaultFilterOrSort || filterMenuOpen
                  ? 'border-[#D4A373] bg-[#FAF6F0] text-[#5B4D3F]'
                  : 'border-[#E5E1D8] bg-[#FDFCF9] text-[#5B4D3F] hover:bg-[#F5F2ED]'
              }`}
            >
              <span className="flex items-center gap-1.5 min-w-0">
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#7A7167] shrink-0" />
                <span className="truncate">
                  {isNonDefaultFilterOrSort ? activeFilterLabel : 'تصفية وترتيب'}
                </span>
              </span>
              <ChevronDown
                className={`w-3.5 h-3.5 text-[#7A7167] shrink-0 transition-transform duration-150 ${
                  filterMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {isNonDefaultFilterOrSort && (
              <button
                type="button"
                onClick={handleResetFilters}
                title="إعادة الضبط"
                aria-label="إعادة ضبط التصفية والترتيب"
                className="shrink-0 p-2 rounded-lg border border-[#E5E1D8] text-[#7A7167] hover:text-[#5B4D3F] hover:bg-[#F5F2ED] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A373]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Quiet active sort summary line */}
          {isNonDefaultFilterOrSort && (
            <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-[#7A7167] truncate">
              <span className="truncate">{activeSortLabel}</span>
            </div>
          )}

          {/* Compact Dropdown Panel */}
          {filterMenuOpen && (
            <div
              role="dialog"
              aria-label="خيارات التصفية والترتيب"
              className="absolute left-3 right-3 top-full mt-1 bg-white border border-[#E5E1D8] rounded-xl shadow-lg z-30 p-3 space-y-3"
            >
              {/* Filter options */}
              <div className="space-y-1">
                <p className="text-[11px] font-bold text-[#7A7167] px-1">التصفية</p>
                <div className="space-y-0.5">
                  {OPS_FILTER_OPTIONS.map((opt) => {
                    const active = filterMode === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setFilterMode(opt.value)}
                        className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs text-right transition-colors ${
                          active
                            ? 'bg-[#F7F3EC] text-[#5B4D3F] font-bold'
                            : 'text-[#2D2D2D] hover:bg-[#F5F2ED]'
                        }`}
                      >
                        <span>{opt.labelAr}</span>
                        {active && <Check className="w-3.5 h-3.5 text-[#5B4D3F] shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="border-t border-[#F0ECE4]" />

              {/* Sort options */}
              <div className="space-y-1">
                <p className="text-[11px] font-bold text-[#7A7167] px-1">الترتيب</p>
                <div className="space-y-0.5">
                  {OPS_SORT_OPTIONS.map((opt) => {
                    const active = sortMode === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setSortMode(opt.value)}
                        className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs text-right transition-colors ${
                          active
                            ? 'bg-[#F7F3EC] text-[#5B4D3F] font-bold'
                            : 'text-[#2D2D2D] hover:bg-[#F5F2ED]'
                        }`}
                      >
                        <span>{opt.labelAr}</span>
                        {active && <Check className="w-3.5 h-3.5 text-[#5B4D3F] shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-1 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="text-[11px] font-semibold text-[#7A7167] hover:text-[#5B4D3F] transition-colors"
                >
                  إعادة الضبط
                </button>
                <button
                  type="button"
                  onClick={() => setFilterMenuOpen(false)}
                  className="px-3 py-1.5 rounded-lg bg-[#5B4D3F] hover:bg-[#473C31] text-white text-xs font-bold transition-colors"
                >
                  تطبيق
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Internally Scrollable Reports List */}
        <div
          ref={listContainerRef}
          onScroll={handleListScroll}
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain divide-y divide-[#EFECE6]"
        >
          {visibleReports.length === 0 ? (
            <div className="h-full min-h-[200px] flex flex-col items-center justify-center px-6 py-10 text-center space-y-3">
              <p className="text-xs font-semibold text-[#5B4D3F]">
                لا توجد بلاغات مطابقة للخيارات المحددة.
              </p>
              {isNonDefaultFilterOrSort && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="px-3.5 py-2 rounded-lg border border-[#E5E1D8] bg-[#FDFCF9] hover:bg-[#F5F2ED] text-xs font-bold text-[#5B4D3F] transition-colors"
                >
                  عرض جميع البلاغات
                </button>
              )}
            </div>
          ) : (
            visibleReports.map((report) => {
              const statusMeta = getOperationalStatusMeta(report);
              const sevMeta = getSeverityMeta(report.severity);
              const isSelected = selectedReportId === report.id;
              const isHovered = hoveredReportId === report.id;
              const title = getCompactReportTitle(report);
              const location = getCompactLocation(report);

              return (
                <article
                  key={report.id}
                  ref={(el) => {
                    if (el) {
                      cardRefs.current.set(report.id, el);
                    } else {
                      cardRefs.current.delete(report.id);
                    }
                  }}
                  onClick={() => handleCardSelect(report)}
                  onMouseEnter={() => setHoveredReportId(report.id)}
                  onMouseLeave={() =>
                    setHoveredReportId((prev) => (prev === report.id ? null : prev))
                  }
                  className={`px-4 py-3 cursor-pointer transition-colors duration-150 ${
                    isSelected
                      ? 'bg-[#F7F3EC] ring-1 ring-inset ring-[#D4A373]'
                      : isHovered
                        ? 'bg-[#FAF8F4]'
                        : 'bg-white hover:bg-[#FAF8F4]'
                  }`}
                >
                  {/* Row 1: Reference number + 3-color operational status */}
                  <div className="flex items-center justify-between gap-2">
                    <span
                      dir="ltr"
                      className="font-mono text-[11px] font-bold text-[#5B4D3F] tabular-nums"
                    >
                      {report.referenceNumber}
                    </span>

                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold whitespace-nowrap shrink-0">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: statusMeta.color }}
                        aria-hidden="true"
                      />
                      <span style={{ color: statusMeta.textColor }}>
                        {statusMeta.shortLabelAr}
                      </span>
                    </span>
                  </div>

                  {/* Row 2: Compact animal/problem title + separate severity indicator */}
                  <div className="mt-1.5 flex items-baseline justify-between gap-2">
                    <h2 className="text-[13px] font-bold text-[#2D2D2D] truncate">
                      {title}
                    </h2>
                    <span
                      className="text-[11px] font-semibold whitespace-nowrap shrink-0"
                      style={{ color: sevMeta.textColor }}
                    >
                      <span aria-hidden="true" className="ml-0.5">
                        {sevMeta.symbol}
                      </span>
                      {sevMeta.labelAr}
                    </span>
                  </div>

                  {/* Row 3: Short location + single consistent action */}
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <span className="min-w-0 flex items-center gap-1 text-[11.5px] text-[#7A7167] truncate">
                      <MapPin className="w-3.5 h-3.5 text-[#A0988E] shrink-0" />
                      <span className="truncate">{location}</span>
                    </span>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleViewDetails(report.id);
                      }}
                      className="shrink-0 px-2.5 py-1.5 rounded-md border border-[#E5E1D8] bg-[#FDFCF9] hover:bg-[#5B4D3F] hover:text-white hover:border-[#5B4D3F] text-[11px] font-bold text-[#5B4D3F] transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4A373]"
                    >
                      عرض التفاصيل
                    </button>
                  </div>
                </article>
              );
            })
          )}
        </div>
      </aside>

      {/* PHYSICAL RIGHT — INTERACTIVE FULL-BLEED MAP */}
      <section
        aria-label="الخريطة العملياتية التفاعلية"
        className={`${
          mobileView === 'map' ? 'block' : 'hidden'
        } md:block flex-1 min-w-0 h-full relative bg-[#F5F2ED]`}
      >
        <SyriaLeafletMap
          reports={visibleReports}
          volunteers={mappableVolunteers}
          associations={associations}
          selectedReportId={selectedReportId}
          hoveredReportId={hoveredReportId}
          center={initialMapCenter}
          zoom={initialMapZoom}
          focusTarget={focusTarget}
          onSelectReport={handleMapSelect}
          onHoverReport={setHoveredReportId}
          onViewReportDetails={handleViewDetails}
          onSelectVolunteer={(vol) => setActiveVolunteer(vol)}
          onSelectAssociation={(assoc) => setActiveAssociationId(assoc.id)}
          onViewportChange={handleViewportChange}
          getAuthorizedReporterName={getAuthorizedReporterName}
          frameless
          showLegend
        />
      </section>
      </div>

      {/* Clickable Participant Modals */}
      <PublicVolunteerProfileModal
        volunteer={activeVolunteer}
        onClose={() => setActiveVolunteer(null)}
      />
      <PublicAssociationProfileModal
        responderId={activeAssociationId}
        onClose={() => setActiveAssociationId(null)}
      />
    </div>
  );
};
