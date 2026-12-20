import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { dataService } from '../services/dataService';
import { AnimalReport, AdoptionListing, SurrenderRequest } from '../types';
import { getReportLifecycleBadge } from '../utils/operationsRoom';
import {
  VolunteerOnboardingForm,
  VolunteerOnboardingValues,
} from '../components/volunteers/VolunteerOnboardingForm';
import {
  AlertTriangle,
  Heart,
  Home,
  HeartHandshake,
  MapPin,
  ChevronLeft,
  X,
  CheckCircle2,
} from 'lucide-react';

interface CitizenDashboardPageProps {
  onStartReport: () => void;
  onCreateAdoption: () => void;
  onStartSurrender: () => void;
  onSelectReport: (reportId: string) => void;
  onOpenOperationsRoom?: () => void;
}

export const CitizenDashboardPage: React.FC<CitizenDashboardPageProps> = ({
  onStartReport,
  onCreateAdoption,
  onStartSurrender,
  onSelectReport,
  onOpenOperationsRoom,
}) => {
  const { user, volunteerProfile, isVolunteer, activateVolunteerProfile } = useAuth();
  const [tab, setTab] = useState<'reports' | 'adoptions' | 'surrenders'>('reports');
  const [reports, setReports] = useState<AnimalReport[]>([]);
  const [adoptions, setAdoptions] = useState<AdoptionListing[]>([]);
  const [surrenders, setSurrenders] = useState<SurrenderRequest[]>([]);
  const [showVolModal, setShowVolModal] = useState(false);
  const [activatingVol, setActivatingVol] = useState(false);
  const [activationMsg, setActivationMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    setReports(dataService.getAllReports().filter((r) => r.reporterId === user.id));
    setAdoptions(dataService.getAllAdoptions().filter((a) => a.publisherId === user.id));
    dataService.getSurrenderRequests(user.id).then(setSurrenders);

    const unsub = dataService.subscribe(() => {
      setReports(dataService.getAllReports().filter((r) => r.reporterId === user.id));
      setAdoptions(dataService.getAllAdoptions().filter((a) => a.publisherId === user.id));
      setSurrenders(dataService.getAllSurrenderRequests().filter((s) => s.userId === user.id));
    });
    return unsub;
  }, [user?.id]);

  const handleActivateVolunteer = async (vals: VolunteerOnboardingValues) => {
    setActivatingVol(true);
    setActivationMsg(null);
    const res = await activateVolunteerProfile({
      governorate: vals.governorate,
      city: vals.city,
      neighborhood: vals.neighborhood,
      lat: vals.lat,
      lng: vals.lng,
      coverageRadiusKm: vals.coverageRadiusKm,
      selectedRoles: vals.selectedRoles,
      hasVehicle: vals.hasVehicle,
      vehicleType: vals.vehicleType,
      accommodationSpace: vals.accommodationSpace,
      hasGarden: vals.hasGarden,
      accommodationCapacity: vals.accommodationCapacity,
      accommodationDuration: vals.accommodationDuration,
      shelterCapacityNote: vals.shelterCapacityNote,
      otherHelpDetails: vals.otherHelpDetails,
      isVeterinarian: vals.isVeterinarian,
      vetCapabilities: vals.vetCapabilities,
      vetLicenseNumber: vals.vetLicenseNumber,
      availableDays: vals.availableDays,
      availableHours: vals.availableHours,
      weeklyHoursApprox: vals.weeklyHoursApprox,
      weekdayAvailable: vals.weekdayAvailable,
      weekendAvailable: vals.weekendAvailable,
      emergencyAvailable: vals.emergencyAvailable,
      nighttimeContactAllowed: vals.nighttimeContactAllowed,
      isAvailable: vals.isAvailable,
      availability: vals.availability,
      experienceNote: vals.experienceNote,
    });
    setActivatingVol(false);
    if (res.success) {
      setShowVolModal(false);
      setActivationMsg('تم تفعيل حسابك التطوعي بنجاح! يمكنك الآن دخول غرفة العمليات.');
      if (onOpenOperationsRoom) {
        setTimeout(() => onOpenOperationsRoom(), 800);
      }
    } else {
      setActivationMsg(res.message || 'تعذر تفعيل التطوع.');
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-6 space-y-6" dir="rtl">
      {activationMsg && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{activationMsg}</span>
        </div>
      )}

      {/* Three Independent Citizen Workflows */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <button
          type="button"
          onClick={onStartReport}
          className="text-right p-5 rounded-2xl bg-white border border-[#E5E1D8] hover:border-red-300 transition space-y-2 group"
        >
          <div className="w-10 h-10 rounded-xl bg-red-50 text-red-600 border border-red-100 flex items-center justify-center">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <h2 className="text-sm font-bold text-[#3D3226]">تقديم بلاغ</h2>
          <p className="text-xs text-[#7A7167]">الإبلاغ عن حالة طوارئ أو إصابة حيوان</p>
        </button>

        <button
          type="button"
          onClick={onCreateAdoption}
          className="text-right p-5 rounded-2xl bg-white border border-[#E5E1D8] hover:border-[#D4A373] transition space-y-2 group"
        >
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 border border-amber-100 flex items-center justify-center">
            <Heart className="w-5 h-5" />
          </div>
          <h2 className="text-sm font-bold text-[#3D3226]">عرض حيوان للتبني</h2>
          <p className="text-xs text-[#7A7167]">نشر عرض تبني لحيوان يبحث عن عائلة</p>
        </button>

        <button
          type="button"
          onClick={onStartSurrender}
          className="text-right p-5 rounded-2xl bg-white border border-[#E5E1D8] hover:border-[#5B4D3F] transition space-y-2 group"
        >
          <div className="w-10 h-10 rounded-xl bg-[#F5F2ED] text-[#5B4D3F] border border-[#E5E1D8] flex items-center justify-center">
            <Home className="w-5 h-5" />
          </div>
          <h2 className="text-sm font-bold text-[#3D3226]">طلب التخلي عن حيوان</h2>
          <p className="text-xs text-[#7A7167]">إرسال طلب خاص للجمعيات المعتمدة</p>
        </button>
      </div>

      {/* Activate Volunteering CTA (preserves same account / user.id) */}
      {!isVolunteer && (
        <div className="p-4 sm:p-5 rounded-2xl bg-[#FAF8F5] border border-[#E5E1D8] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
              <HeartHandshake className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#3D3226]">هل ترغب في التطوع أو المساعدة الميدانية؟</h3>
              <p className="text-xs text-[#7A7167]">
                فعّل التطوع على نفس حسابك لتتلقى تنبيهات الحالات القريبة ضمن نطاق 1 كم وتشارك في التنسيق.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowVolModal(true)}
            className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shrink-0"
          >
            تفعيل التطوع
          </button>
        </div>
      )}

      {/* User Submissions Tracker */}
      <div className="bg-white rounded-2xl border border-[#E5E1D8] overflow-hidden">
        <div className="flex border-b border-[#E5E1D8] bg-[#FAF8F5] text-xs font-bold">
          <button
            type="button"
            onClick={() => setTab('reports')}
            className={`flex-1 py-3 transition ${
              tab === 'reports' ? 'bg-white text-[#3D3226] border-b-2 border-[#5B4D3F]' : 'text-[#7A7167]'
            }`}
          >
            بلاغاتي ({reports.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('adoptions')}
            className={`flex-1 py-3 transition ${
              tab === 'adoptions' ? 'bg-white text-[#3D3226] border-b-2 border-[#5B4D3F]' : 'text-[#7A7167]'
            }`}
          >
            عروض التبني ({adoptions.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('surrenders')}
            className={`flex-1 py-3 transition ${
              tab === 'surrenders' ? 'bg-white text-[#3D3226] border-b-2 border-[#5B4D3F]' : 'text-[#7A7167]'
            }`}
          >
            طلبات التخلي ({surrenders.length})
          </button>
        </div>

        <div className="divide-y divide-[#F2EFE9]">
          {tab === 'reports' &&
            (reports.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#7A7167]">لا توجد بلاغات مقدمة من حسابك بعد.</div>
            ) : (
              reports.map((rep) => {
                const badge = getReportLifecycleBadge(rep);
                return (
                  <button
                    key={rep.id}
                    type="button"
                    onClick={() => onSelectReport(rep.id)}
                    className="w-full p-4 text-right hover:bg-[#FAF8F5] transition flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-[11px] font-bold text-[#5B4D3F]">
                          {rep.referenceNumber}
                        </span>
                        <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${badge.bgClass} ${badge.textClass} ${badge.borderClass}`}>
                          {badge.labelAr}
                        </span>
                      </div>
                      <p className="text-xs text-[#3D3226] truncate">{rep.description}</p>
                      <p className="text-[11px] text-[#7A7167] flex items-center gap-1">
                        <MapPin className="w-3 h-3" />
                        <span>{rep.city}</span>
                      </p>
                    </div>
                    <ChevronLeft className="w-4 h-4 text-[#7A7167] shrink-0" />
                  </button>
                );
              })
            ))}

          {tab === 'adoptions' &&
            (adoptions.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#7A7167]">لا توجد عروض تبني منشورة من حسابك بعد.</div>
            ) : (
              adoptions.map((item) => (
                <div key={item.id} className="p-4 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {item.photos?.[0] && (
                      <img src={item.photos[0]} alt="" className="w-12 h-12 rounded-xl object-cover shrink-0" />
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#3D3226] truncate">{item.name}</p>
                      <p className="text-[11px] text-[#7A7167]">{item.city}</p>
                    </div>
                  </div>
                  <span className="px-2 py-0.5 rounded border border-[#E5E1D8] bg-[#FAF8F5] text-[10px] font-bold text-[#5B4D3F]">
                    {item.applicationsCount || 0} طلبات
                  </span>
                </div>
              ))
            ))}

          {tab === 'surrenders' &&
            (surrenders.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#7A7167]">لا توجد طلبات تخلي مقدمة من حسابك بعد.</div>
            ) : (
              surrenders.map((req) => (
                <div key={req.id} className="p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-xs font-bold text-[#3D3226]">{req.animalName || req.animalType}</p>
                    <p className="text-[11px] text-[#7A7167] truncate">{req.reason}</p>
                    {req.associationNotes && (
                      <p className="text-[11px] text-emerald-700">رد الجمعية: {req.associationNotes}</p>
                    )}
                  </div>
                  <span className="px-2 py-0.5 rounded border border-[#E5E1D8] bg-[#FAF8F5] text-[10px] font-bold text-[#5B4D3F] shrink-0">
                    {req.status === 'accepted'
                      ? 'تم القبول'
                      : req.status === 'in_review'
                        ? 'قيد المراجعة'
                        : req.status === 'declined'
                          ? 'معتذر عنه'
                          : req.status === 'completed'
                            ? 'مكتمل'
                            : 'بانتظار الجمعية'}
                  </span>
                </div>
              ))
            ))}
        </div>
      </div>

      {/* Volunteer Activation Modal (same 3-question onboarding form) */}
      {showVolModal && (
        <div className="fixed inset-0 z-50 bg-stone-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl border border-[#E5E1D8] max-w-2xl w-full max-h-[90vh] overflow-hidden flex flex-col">
            <div className="px-5 py-4 border-b border-[#F2EFE9] flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#3D3226]">تفعيل التطوع على حسابك</h3>
              <button
                type="button"
                onClick={() => setShowVolModal(false)}
                className="w-8 h-8 rounded-full bg-[#F5F2ED] flex items-center justify-center text-[#5B4D3F]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto">
              <VolunteerOnboardingForm
                initialProfile={volunteerProfile}
                defaultGovernorate={user?.governorate || 'damascus'}
                defaultCity={user?.city || 'دمشق'}
                onSubmit={handleActivateVolunteer}
                isSubmitting={activatingVol}
                submitLabel="تفعيل التطوع والدخول لغرفة العمليات"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
