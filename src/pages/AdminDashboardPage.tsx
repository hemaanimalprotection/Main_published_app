import React, { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { dataService } from '../services/dataService';
import {
  AnimalReport,
  ResponderProfile,
  VolunteerProfile,
  UserProfile,
  AdoptionListing,
  SurrenderRequest,
  SYRIAN_GOVERNORATES,
  VOLUNTEER_ROLE_DEFINITIONS,
  VET_CAPABILITY_LABELS_AR,
} from '../types';
import { getReportLifecycleBadge, isReportArchived } from '../utils/operationsRoom';
import {
  ShieldCheck,
  Building,
  HeartHandshake,
  Stethoscope,
  Users,
  Archive,
  Heart,
  Search,
  CheckCircle2,
  XCircle,
  AlertCircle,
} from 'lucide-react';

interface AdminDashboardPageProps {
  onSelectReport: (reportId: string) => void;
}

type AdminTab =
  | 'associations'
  | 'volunteers'
  | 'vet_volunteers'
  | 'citizens'
  | 'reports'
  | 'adoptions_surrenders';

export const AdminDashboardPage: React.FC<AdminDashboardPageProps> = ({ onSelectReport }) => {
  const { user, isAdmin } = useAuth();
  const [tab, setTab] = useState<AdminTab>('associations');
  const [responders, setResponders] = useState<ResponderProfile[]>([]);
  const [volunteers, setVolunteers] = useState<VolunteerProfile[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [reports, setReports] = useState<AnimalReport[]>([]);
  const [adoptions, setAdoptions] = useState<AdoptionListing[]>([]);
  const [surrenders, setSurrenders] = useState<SurrenderRequest[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  // Filters
  const [volSearch, setVolSearch] = useState('');
  const [volCityFilter, setVolCityFilter] = useState('');
  const [volRoleFilter, setVolRoleFilter] = useState('');
  const [volOnlyVehicle, setVolOnlyVehicle] = useState(false);
  const [volOnlyAvailable, setVolOnlyAvailable] = useState(false);
  const [reportView, setReportView] = useState<'active' | 'archived'>('active');

  const refreshAll = async () => {
    const [r, v, u, rep, ad, sur] = await Promise.all([
      dataService.getResponders(),
      dataService.getVolunteers(),
      dataService.getAllUsersForAdmin(),
      dataService.getReports(user, null),
      dataService.getAdoptions(),
      dataService.getSurrenderRequests(),
    ]);
    setResponders(r);
    setVolunteers(v);
    setUsers(u);
    setReports(rep);
    setAdoptions(ad);
    setSurrenders(sur);
  };

  useEffect(() => {
    if (isAdmin) {
      refreshAll();
    }
  }, [isAdmin]);

  const filteredVolunteers = useMemo(() => {
    const q = volSearch.trim().toLowerCase();
    const cityQ = volCityFilter.trim().toLowerCase();
    return volunteers.filter((v) => {
      if (q && !(`${v.fullName} ${v.email} ${v.phone} ${v.city} ${v.neighborhood}`.toLowerCase().includes(q))) {
        return false;
      }
      if (cityQ && !v.city.toLowerCase().includes(cityQ) && v.governorate !== cityQ) return false;
      if (volRoleFilter && !v.roles.includes(volRoleFilter as any)) return false;
      if (volOnlyVehicle && !v.hasVehicle) return false;
      if (volOnlyAvailable && (v.isAvailable === false || v.availability === 'busy')) return false;
      return true;
    });
  }, [volunteers, volSearch, volCityFilter, volRoleFilter, volOnlyVehicle, volOnlyAvailable]);

  const vetVolunteers = useMemo(
    () => volunteers.filter((v) => v.isVeterinarian || v.roles.includes('veterinary_assistance')),
    [volunteers]
  );

  const displayedReports = useMemo(() => {
    return reports.filter((r) => (reportView === 'archived' ? isReportArchived(r) : !isReportArchived(r)));
  }, [reports, reportView]);

  if (!isAdmin) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center space-y-3" dir="rtl">
        <AlertCircle className="w-10 h-10 text-amber-600 mx-auto" />
        <h2 className="text-base font-bold text-[#3D3226]">هذه الصفحة مخصصة لإدارة المنصة فقط</h2>
      </div>
    );
  }

  const handleAssociationReview = async (id: string, status: 'verified' | 'rejected') => {
    const ok = await dataService.reviewResponder(
      id,
      status,
      status === 'rejected' ? 'يرجى استكمال البيانات الرسمية والتواصل مع الإدارة.' : undefined,
      user?.id
    );
    if (ok) {
      setNotice(status === 'verified' ? 'تم اعتماد الجمعية بنجاح.' : 'تم رفض طلب الجمعية.');
      await refreshAll();
    }
  };

  const handleVetReview = async (id: string, status: 'verified' | 'rejected') => {
    const ok = await dataService.reviewVetVolunteerStatus(id, status);
    if (ok) {
      setNotice(status === 'verified' ? 'تم توثيق الصفة البيطرية للمتطوع.' : 'تم رفض طلب التوثيق البيطري.');
      await refreshAll();
    }
  };

  const tabs: { id: AdminTab; label: string; icon: any; count?: number }[] = [
    { id: 'associations', label: 'الجمعيات', icon: Building, count: responders.filter((r) => r.verificationStatus === 'pending').length },
    { id: 'volunteers', label: 'دليل المتطوعين', icon: HeartHandshake, count: volunteers.length },
    { id: 'vet_volunteers', label: 'الأطباء البيطريون المتطوعون', icon: Stethoscope, count: vetVolunteers.filter((v) => v.vetVerificationStatus === 'pending').length },
    { id: 'citizens', label: 'المواطنون', icon: Users, count: users.filter((u) => u.role === 'citizen').length },
    { id: 'reports', label: 'البلاغات والأرشيف', icon: Archive, count: reports.length },
    { id: 'adoptions_surrenders', label: 'التبني والتخلي', icon: Heart, count: surrenders.length },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 space-y-5" dir="rtl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-[#5B4D3F] text-white flex items-center justify-center">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-[#3D3226]">لوحة الإدارة الداخلية</h1>
            <p className="text-xs text-[#7A7167]">اعتماد الجمعيات، دليل المتطوعين، التحقق البيطري، وإدارة الأرشيف</p>
          </div>
        </div>
        {notice && (
          <div className="px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
            {notice}
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {tabs.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-2 rounded-xl border text-xs font-bold whitespace-nowrap inline-flex items-center gap-1.5 transition ${
                tab === t.id
                  ? 'bg-[#5B4D3F] text-white border-[#5B4D3F]'
                  : 'bg-white text-[#5B4D3F] border-[#E5E1D8] hover:bg-[#FAF8F5]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
              {typeof t.count === 'number' && t.count > 0 && (
                <span className={`px-1.5 py-0.2 rounded text-[10px] ${tab === t.id ? 'bg-white/20 text-white' : 'bg-[#F5F2ED] text-[#5B4D3F]'}`}>
                  {t.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Associations Tab */}
      {tab === 'associations' && (
        <div className="bg-white rounded-2xl border border-[#E5E1D8] divide-y divide-[#F2EFE9]">
          {responders.length === 0 ? (
            <p className="p-8 text-center text-xs text-[#7A7167]">لا توجد جمعيات مسجلة حالياً.</p>
          ) : (
            responders.map((r) => (
              <div key={r.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-bold text-[#3D3226]">{r.name}</span>
                    <span
                      className={`px-2 py-0.5 rounded border text-[10px] font-bold ${
                        r.verificationStatus === 'verified'
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : r.verificationStatus === 'rejected'
                            ? 'bg-red-50 text-red-700 border-red-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                      }`}
                    >
                      {r.verificationStatus === 'verified'
                        ? 'معتمدة'
                        : r.verificationStatus === 'rejected'
                          ? 'مرفوضة'
                          : 'قيد المراجعة'}
                    </span>
                  </div>
                  <p className="text-xs text-[#7A7167]">
                    {(r.citiesServed || []).join('، ') || 'غير محدد'} | {r.phone || r.email || 'غير متوفر'}
                  </p>
                  {r.registrationNumber && (
                    <p className="text-[11px] text-[#5B4D3F]">رقم الترخيص: {r.registrationNumber}</p>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {r.verificationStatus !== 'verified' && (
                    <button
                      type="button"
                      onClick={() => handleAssociationReview(r.id, 'verified')}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>اعتماد</span>
                    </button>
                  )}
                  {r.verificationStatus !== 'rejected' && (
                    <button
                      type="button"
                      onClick={() => handleAssociationReview(r.id, 'rejected')}
                      className="px-3 py-1.5 rounded-lg bg-red-50 text-red-700 border border-red-200 text-xs font-bold inline-flex items-center gap-1"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>رفض</span>
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Searchable Volunteers Directory */}
      {tab === 'volunteers' && (
        <div className="space-y-3">
          <div className="bg-white rounded-2xl border border-[#E5E1D8] p-3.5 grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs">
            <div className="relative sm:col-span-2">
              <Search className="w-4 h-4 text-[#7A7167] absolute right-3 top-2.5" />
              <input
                type="text"
                value={volSearch}
                onChange={(e) => setVolSearch(e.target.value)}
                placeholder="بحث بالاسم أو المدينة أو الهاتف..."
                className="w-full pr-9 pl-3 py-2 rounded-xl border border-[#E5E1D8]"
              />
            </div>
            <select
              value={volCityFilter}
              onChange={(e) => setVolCityFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[#E5E1D8] bg-white"
            >
              <option value="">كل المحافظات</option>
              {SYRIAN_GOVERNORATES.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.nameAr}
                </option>
              ))}
            </select>
            <select
              value={volRoleFilter}
              onChange={(e) => setVolRoleFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[#E5E1D8] bg-white"
            >
              <option value="">كل القدرات</option>
              {Object.entries(VOLUNTEER_ROLE_DEFINITIONS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.labelAr}
                </option>
              ))}
            </select>
            <div className="flex flex-wrap gap-4 sm:col-span-4 text-[#5B4D3F]">
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={volOnlyVehicle} onChange={(e) => setVolOnlyVehicle(e.target.checked)} />
                <span>لديهم وسيلة نقل</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={volOnlyAvailable} onChange={(e) => setVolOnlyAvailable(e.target.checked)} />
                <span>متاحون حالياً فقط</span>
              </label>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-[#E5E1D8] divide-y divide-[#F2EFE9]">
            {filteredVolunteers.length === 0 ? (
              <p className="p-8 text-center text-xs text-[#7A7167]">لا يوجد متطوعون مطابقون للبحث.</p>
            ) : (
              filteredVolunteers.map((v) => (
                <div key={v.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-bold text-[#3D3226]">{v.fullName}</span>
                      {v.isVeterinarian && (
                        <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200 text-[10px] font-bold">
                          طبيب بيطري متطوع
                        </span>
                      )}
                      {v.hasVehicle && (
                        <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
                          نقل: {v.vehicleType || 'نعم'}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#7A7167]">
                      {v.city} | {v.phone || 'غير متوفر'} | {(v.roles || []).map((r) => VOLUNTEER_ROLE_DEFINITIONS[r]?.labelAr || r).join('، ')}
                    </p>
                  </div>
                  <span className="text-[11px] font-semibold text-[#5B4D3F]">
                    {v.isAvailable !== false && v.availability !== 'busy' ? 'متاح' : 'غير متاح'}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Internal Veterinary Volunteers Verification Tab */}
      {tab === 'vet_volunteers' && (
        <div className="bg-white rounded-2xl border border-[#E5E1D8] divide-y divide-[#F2EFE9]">
          {vetVolunteers.length === 0 ? (
            <p className="p-8 text-center text-xs text-[#7A7167]">لا يوجد أطباء بيطريون متطوعون مسجلون حالياً.</p>
          ) : (
            vetVolunteers.map((v) => (
              <div key={v.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-bold text-[#3D3226]">{v.fullName}</span>
                    <span
                      className={`px-2 py-0.5 rounded border text-[10px] font-bold ${
                        v.vetVerificationStatus === 'verified'
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : v.vetVerificationStatus === 'rejected'
                            ? 'bg-red-50 text-red-700 border-red-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                      }`}
                    >
                      {v.vetVerificationStatus === 'verified'
                        ? 'موثّق'
                        : v.vetVerificationStatus === 'rejected'
                          ? 'مرفوض'
                          : 'قيد التحقق'}
                    </span>
                  </div>
                  <p className="text-xs text-[#7A7167]">
                    {v.city} | رقم الترخيص: {v.vetLicenseNumber || 'غير متوفر'}
                  </p>
                  {v.vetCapabilities && v.vetCapabilities.length > 0 && (
                    <p className="text-[11px] text-[#5B4D3F]">
                      الخدمات: {v.vetCapabilities.map((c) => VET_CAPABILITY_LABELS_AR[c] || c).join('، ')}
                    </p>
                  )}
                </div>
                <div className="flex gap-2 shrink-0">
                  {v.vetVerificationStatus !== 'verified' && (
                    <button
                      type="button"
                      onClick={() => handleVetReview(v.id, 'verified')}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold"
                    >
                      توثيق
                    </button>
                  )}
                  {v.vetVerificationStatus !== 'rejected' && (
                    <button
                      type="button"
                      onClick={() => handleVetReview(v.id, 'rejected')}
                      className="px-3 py-1.5 rounded-lg bg-red-50 text-red-700 border border-red-200 text-xs font-bold"
                    >
                      رفض
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Citizens Tab */}
      {tab === 'citizens' && (
        <div className="bg-white rounded-2xl border border-[#E5E1D8] divide-y divide-[#F2EFE9]">
          {users.filter((u) => u.role === 'citizen').length === 0 ? (
            <p className="p-8 text-center text-xs text-[#7A7167]">لا توجد بيانات مواطنين متاحة.</p>
          ) : (
            users
              .filter((u) => u.role === 'citizen')
              .map((u) => (
                <div key={u.id} className="p-4 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-bold text-[#3D3226]">{u.fullName || 'غير متوفر'}</p>
                    <p className="text-[#7A7167]">{u.city || ''} | {u.email || u.phone || 'غير متوفر'}</p>
                  </div>
                  <span className="text-[11px] text-[#7A7167]">مواطن</span>
                </div>
              ))
          )}
        </div>
      )}

      {/* Active & Archived Reports Tab */}
      {tab === 'reports' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="inline-flex bg-[#F5F2ED] border border-[#E5E1D8] rounded-xl p-1 gap-1 text-xs font-bold">
              <button
                type="button"
                onClick={() => setReportView('active')}
                className={`px-3 py-1.5 rounded-lg ${reportView === 'active' ? 'bg-white text-[#3D3226]' : 'text-[#7A7167]'}`}
              >
                النشطة
              </button>
              <button
                type="button"
                onClick={() => setReportView('archived')}
                className={`px-3 py-1.5 rounded-lg ${reportView === 'archived' ? 'bg-white text-[#3D3226]' : 'text-[#7A7167]'}`}
              >
                الأرشيف (+30 يوماً)
              </button>
            </div>
            <button
              type="button"
              onClick={async () => {
                const count = await dataService.archiveExpiredReports();
                setNotice(`تمت مراجعة الأرشفة (${count} حالة مؤرشفة).`);
                await refreshAll();
              }}
              className="px-3 py-1.5 rounded-xl border border-[#E5E1D8] bg-white text-xs font-bold text-[#5B4D3F]"
            >
              تحديث الأرشفة
            </button>
          </div>

          <div className="bg-white rounded-2xl border border-[#E5E1D8] divide-y divide-[#F2EFE9]">
            {displayedReports.length === 0 ? (
              <p className="p-8 text-center text-xs text-[#7A7167]">لا توجد حالات في هذا القسم.</p>
            ) : (
              displayedReports.map((r) => {
                const badge = getReportLifecycleBadge(r);
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => onSelectReport(r.id)}
                    className="w-full p-4 text-right hover:bg-[#FAF8F5] flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-[#3D3226]">{r.referenceNumber}</span>
                        <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${badge.bgClass} ${badge.textClass} ${badge.borderClass}`}>
                          {badge.labelAr}
                        </span>
                      </div>
                      <p className="text-[#7A7167] truncate">{r.city} — {r.description}</p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Adoptions & Surrender Requests Tab */}
      {tab === 'adoptions_surrenders' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-white rounded-2xl border border-[#E5E1D8] p-4 space-y-3">
            <h3 className="text-sm font-bold text-[#3D3226]">عروض التبني ({adoptions.length})</h3>
            <div className="divide-y divide-[#F2EFE9] max-h-96 overflow-y-auto">
              {adoptions.map((a) => (
                <div key={a.id} className="py-2.5 text-xs flex justify-between">
                  <span className="font-bold text-[#3D3226]">{a.name}</span>
                  <span className="text-[#7A7167]">{a.city}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-[#E5E1D8] p-4 space-y-3">
            <h3 className="text-sm font-bold text-[#3D3226]">طلبات التخلي ({surrenders.length})</h3>
            <div className="divide-y divide-[#F2EFE9] max-h-96 overflow-y-auto">
              {surrenders.map((s) => (
                <div key={s.id} className="py-2.5 text-xs flex justify-between gap-2">
                  <div>
                    <p className="font-bold text-[#3D3226]">{s.animalName || s.animalType}</p>
                    <p className="text-[#7A7167]">{s.city} — {s.requesterName}</p>
                  </div>
                  <span className="text-[10px] font-bold text-[#5B4D3F]">{s.status}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
