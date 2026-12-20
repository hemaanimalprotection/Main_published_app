import {
  AnimalReport,
  AnimalType,
  ProblemCategory,
  ReportStatus,
  SeverityLevel,
  SYRIAN_GOVERNORATES,
} from '../types';

/**
 * 3-Color Emergency Case Lifecycle (visual mapping only — DB statuses preserved).
 * - unassigned (RED): No association has accepted responsibility yet.
 * - accepted (BLUE): Association accepted responsibility; assistance/care still ongoing.
 *   (Includes medical treatment, shelter/foster, transport, recovery, finding a home.)
 * - resolved (GREEN): All outstanding requirements addressed (تم التكفل بالحالة).
 *   Remains visible on the active map/list for 30 days after resolvedAt, then archived.
 */
export type OperationalStatusKey = 'unassigned' | 'accepted' | 'resolved';

export interface OperationalStatusMeta {
  key: OperationalStatusKey;
  labelAr: string;
  shortLabelAr: string;
  color: string;
  bgSoft: string;
  textColor: string;
  borderColor: string;
  ringColor: string;
}

export const OPERATIONAL_STATUS_META: Record<OperationalStatusKey, OperationalStatusMeta> = {
  unassigned: {
    key: 'unassigned',
    labelAr: 'غير مستلمة',
    shortLabelAr: 'غير مستلمة',
    color: '#DC2626',
    bgSoft: '#FEF2F2',
    textColor: '#B91C1C',
    borderColor: '#FECACA',
    ringColor: '#991B1B',
  },
  accepted: {
    key: 'accepted',
    labelAr: 'تم الاستلام، قيد المتابعة',
    shortLabelAr: 'قيد المتابعة',
    color: '#2563EB',
    bgSoft: '#EFF6FF',
    textColor: '#1D4ED8',
    borderColor: '#BFDBFE',
    ringColor: '#1E40AF',
  },
  resolved: {
    key: 'resolved',
    labelAr: 'تم التكفل بالحالة',
    shortLabelAr: 'تم التكفل',
    color: '#16A34A',
    bgSoft: '#F0FDF4',
    textColor: '#15803D',
    borderColor: '#BBF7D0',
    ringColor: '#166534',
  },
};

const RESOLVED_STATUSES = new Set<ReportStatus>(['resolved', 'closed', 'duplicate', 'invalid']);
const ACCEPTED_STATUSES = new Set<ReportStatus>([
  'responsibility_accepted',
  'responder_on_way',
  'animal_located',
  'receiving_veterinary_care',
  'sheltered_or_fostered',
  'adoption_process',
]);

export function getOperationalStatusKey(report: AnimalReport): OperationalStatusKey {
  if (RESOLVED_STATUSES.has(report.status)) {
    return 'resolved';
  }
  if (ACCEPTED_STATUSES.has(report.status) || (report.isAssigned && Boolean(report.leadResponderId))) {
    return 'accepted';
  }
  return 'unassigned';
}

export function getOperationalStatusMeta(report: AnimalReport): OperationalStatusMeta {
  return OPERATIONAL_STATUS_META[getOperationalStatusKey(report)];
}

export interface ReportLifecycleBadge {
  key: OperationalStatusKey;
  labelAr: string;
  bgClass: string;
  textClass: string;
  borderClass: string;
}

export function getReportLifecycleBadge(report: AnimalReport): ReportLifecycleBadge {
  const key = getOperationalStatusKey(report);
  if (key === 'resolved') {
    return {
      key,
      labelAr: OPERATIONAL_STATUS_META.resolved.labelAr,
      bgClass: 'bg-emerald-50',
      textClass: 'text-emerald-800',
      borderClass: 'border-emerald-200',
    };
  }
  if (key === 'accepted') {
    return {
      key,
      labelAr: OPERATIONAL_STATUS_META.accepted.labelAr,
      bgClass: 'bg-blue-50',
      textClass: 'text-blue-800',
      borderClass: 'border-blue-200',
    };
  }
  return {
    key,
    labelAr: OPERATIONAL_STATUS_META.unassigned.labelAr,
    bgClass: 'bg-red-50',
    textClass: 'text-red-800',
    borderClass: 'border-red-200',
  };
}

export const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * Green (resolved) cases remain visible for 30 days after resolution, then auto-archive.
 * Red and blue cases NEVER auto-archive regardless of age.
 */
export function isReportArchived(report: AnimalReport, nowMs: number = Date.now()): boolean {
  if (report.archivedAt) return true;
  if (getOperationalStatusKey(report) !== 'resolved') return false;
  const resolvedRef = report.resolvedAt || report.updatedAt || report.createdAt;
  const ts = Date.parse(resolvedRef);
  if (!Number.isFinite(ts)) return false;
  return nowMs - ts > THIRTY_DAYS_MS;
}

export interface SeverityMeta {
  level: SeverityLevel;
  labelAr: string;
  rank: number;
  isCritical: boolean;
  isUrgent: boolean;
  textColor: string;
  symbol: string;
}

export function getSeverityMeta(severity: SeverityLevel): SeverityMeta {
  switch (severity) {
    case 'critical':
      return {
        level: severity,
        labelAr: 'حرجة',
        rank: 4,
        isCritical: true,
        isUrgent: true,
        textColor: '#B91C1C',
        symbol: '▲',
      };
    case 'urgent':
    case 'high':
      return {
        level: severity,
        labelAr: 'طارئة',
        rank: 3,
        isCritical: false,
        isUrgent: true,
        textColor: '#9A3412',
        symbol: '●',
      };
    case 'moderate':
    case 'medium':
      return {
        level: severity,
        labelAr: 'متوسطة',
        rank: 2,
        isCritical: false,
        isUrgent: false,
        textColor: '#92400E',
        symbol: '◆',
      };
    case 'low':
    default:
      return {
        level: severity,
        labelAr: 'منخفضة',
        rank: 1,
        isCritical: false,
        isUrgent: false,
        textColor: '#4B5563',
        symbol: '○',
      };
  }
}

export type OpsFilterMode =
  | 'all'
  | 'unassigned'
  | 'accepted'
  | 'participating'
  | 'resolved'
  | 'urgent';

export type OpsSortMode = 'recommended' | 'severity' | 'newest' | 'oldest' | 'proximity';

export const OPS_FILTER_OPTIONS: { value: OpsFilterMode; labelAr: string }[] = [
  { value: 'all', labelAr: 'جميع البلاغات النشطة' },
  { value: 'unassigned', labelAr: 'غير مستلمة' },
  { value: 'accepted', labelAr: 'تم الاستلام، قيد المتابعة' },
  { value: 'participating', labelAr: 'حالات أشارك فيها' },
  { value: 'resolved', labelAr: 'تم التكفل بالحالة' },
  { value: 'urgent', labelAr: 'الحالات الطارئة' },
];

export const OPS_SORT_OPTIONS: { value: OpsSortMode; labelAr: string }[] = [
  { value: 'recommended', labelAr: 'الأولوية المقترحة' },
  { value: 'severity', labelAr: 'حسب درجة الخطورة' },
  { value: 'newest', labelAr: 'الأحدث أولاً' },
  { value: 'oldest', labelAr: 'الأقدم أولاً' },
  { value: 'proximity', labelAr: 'الأقرب جغرافياً' },
];

export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Round private volunteer residential coordinates (~400m jitter grid)
 * so exact home addresses stay protected on the shared map.
 */
export function roundApproxCoord(coord: number, precision = 2): number {
  const factor = Math.pow(10, precision);
  return Math.round(coord * factor) / factor;
}

function getTimestamp(iso?: string): number {
  if (!iso) return 0;
  const ts = Date.parse(iso);
  return Number.isFinite(ts) ? ts : 0;
}

export function isResponderParticipating(
  report: AnimalReport,
  responderId?: string | null,
  userId?: string | null
): boolean {
  if (responderId && report.leadResponderId === responderId) return true;
  if (responderId && report.collaborators?.some((c) => c.responderId === responderId)) return true;
  if (userId && report.assignedVolunteerId === userId) return true;
  if (userId && report.publicUpdates?.some((u) => u.authorId === userId)) return true;
  return false;
}

export function filterAndSortReports(
  reports: AnimalReport[],
  filter: OpsFilterMode,
  sort: OpsSortMode,
  responderId?: string | null,
  userId?: string | null,
  referencePoint?: [number, number] | null
): AnimalReport[] {
  const nowMs = Date.now();

  const filtered = reports.filter((report) => {
    // Exclude automatically archived green cases (> 30 days after resolution)
    if (isReportArchived(report, nowMs)) return false;

    const statusKey = getOperationalStatusKey(report);
    const sevMeta = getSeverityMeta(report.severity);

    switch (filter) {
      case 'unassigned':
        return statusKey === 'unassigned';
      case 'accepted':
        return statusKey === 'accepted';
      case 'participating':
        return isResponderParticipating(report, responderId, userId);
      case 'resolved':
        return statusKey === 'resolved';
      case 'urgent':
        return statusKey !== 'resolved' && sevMeta.isUrgent;
      case 'all':
      default:
        return true;
    }
  });

  return [...filtered].sort((a, b) => {
    const timeA = getTimestamp(a.createdAt);
    const timeB = getTimestamp(b.createdAt);
    const sevA = getSeverityMeta(a.severity);
    const sevB = getSeverityMeta(b.severity);

    if (sort === 'newest') return timeB - timeA;
    if (sort === 'oldest') return timeA - timeB;
    if (sort === 'severity') {
      if (sevB.rank !== sevA.rank) return sevB.rank - sevA.rank;
      return timeB - timeA;
    }
    if (sort === 'proximity' && referencePoint) {
      const distA = hasValidCoordinates(a.lat, a.lng)
        ? haversineDistanceKm(referencePoint[0], referencePoint[1], a.lat, a.lng)
        : Number.POSITIVE_INFINITY;
      const distB = hasValidCoordinates(b.lat, b.lng)
        ? haversineDistanceKm(referencePoint[0], referencePoint[1], b.lat, b.lng)
        : Number.POSITIVE_INFINITY;
      if (distA !== distB) return distA - distB;
      return timeB - timeA;
    }

    // Default recommended order:
    // 1. Critical unassigned (Red)
    // 2. Other unassigned (Red) by severity
    // 3. Accepted / ongoing (Blue)
    // 4. Resolved within 30 days (Green)
    const getTier = (report: AnimalReport): number => {
      const sk = getOperationalStatusKey(report);
      const sev = getSeverityMeta(report.severity);
      if (sk === 'unassigned' && sev.isCritical) return 0;
      if (sk === 'unassigned') return 1;
      if (sk === 'accepted') return 2;
      return 3;
    };

    const tierA = getTier(a);
    const tierB = getTier(b);
    if (tierA !== tierB) return tierA - tierB;
    if (sevB.rank !== sevA.rank) return sevB.rank - sevA.rank;
    return timeB - timeA;
  });
}

const ANIMAL_TYPE_LABELS_AR: Record<AnimalType, string> = {
  cat: 'قطة',
  dog: 'كلب',
  bird: 'طائر',
  horse_donkey: 'خيل أو حمار',
  farm_animal: 'حيوان مزرعة',
  wildlife: 'حيوان بري',
  other: 'حيوان',
};

const PROBLEM_CATEGORY_LABELS_AR: Record<string, string> = {
  abuse_violence: 'تعرّض لعنف',
  violence: 'تعرّض لعنف',
  injured: 'مصاب',
  injury: 'مصاب',
  sick: 'مريض',
  sickness: 'مريض',
  abandoned: 'مهجور',
  abandonment: 'مهجور',
  homeless: 'بلا مأوى',
  homelessness: 'بلا مأوى',
  trapped: 'عالق',
  entrapment: 'عالق',
  road_accident: 'حادث صدم',
  poisoning: 'اشتباه تسمم',
  food_water: 'بحاجة غذاء وماء',
  mother_babies: 'أم وصغارها',
  shelter_needed: 'بحاجة إيواء',
  other_emergency: 'حالة طارئة',
};

export function getCompactReportTitle(
  report: Pick<AnimalReport, 'animalType' | 'problemCategory' | 'animalCount'>
): string {
  const animal = ANIMAL_TYPE_LABELS_AR[report.animalType] || 'حيوان';
  const issue = PROBLEM_CATEGORY_LABELS_AR[report.problemCategory as ProblemCategory] || 'بلاغ ميداني';
  const countPrefix = report.animalCount && report.animalCount > 1 ? `${report.animalCount} ` : '';
  return `${countPrefix}${animal} — ${issue}`;
}

export function getCompactLocation(
  report: Pick<AnimalReport, 'city' | 'neighborhood' | 'governorate'>
): string {
  const govObj = SYRIAN_GOVERNORATES.find((g) => g.id === report.governorate);
  const cityLabel = (report.city || '').trim() || govObj?.nameAr || '';
  const hoodLabel = (report.neighborhood || '').trim();
  if (cityLabel && hoodLabel && !cityLabel.includes(hoodLabel) && !hoodLabel.includes(cityLabel)) {
    return `${cityLabel} · ${hoodLabel}`;
  }
  return hoodLabel || cityLabel || 'الموقع غير محدد';
}

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface OpsRoomPersistedState {
  center?: [number, number];
  zoom?: number;
  selectedReportId?: string | null;
  filter?: OpsFilterMode;
  sort?: OpsSortMode;
  scrollTop?: number;
}

const OPS_STATE_STORAGE_KEY = 'hima_ops_room_state_v1';

export function loadOpsRoomState(): OpsRoomPersistedState {
  try {
    const raw = sessionStorage.getItem(OPS_STATE_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as OpsRoomPersistedState;
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed;
  } catch {
    return {};
  }
}

export function saveOpsRoomState(patch: OpsRoomPersistedState): void {
  try {
    const current = loadOpsRoomState();
    const next: OpsRoomPersistedState = { ...current, ...patch };
    sessionStorage.setItem(OPS_STATE_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota/privacy errors
  }
}

export function hasValidCoordinates(lat?: number | null, lng?: number | null): boolean {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    !(lat === 0 && lng === 0) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}
