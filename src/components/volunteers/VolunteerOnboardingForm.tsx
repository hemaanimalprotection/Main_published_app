import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import {
  SYRIAN_GOVERNORATES,
  VET_CAPABILITY_LABELS_AR,
  VetCapability,
  VolunteerProfile,
  VolunteerRole,
} from '../../types';
import { getSyriaCityOsmReference } from '../../utils/syrianCitiesOsm';
import { MapPin, Check, Stethoscope, Car, Home, Clock, Search } from 'lucide-react';

export interface VolunteerOnboardingValues {
  governorate: string;
  city: string;
  neighborhood: string;
  lat: number;
  lng: number;
  coverageRadiusKm: number;
  selectedRoles: VolunteerRole[];
  hasVehicle: boolean;
  vehicleType: string;
  accommodationSpace: string;
  hasGarden: boolean;
  accommodationCapacity: number;
  accommodationDuration: string;
  shelterCapacityNote: string;
  otherHelpDetails: string;
  isVeterinarian: boolean;
  vetCapabilities: VetCapability[];
  vetLicenseNumber: string;
  availableDays: string[];
  availableHours: string;
  weeklyHoursApprox: number;
  weekdayAvailable: boolean;
  weekendAvailable: boolean;
  emergencyAvailable: boolean;
  nighttimeContactAllowed: boolean;
  isAvailable: boolean;
  availability: 'available' | 'weekends_only' | 'emergency_on_call' | 'busy';
  experienceNote: string;
}

const CAPABILITY_OPTIONS: { id: VolunteerRole; label: string }[] = [
  { id: 'first_aid', label: 'إنقاذ الحيوانات والإسعاف الأولي' },
  { id: 'emergency_assistance', label: 'المساعدة في الحالات الطارئة' },
  { id: 'transport', label: 'نقل وتوصيل الحيوانات' },
  { id: 'temporary_shelter', label: 'الاستضافة والإيواء المؤقت' },
  { id: 'food_water', label: 'توزيع الطعام والماء' },
  { id: 'stray_monitoring', label: 'مراقبة الحيوانات الشاردة ومجموعات الكلاب الضالة' },
  { id: 'equipment_supplies', label: 'توفير المعدات والمستلزمات' },
  { id: 'veterinary_assistance', label: 'المساعدة البيطرية' },
  { id: 'other', label: 'قدرات أخرى' },
];

const VET_OPTIONS: VetCapability[] = [
  'examinations',
  'emergency_treatment',
  'surgery',
  'vaccination',
  'sterilization',
  'hospitalization',
];

const DAY_OPTIONS = [
  'السبت',
  'الأحد',
  'الاثنين',
  'الثلاثاء',
  'الأربعاء',
  'الخميس',
  'الجمعة',
];

interface VolunteerOnboardingFormProps {
  initialProfile?: Partial<VolunteerProfile> | null;
  defaultGovernorate?: string;
  defaultCity?: string;
  onChange?: (values: VolunteerOnboardingValues) => void;
  onSubmit?: (values: VolunteerOnboardingValues) => void | Promise<void>;
  submitLabel?: string;
  isSubmitting?: boolean;
  compact?: boolean;
  hideSubmitButton?: boolean;
}

export const VolunteerOnboardingForm: React.FC<VolunteerOnboardingFormProps> = ({
  initialProfile,
  defaultGovernorate = 'damascus',
  defaultCity = 'دمشق',
  onChange,
  onSubmit,
  submitLabel = 'حفظ وتفعيل حساب المتطوع',
  isSubmitting = false,
  compact = false,
  hideSubmitButton = false,
}) => {
  const initGov = initialProfile?.governorate || defaultGovernorate;
  const initCity = initialProfile?.city || defaultCity;
  const osmRef = getSyriaCityOsmReference(initCity, initGov);

  const [values, setValues] = useState<VolunteerOnboardingValues>(() => ({
    governorate: initGov,
    city: initCity,
    neighborhood: initialProfile?.neighborhood || '',
    lat: typeof initialProfile?.lat === 'number' ? initialProfile.lat : osmRef.lat,
    lng: typeof initialProfile?.lng === 'number' ? initialProfile.lng : osmRef.lng,
    coverageRadiusKm: initialProfile?.coverageRadiusKm || 1,
    selectedRoles:
      initialProfile?.roles && initialProfile.roles.length > 0
        ? initialProfile.roles
        : ['first_aid'],
    hasVehicle: Boolean(initialProfile?.hasVehicle),
    vehicleType: initialProfile?.vehicleType || '',
    accommodationSpace: initialProfile?.accommodationSpace || '',
    hasGarden: Boolean(initialProfile?.hasGarden),
    accommodationCapacity: initialProfile?.accommodationCapacity || 1,
    accommodationDuration: initialProfile?.accommodationDuration || '',
    shelterCapacityNote: initialProfile?.shelterCapacityNote || '',
    otherHelpDetails: initialProfile?.otherHelpDetails || '',
    isVeterinarian: Boolean(initialProfile?.isVeterinarian),
    vetCapabilities: initialProfile?.vetCapabilities || [],
    vetLicenseNumber: initialProfile?.vetLicenseNumber || '',
    availableDays:
      initialProfile?.availableDays && initialProfile.availableDays.length > 0
        ? initialProfile.availableDays
        : ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس'],
    availableHours: initialProfile?.availableHours || '',
    weeklyHoursApprox: initialProfile?.weeklyHoursApprox || 4,
    weekdayAvailable: initialProfile?.weekdayAvailable ?? true,
    weekendAvailable: initialProfile?.weekendAvailable ?? true,
    emergencyAvailable: initialProfile?.emergencyAvailable ?? false,
    nighttimeContactAllowed: initialProfile?.nighttimeContactAllowed ?? false,
    isAvailable: initialProfile?.isAvailable ?? initialProfile?.availability !== 'busy',
    availability: initialProfile?.availability || 'available',
    experienceNote: initialProfile?.experienceNote || '',
  }));

  const [addressQuery, setAddressQuery] = useState('');
  const [searchError, setSearchError] = useState<string | null>(null);
  const [isSearching, setIsSearching] = useState(false);

  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.CircleMarker | null>(null);
  const circleRef = useRef<L.Circle | null>(null);

  const patch = (partial: Partial<VolunteerOnboardingValues>) => {
    setValues((prev) => {
      const next = { ...prev, ...partial };
      if (partial.isAvailable !== undefined) {
        next.availability = partial.isAvailable
          ? next.emergencyAvailable
            ? 'emergency_on_call'
            : 'available'
          : 'busy';
      }
      onChange?.(next);
      return next;
    });
  };

  useEffect(() => {
    onChange?.(values);
  }, []);

  // Initialize interactive Leaflet map showing 1 km radius circle
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [values.lat, values.lng],
      zoom: 13,
      zoomControl: true,
      attributionControl: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      minZoom: 6,
    }).addTo(map);

    const radiusCircle = L.circle([values.lat, values.lng], {
      radius: (values.coverageRadiusKm || 1) * 1000,
      color: '#5B4D3F',
      weight: 2,
      fillColor: '#D4A373',
      fillOpacity: 0.16,
    }).addTo(map);

    const pin = L.circleMarker([values.lat, values.lng], {
      radius: 7,
      color: '#5B4D3F',
      weight: 2.5,
      fillColor: '#FFFFFF',
      fillOpacity: 1,
    }).addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      const { lat, lng } = e.latlng;
      pin.setLatLng([lat, lng]);
      radiusCircle.setLatLng([lat, lng]);
      patch({ lat, lng });
    });

    mapRef.current = map;
    markerRef.current = pin;
    circleRef.current = radiusCircle;

    const raf = requestAnimationFrame(() => map.invalidateSize());

    return () => {
      cancelAnimationFrame(raf);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
      circleRef.current = null;
    };
  }, []);

  // Sync marker & 1 km circle when location or radius changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !markerRef.current || !circleRef.current) return;
    markerRef.current.setLatLng([values.lat, values.lng]);
    circleRef.current.setLatLng([values.lat, values.lng]);
    circleRef.current.setRadius((values.coverageRadiusKm || 1) * 1000);
    map.panTo([values.lat, values.lng], { animate: true });
  }, [values.lat, values.lng, values.coverageRadiusKm]);

  const handleGovernorateChange = (govId: string) => {
    const govObj = SYRIAN_GOVERNORATES.find((g) => g.id === govId);
    const nextCity = govObj?.nameAr || values.city;
    const ref = getSyriaCityOsmReference(nextCity, govId);
    patch({
      governorate: govId,
      city: nextCity,
      lat: ref.lat,
      lng: ref.lng,
    });
  };

  const handleAddressSearch = async () => {
    const q = addressQuery.trim();
    if (!q) return;
    setIsSearching(true);
    setSearchError(null);
    try {
      const resp = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=sy&q=${encodeURIComponent(q)}`
      );
      if (!resp.ok) throw new Error('Search failed');
      const data = (await resp.json()) as Array<{ lat: string; lon: string; display_name?: string }>;
      if (data && data.length > 0) {
        const nextLat = Number(data[0].lat);
        const nextLng = Number(data[0].lon);
        if (Number.isFinite(nextLat) && Number.isFinite(nextLng)) {
          patch({ lat: nextLat, lng: nextLng, neighborhood: q });
          mapRef.current?.setView([nextLat, nextLng], 14);
        }
      } else {
        setSearchError('لم يُعثر على العنوان. يمكنك النقر مباشرة على الخريطة لتحديد موقعك.');
      }
    } catch {
      setSearchError('تعذر البحث عن العنوان حالياً. يرجى النقر على الخريطة مباشرة.');
    } finally {
      setIsSearching(false);
    }
  };

  const toggleRole = (role: VolunteerRole) => {
    const exists = values.selectedRoles.includes(role);
    const nextRoles = exists
      ? values.selectedRoles.filter((r) => r !== role)
      : [...values.selectedRoles, role];
    patch({
      selectedRoles: nextRoles.length > 0 ? nextRoles : ['first_aid'],
      hasVehicle: nextRoles.includes('transport') ? true : values.hasVehicle,
    });
  };

  const toggleVetCapability = (cap: VetCapability) => {
    const exists = values.vetCapabilities.includes(cap);
    const next = exists
      ? values.vetCapabilities.filter((c) => c !== cap)
      : [...values.vetCapabilities, cap];
    patch({ vetCapabilities: next });
  };

  const toggleDay = (day: string) => {
    const exists = values.availableDays.includes(day);
    patch({
      availableDays: exists
        ? values.availableDays.filter((d) => d !== day)
        : [...values.availableDays, day],
    });
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (onSubmit) {
      await onSubmit(values);
    }
  };

  const content = (
    <div className="space-y-6 text-right" dir="rtl">
      {/* QUESTION 1: WHERE ARE YOU USUALLY LOCATED? */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <MapPin className="w-4 h-4 text-[#D4A373] shrink-0" />
          <h3 className="text-sm font-bold text-[#5B4D3F]">
            1. أين تتواجد معظم الوقت؟
          </h3>
        </div>
        <p className="text-xs text-[#7A7167]">
          اختر موقعك المعتاد على الخريطة لتصلك التنبيهات الجغرافية ضمن نطاق 1 كم (دون الحاجة لتتبع GPS المستمر). يتم إخفاء موقعك الدقيق عن العامة.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[11px] font-bold text-[#5B4D3F] mb-1">المحافظة</label>
            <select
              value={values.governorate}
              onChange={(e) => handleGovernorateChange(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[#E5E1D8] bg-[#FDFCF9] text-xs text-[#2D2D2D]"
            >
              {SYRIAN_GOVERNORATES.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.nameAr}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#5B4D3F] mb-1">الحي / المنطقة</label>
            <input
              type="text"
              value={values.neighborhood}
              onChange={(e) => patch({ neighborhood: e.target.value })}
              placeholder="مثال: المزة، الشهباء..."
              className="w-full px-3 py-2 rounded-lg border border-[#E5E1D8] bg-[#FDFCF9] text-xs text-[#2D2D2D]"
            />
          </div>
        </div>

        {/* Address Search */}
        <div className="flex gap-2">
          <input
            type="text"
            value={addressQuery}
            onChange={(e) => setAddressQuery(e.target.value)}
            placeholder="ابحث عن شارع أو حي..."
            className="flex-1 px-3 py-2 rounded-lg border border-[#E5E1D8] bg-white text-xs text-[#2D2D2D]"
          />
          <button
            type="button"
            onClick={handleAddressSearch}
            disabled={isSearching}
            className="px-3 py-2 rounded-lg border border-[#E5E1D8] bg-[#F5F2ED] hover:bg-[#E5E1D8] text-xs font-bold text-[#5B4D3F] flex items-center gap-1.5 shrink-0 disabled:opacity-50"
          >
            <Search className="w-3.5 h-3.5" />
            <span>{isSearching ? 'بحث...' : 'بحث'}</span>
          </button>
        </div>
        {searchError && <p className="text-[11px] text-amber-800">{searchError}</p>}

        {/* Interactive Map with 1 km Radius Circle */}
        <div
          ref={mapContainerRef}
          className={`w-full rounded-xl border border-[#E5E1D8] overflow-hidden bg-[#F5F2ED] ${
            compact ? 'h-48' : 'h-60'
          }`}
        />

        <div className="flex items-center justify-between text-[11px] text-[#7A7167]">
          <span>نطاق التنبيهات الافتراضي: <strong className="text-[#5B4D3F]">{values.coverageRadiusKm} كم</strong></span>
          <span className="font-mono tabular-nums" dir="ltr">
            {values.lat.toFixed(4)}, {values.lng.toFixed(4)}
          </span>
        </div>
      </section>

      {/* QUESTION 2: HOW CAN YOU HELP? */}
      <section className="space-y-3 pt-4 border-t border-[#E5E1D8]">
        <h3 className="text-sm font-bold text-[#5B4D3F]">2. كيف يمكنك المساعدة؟</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {CAPABILITY_OPTIONS.map((opt) => {
            const active = values.selectedRoles.includes(opt.id);
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => toggleRole(opt.id)}
                className={`px-3 py-2.5 rounded-lg border text-xs text-right flex items-center justify-between gap-2 transition-colors ${
                  active
                    ? 'border-[#5B4D3F] bg-[#F7F3EC] text-[#5B4D3F] font-bold'
                    : 'border-[#E5E1D8] bg-white text-[#2D2D2D] hover:bg-[#FAF8F4]'
                }`}
              >
                <span>{opt.label}</span>
                {active && <Check className="w-3.5 h-3.5 text-[#5B4D3F] shrink-0" />}
              </button>
            );
          })}
        </div>

        {/* Conditional: Transportation */}
        {values.selectedRoles.includes('transport') && (
          <div className="p-3.5 rounded-xl border border-[#E5E1D8] bg-[#FDFCF9] space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-bold text-[#5B4D3F]">
              <Car className="w-4 h-4 text-[#D4A373]" />
              <span>تفاصيل وسيلة النقل</span>
            </div>
            <label className="flex items-center gap-2 text-xs text-[#2D2D2D] cursor-pointer">
              <input
                type="checkbox"
                checked={values.hasVehicle}
                onChange={(e) => patch({ hasVehicle: e.target.checked })}
                className="rounded border-[#E5E1D8]"
              />
              <span>لدي مركبة متاحة لنقل الحيوانات</span>
            </label>
            {values.hasVehicle && (
              <select
                value={values.vehicleType}
                onChange={(e) => patch({ vehicleType: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-[#E5E1D8] bg-white text-xs text-[#2D2D2D]"
              >
                <option value="">اختر نوع المركبة...</option>
                <option value="سيارة">سيارة</option>
                <option value="فان">فان</option>
                <option value="شاحنة">شاحنة</option>
                <option value="دراجة نارية">دراجة نارية</option>
              </select>
            )}
          </div>
        )}

        {/* Conditional: Temporary Accommodation */}
        {values.selectedRoles.includes('temporary_shelter') && (
          <div className="p-3.5 rounded-xl border border-[#E5E1D8] bg-[#FDFCF9] space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-bold text-[#5B4D3F]">
              <Home className="w-4 h-4 text-[#D4A373]" />
              <span>تفاصيل الاستضافة المؤقتة</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-[#5B4D3F] mb-1">المساحة المتاحة</label>
                <input
                  type="text"
                  value={values.accommodationSpace}
                  onChange={(e) => patch({ accommodationSpace: e.target.value })}
                  placeholder="مثال: غرفة منفصلة، شرفة مغلقة..."
                  className="w-full px-3 py-2 rounded-lg border border-[#E5E1D8] bg-white text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#5B4D3F] mb-1">السعة (عدد الحيوانات)</label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={values.accommodationCapacity}
                  onChange={(e) =>
                    patch({ accommodationCapacity: Math.max(1, Number(e.target.value) || 1) })
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[#E5E1D8] bg-white text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#5B4D3F] mb-1">مدة الاستضافة الممكنة</label>
                <input
                  type="text"
                  value={values.accommodationDuration}
                  onChange={(e) => patch({ accommodationDuration: e.target.value })}
                  placeholder="مثال: أسبوع، شهر..."
                  className="w-full px-3 py-2 rounded-lg border border-[#E5E1D8] bg-white text-xs"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-[#2D2D2D] pt-4 cursor-pointer">
                <input
                  type="checkbox"
                  checked={values.hasGarden}
                  onChange={(e) => patch({ hasGarden: e.target.checked })}
                />
                <span>يتوفر حديقة / فناء آمن</span>
              </label>
            </div>
          </div>
        )}

        {/* Conditional: Other */}
        {values.selectedRoles.includes('other') && (
          <input
            type="text"
            value={values.otherHelpDetails}
            onChange={(e) => patch({ otherHelpDetails: e.target.value })}
            placeholder="اذكر كيف يمكنك المساعدة..."
            className="w-full px-3 py-2 rounded-lg border border-[#E5E1D8] bg-[#FDFCF9] text-xs"
          />
        )}

        {/* Optional: Veterinarian Volunteer */}
        <div className="p-3.5 rounded-xl border border-[#E5E1D8] bg-[#FAF8F4] space-y-3">
          <label className="flex items-center gap-2.5 text-xs font-bold text-[#5B4D3F] cursor-pointer">
            <input
              type="checkbox"
              checked={values.isVeterinarian}
              onChange={(e) => patch({ isVeterinarian: e.target.checked })}
            />
            <Stethoscope className="w-4 h-4 text-[#5B4D3F]" />
            <span>أنا طبيب بيطري</span>
          </label>
          {values.isVeterinarian && (
            <div className="space-y-2.5 pt-1">
              <p className="text-[11px] text-[#7A7167]">
                تُراجع مؤهلاتك البيطرية من قِبل الإدارة دون الحاجة للوحة تحكم منفصلة. ستستخدم نفس لوحة المتطوعين.
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {VET_OPTIONS.map((cap) => {
                  const active = values.vetCapabilities.includes(cap);
                  return (
                    <button
                      key={cap}
                      type="button"
                      onClick={() => toggleVetCapability(cap)}
                      className={`px-2.5 py-1.5 rounded-lg border text-[11px] text-right transition-colors ${
                        active
                          ? 'border-[#16A34A] bg-emerald-50 text-emerald-900 font-bold'
                          : 'border-[#E5E1D8] bg-white text-[#2D2D2D]'
                      }`}
                    >
                      {VET_CAPABILITY_LABELS_AR[cap]}
                    </button>
                  );
                })}
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#5B4D3F] mb-1">
                  رقم القيد النقابي أو الترخيص (اختياري للتحقق)
                </label>
                <input
                  type="text"
                  value={values.vetLicenseNumber}
                  onChange={(e) => patch({ vetLicenseNumber: e.target.value })}
                  placeholder="مثال: SY-VET-..."
                  className="w-full px-3 py-2 rounded-lg border border-[#E5E1D8] bg-white text-xs"
                  dir="ltr"
                />
              </div>
            </div>
          )}
        </div>
      </section>

      {/* QUESTION 3: WHEN ARE YOU AVAILABLE? */}
      <section className="space-y-3 pt-4 border-t border-[#E5E1D8]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#D4A373]" />
            <h3 className="text-sm font-bold text-[#5B4D3F]">3. متى يمكنك المساعدة؟</h3>
          </div>

          <button
            type="button"
            onClick={() => patch({ isAvailable: !values.isAvailable })}
            className={`px-3 py-1 rounded-lg border text-xs font-bold transition-colors ${
              values.isAvailable
                ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                : 'border-stone-300 bg-stone-100 text-stone-700'
            }`}
          >
            {values.isAvailable ? 'متاح حالياً' : 'غير متاح حالياً'}
          </button>
        </div>

        {/* Days */}
        <div className="flex flex-wrap gap-1.5">
          {DAY_OPTIONS.map((day) => {
            const active = values.availableDays.includes(day);
            return (
              <button
                key={day}
                type="button"
                onClick={() => toggleDay(day)}
                className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors ${
                  active
                    ? 'border-[#5B4D3F] bg-[#F7F3EC] text-[#5B4D3F]'
                    : 'border-[#E5E1D8] bg-white text-[#7A7167]'
                }`}
              >
                {day}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[11px] font-semibold text-[#5B4D3F] mb-1">
              الساعات المتاحة يومياً
            </label>
            <input
              type="text"
              value={values.availableHours}
              onChange={(e) => patch({ availableHours: e.target.value })}
              placeholder="مثال: 16:00 - 21:00"
              className="w-full px-3 py-2 rounded-lg border border-[#E5E1D8] bg-[#FDFCF9] text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-[#5B4D3F] mb-1">
              الساعات الأسبوعية التقريبية
            </label>
            <input
              type="number"
              min={1}
              max={80}
              value={values.weeklyHoursApprox}
              onChange={(e) =>
                patch({ weeklyHoursApprox: Math.max(1, Number(e.target.value) || 1) })
              }
              className="w-full px-3 py-2 rounded-lg border border-[#E5E1D8] bg-[#FDFCF9] text-xs tabular-nums"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-[#2D2D2D]">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={values.weekdayAvailable}
              onChange={(e) => patch({ weekdayAvailable: e.target.checked })}
            />
            <span>متاح أيام الأسبوع</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={values.weekendAvailable}
              onChange={(e) => patch({ weekendAvailable: e.target.checked })}
            />
            <span>متاح عطلة نهاية الأسبوع</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={values.emergencyAvailable}
              onChange={(e) => patch({ emergencyAvailable: e.target.checked })}
            />
            <span>متاح للحالات الطارئة</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={values.nighttimeContactAllowed}
              onChange={(e) => patch({ nighttimeContactAllowed: e.target.checked })}
            />
            <span>أسمح بالتواصل الليلي (22:00 - 07:00)</span>
          </label>
        </div>
      </section>

      {!hideSubmitButton && onSubmit && (
        <div className="pt-2">
          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full py-2.5 px-4 rounded-xl bg-[#5B4D3F] hover:bg-[#473C31] text-white text-xs font-bold transition-colors disabled:opacity-50"
          >
            {isSubmitting ? 'جاري الحفظ...' : submitLabel}
          </button>
        </div>
      )}
    </div>
  );

  if (hideSubmitButton || !onSubmit) {
    return content;
  }

  return <form onSubmit={handleFormSubmit}>{content}</form>;
};
