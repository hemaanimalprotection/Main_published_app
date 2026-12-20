import React, { useEffect, useState } from 'react';
import { PublicAssociationProfile, SYRIAN_GOVERNORATES } from '../../types';
import { dataService } from '../../services/dataService';
import { formatPhoneForContact } from '../../utils/countryData';
import {
  X,
  Building,
  Stethoscope,
  CheckCircle2,
  MapPin,
  Phone,
  MessageCircle,
  ShieldCheck,
  Clock,
  AlertCircle
} from 'lucide-react';

interface PublicAssociationProfileModalProps {
  responderId: string | null;
  fallbackName?: string;
  onClose: () => void;
}

const SERVICE_LABELS_AR: Record<string, string> = {
  rescue: 'إنقاذ ميداني',
  veterinary_care: 'رعاية وعلاج بيطري',
  shelter: 'مأوى وإيواء',
  foster: 'استضافة مؤقتة',
  transport: 'نقل إسعافي',
  spay_neuter: 'تعقيم وتلقيح',
  food_support: 'تغذية وإطعام'
};

const AVAILABILITY_LABELS_AR: Record<string, string> = {
  available: 'متاح للاستجابة',
  busy: 'مشغول حالياً',
  emergency_only: 'للحالات الطارئة فقط',
  unavailable: 'غير متاح حالياً'
};

export const PublicAssociationProfileModal: React.FC<PublicAssociationProfileModalProps> = ({
  responderId,
  fallbackName,
  onClose
}) => {
  const [profile, setProfile] = useState<PublicAssociationProfile | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!responderId) {
      setProfile(null);
      setError(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    dataService
      .getPublicAssociationProfile(responderId)
      .then((res) => {
        if (cancelled) return;
        if (res) {
          setProfile(res);
        } else {
          setProfile(null);
          setError('تعذر تحميل الملف العام لهذه الجهة حالياً.');
        }
      })
      .catch(() => {
        if (!cancelled) {
          setProfile(null);
          setError('تعذر تحميل الملف العام لهذه الجهة حالياً.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [responderId]);

  if (!responderId) return null;

  const contactPhone = formatPhoneForContact(profile?.phone);
  const isVerified = profile?.verificationStatus === 'verified' || profile?.responderType === 'association';
  const isVet = profile?.responderType === 'veterinarian';

  const governorateNames = (profile?.governoratesServed || []).map((govId) => {
    const found = SYRIAN_GOVERNORATES.find((g) => g.id === govId);
    return found ? found.nameAr : govId;
  });

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="الملف العام للجهة"
    >
      <div
        className="bg-[#FDFCF9] border border-[#E5E1D8] rounded-3xl shadow-2xl max-w-lg w-full overflow-hidden max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
        dir="rtl"
      >
        {/* Header */}
        <div className="p-5 border-b border-[#E5E1D8] bg-white flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-14 h-14 rounded-2xl bg-[#F5F2ED] border border-[#E5E1D8] flex items-center justify-center overflow-hidden shrink-0">
              {profile?.logoUrl ? (
                <img
                  src={profile.logoUrl}
                  alt={profile.name}
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
              ) : isVet ? (
                <Stethoscope className="w-7 h-7 text-[#5B4D3F]" />
              ) : (
                <Building className="w-7 h-7 text-[#5B4D3F]" />
              )}
            </div>

            <div className="min-w-0">
              <h3 className="text-base font-bold text-[#5B4D3F] truncate">
                {profile?.name || fallbackName || 'الجهة المستجيبة'}
              </h3>
              <div className="flex items-center gap-2 flex-wrap mt-1">
                <span className="text-[11px] font-bold text-[#7A7167]">
                  {isVet ? 'طبيب / عيادة بيطرية' : 'جمعية حماية الحيوان'}
                </span>
                {profile && isVerified && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold">
                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                    <span>جهة معتمدة وموثقة</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-[#7A7167] hover:bg-[#F5F2ED] hover:text-[#5B4D3F] transition shrink-0"
            aria-label="إغلاق"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4 overflow-y-auto text-xs">
          {loading ? (
            <div className="py-10 text-center space-y-2">
              <div className="w-7 h-7 rounded-full border-3 border-[#D4A373] border-t-transparent animate-spin mx-auto" />
              <p className="text-xs font-bold text-[#7A7167]">جاري تحميل الملف العام...</p>
            </div>
          ) : error ? (
            <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : profile ? (
            <>
              {/* Description */}
              <div className="p-4 rounded-2xl bg-white border border-[#E5E1D8] space-y-1.5">
                <h4 className="font-bold text-[#5B4D3F]">نبذة عن الجهة</h4>
                <p className="text-[#4A433B] leading-relaxed">
                  {profile.description || 'غير متوفر'}
                </p>
                {profile.specialty && (
                  <p className="text-[11px] text-[#7A7167] pt-1">
                    <strong>التخصص:</strong> {profile.specialty}
                  </p>
                )}
              </div>

              {/* Coverage */}
              <div className="p-4 rounded-2xl bg-white border border-[#E5E1D8] space-y-2">
                <h4 className="font-bold text-[#5B4D3F] flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-[#D4A373]" />
                  <span>المدينة ونطاق التغطية</span>
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                  <div>
                    <span className="text-[#7A7167] block">المحافظات المخدومة:</span>
                    <strong className="text-[#2D2D2D]">
                      {governorateNames.length > 0 ? governorateNames.join('، ') : 'غير متوفر'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[#7A7167] block">المدن:</span>
                    <strong className="text-[#2D2D2D]">
                      {profile.citiesServed && profile.citiesServed.length > 0
                        ? profile.citiesServed.join('، ')
                        : 'غير متوفر'}
                    </strong>
                  </div>
                </div>
                {profile.clinicName && (
                  <p className="text-[11px] text-[#7A7167] pt-1 border-t border-[#F5F2ED]">
                    <strong>العيادة / المقر:</strong> {profile.clinicName}
                    {profile.clinicAddress ? ` — ${profile.clinicAddress}` : ''}
                  </p>
                )}
              </div>

              {/* Services & Availability */}
              <div className="p-4 rounded-2xl bg-white border border-[#E5E1D8] space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <h4 className="font-bold text-[#5B4D3F]">الخدمات المقدمة</h4>
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#5B4D3F] bg-[#F5F2ED] border border-[#E5E1D8] px-2 py-0.5 rounded-full">
                    <Clock className="w-3 h-3 text-[#D4A373]" />
                    {AVAILABILITY_LABELS_AR[profile.availability] || 'متاح'}
                  </span>
                </div>
                {profile.servicesOffered && profile.servicesOffered.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {profile.servicesOffered.map((srv) => (
                      <span
                        key={srv}
                        className="px-2.5 py-1 rounded-lg bg-[#F5F2ED] text-[#5B4D3F] border border-[#E5E1D8] text-[11px] font-semibold"
                      >
                        {SERVICE_LABELS_AR[srv] || srv}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-[#7A7167]">غير متوفر</p>
                )}
              </div>

              {/* Official Public Contact */}
              <div className="p-4 rounded-2xl bg-white border border-[#D4A373]/40 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="font-bold text-[#5B4D3F] flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    <span>معلومات التواصل الرسمية العامة</span>
                  </h4>
                </div>

                <div className="flex items-center justify-between gap-2 bg-[#FAF8F5] border border-[#E5E1D8] rounded-xl px-3.5 py-2.5">
                  <span className="text-[#7A7167]">الهاتف الرسمي:</span>
                  {contactPhone ? (
                    <span className="font-mono font-bold text-[#5B4D3F]" dir="ltr">
                      {contactPhone.display}
                    </span>
                  ) : (
                    <span className="font-bold text-[#A0988E]">غير متوفر</span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  {contactPhone ? (
                    <>
                      <a
                        href={contactPhone.telHref}
                        className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        <span>اتصال مباشر</span>
                      </a>
                      <a
                        href={contactPhone.whatsappHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="py-2.5 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-bold text-xs flex items-center justify-center gap-1.5 transition"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>واتساب</span>
                      </a>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled
                        className="py-2.5 px-3 rounded-xl bg-[#F5F2ED] text-[#A0988E] border border-[#E5E1D8] font-bold text-xs flex items-center justify-center gap-1.5 cursor-not-allowed"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        <span>غير متوفر</span>
                      </button>
                      <button
                        type="button"
                        disabled
                        className="py-2.5 px-3 rounded-xl bg-[#F5F2ED] text-[#A0988E] border border-[#E5E1D8] font-bold text-xs flex items-center justify-center gap-1.5 cursor-not-allowed"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>غير متوفر</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
};
