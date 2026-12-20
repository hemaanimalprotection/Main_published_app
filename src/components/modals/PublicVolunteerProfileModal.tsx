import React from 'react';
import {
  VolunteerProfile,
  VOLUNTEER_ROLE_DEFINITIONS,
  VET_CAPABILITY_LABELS_AR,
  SYRIAN_GOVERNORATES,
} from '../../types';
import { formatPhoneForContact } from '../../utils/countryData';
import {
  X,
  Phone,
  MessageCircle,
  MapPin,
  Stethoscope,
  Car,
  Home,
  Clock,
  CheckCircle2,
  ShieldCheck,
  HeartHandshake,
} from 'lucide-react';

interface PublicVolunteerProfileModalProps {
  volunteer: VolunteerProfile | null;
  onClose: () => void;
}

function isSyriaNighttime(): boolean {
  try {
    const hourStr = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Damascus',
      hour: '2-digit',
      hour12: false,
    }).format(new Date());
    const h = Number(hourStr);
    return h >= 22 || h < 7;
  } catch {
    const h = (new Date().getUTCHours() + 3) % 24;
    return h >= 22 || h < 7;
  }
}

export const PublicVolunteerProfileModal: React.FC<PublicVolunteerProfileModalProps> = ({
  volunteer,
  onClose,
}) => {
  if (!volunteer) return null;

  const govLabel =
    SYRIAN_GOVERNORATES.find((g) => g.id === volunteer.governorate)?.nameAr ||
    volunteer.governorate;
  const contact = formatPhoneForContact(volunteer.phone);
  const quietHoursBlocked = isSyriaNighttime() && !volunteer.nighttimeContactAllowed;
  const canShowPhone = Boolean(contact && volunteer.isAvailable !== false && !quietHoursBlocked);

  return (
    <div
      className="fixed inset-0 z-50 bg-stone-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
      dir="rtl"
    >
      <div
        className="bg-white rounded-2xl border border-[#E5E1D8] shadow-xl max-w-md w-full overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-[#F2EFE9] flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
              <HeartHandshake className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-[#3D3226] truncate">
                {volunteer.fullName || 'متطوع'}
              </h3>
              <p className="text-[11px] text-[#7A7167] flex items-center gap-1 mt-0.5">
                <MapPin className="w-3 h-3 shrink-0" />
                <span>
                  {volunteer.city}
                  {volunteer.neighborhood ? ` — ${volunteer.neighborhood}` : ''} ({govLabel})
                </span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-[#F5F2ED] hover:bg-[#E5E1D8] text-[#5B4D3F] flex items-center justify-center shrink-0"
            aria-label="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto text-xs">
          {/* Status & Vet Verification */}
          <div className="flex flex-wrap gap-2">
            <span
              className={`px-2.5 py-1 rounded-md border font-semibold ${
                volunteer.isAvailable !== false && volunteer.availability !== 'busy'
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-stone-100 text-stone-600 border-stone-200'
              }`}
            >
              {volunteer.isAvailable !== false && volunteer.availability !== 'busy'
                ? 'متاح للمساعدة'
                : 'غير متاح حالياً'}
            </span>
            {volunteer.isVeterinarian && (
              <span
                className={`px-2.5 py-1 rounded-md border font-semibold flex items-center gap-1 ${
                  volunteer.vetVerificationStatus === 'verified'
                    ? 'bg-blue-50 text-blue-800 border-blue-200'
                    : 'bg-amber-50 text-amber-800 border-amber-200'
                }`}
              >
                {volunteer.vetVerificationStatus === 'verified' ? (
                  <ShieldCheck className="w-3.5 h-3.5" />
                ) : (
                  <Stethoscope className="w-3.5 h-3.5" />
                )}
                <span>
                  {volunteer.vetVerificationStatus === 'verified'
                    ? 'طبيب بيطري متطوع موثّق'
                    : 'طبيب بيطري متطوع (قيد التحقق)'}
                </span>
              </span>
            )}
          </div>

          {/* Capabilities */}
          <div className="space-y-1.5">
            <p className="font-bold text-[#5B4D3F]">مجالات المساعدة:</p>
            <div className="flex flex-wrap gap-1.5">
              {(volunteer.roles || []).map((role) => (
                <span
                  key={role}
                  className="px-2 py-1 rounded-md bg-[#FAF8F5] border border-[#E5E1D8] text-[#5B4D3F]"
                >
                  {VOLUNTEER_ROLE_DEFINITIONS[role]?.labelAr || role}
                </span>
              ))}
            </div>
          </div>

          {/* Vehicle */}
          {volunteer.hasVehicle && (
            <div className="p-3 rounded-xl bg-blue-50/50 border border-blue-100 flex items-center gap-2 text-blue-900">
              <Car className="w-4 h-4 shrink-0" />
              <span>يمتلك وسيلة نقل: {volunteer.vehicleType || 'غير محدد'}</span>
            </div>
          )}

          {/* Accommodation */}
          {(volunteer.accommodationSpace || volunteer.shelterCapacityNote) && (
            <div className="p-3 rounded-xl bg-amber-50/50 border border-amber-100 space-y-1 text-amber-900">
              <div className="flex items-center gap-1.5 font-bold">
                <Home className="w-4 h-4 shrink-0" />
                <span>الاستضافة المؤقتة</span>
              </div>
              {volunteer.accommodationSpace && <p>المساحة: {volunteer.accommodationSpace}</p>}
              {volunteer.hasGarden && <p>يتوفر حديقة / فناء خارجي</p>}
              {volunteer.accommodationCapacity && (
                <p>السعة التقريبية: {volunteer.accommodationCapacity} حيوانات</p>
              )}
              {volunteer.accommodationDuration && <p>المدة: {volunteer.accommodationDuration}</p>}
              {volunteer.shelterCapacityNote && <p>{volunteer.shelterCapacityNote}</p>}
            </div>
          )}

          {/* Veterinary Capabilities */}
          {volunteer.isVeterinarian && volunteer.vetCapabilities && volunteer.vetCapabilities.length > 0 && (
            <div className="p-3 rounded-xl bg-blue-50/40 border border-blue-100 space-y-1.5">
              <p className="font-bold text-blue-900 flex items-center gap-1.5">
                <Stethoscope className="w-4 h-4" />
                <span>الخدمات البيطرية التطوعية:</span>
              </p>
              <div className="flex flex-wrap gap-1.5">
                {volunteer.vetCapabilities.map((cap) => (
                  <span
                    key={cap}
                    className="px-2 py-0.5 rounded bg-white border border-blue-200 text-blue-800"
                  >
                    {VET_CAPABILITY_LABELS_AR[cap] || cap}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Availability */}
          <div className="p-3 rounded-xl bg-[#FAF8F5] border border-[#E5E1D8] space-y-1 text-[#5B4D3F]">
            <div className="flex items-center gap-1.5 font-bold">
              <Clock className="w-4 h-4 shrink-0" />
              <span>أوقات التوافر والتنسيق</span>
            </div>
            {volunteer.availableDays && volunteer.availableDays.length > 0 && (
              <p>الأيام: {volunteer.availableDays.join('، ')}</p>
            )}
            {volunteer.availableHours && <p>الساعات: {volunteer.availableHours}</p>}
            {volunteer.weeklyHoursApprox != null && (
              <p>الساعات الأسبوعية التقريبية: {volunteer.weeklyHoursApprox} ساعة</p>
            )}
            <p className="text-[11px] text-[#7A7167]">
              {volunteer.nighttimeContactAllowed
                ? 'يقبل التواصل في حالات الطوارئ الليلية'
                : 'لا يفضل التواصل بين الساعة 22:00 و 07:00'}
            </p>
          </div>

          {/* Privacy note */}
          <p className="text-[10px] text-[#7A7167]">
            لحماية خصوصية المتطوع، تُعرض منطقته التقريبية فقط على الخريطة المشتركة.
          </p>

          {/* Direct contact actions */}
          <div className="pt-2 border-t border-[#F2EFE9]">
            {canShowPhone && contact ? (
              <div className="grid grid-cols-2 gap-2">
                <a
                  href={contact.telHref}
                  className="py-2.5 rounded-xl bg-[#5B4D3F] hover:bg-[#473C31] text-white font-bold flex items-center justify-center gap-1.5 transition"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>اتصال هاتفي</span>
                </a>
                <a
                  href={contact.whatsappHref}
                  target="_blank"
                  rel="noreferrer"
                  className="py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center justify-center gap-1.5 transition"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>واتساب</span>
                </a>
              </div>
            ) : (
              <div className="p-2.5 rounded-xl bg-stone-50 border border-stone-200 text-stone-600 text-center">
                {!contact
                  ? 'رقم التواصل غير متوفر'
                  : quietHoursBlocked
                    ? 'التواصل الليلي مغلق وفق تفضيلات المتطوع (22:00–07:00)'
                    : 'المتطوع غير متاح حالياً للتواصل'}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
