import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { dataService } from '../services/dataService';
import {
  SYRIAN_GOVERNORATES,
  SurrenderRequest,
  SurrenderStatus,
} from '../types';
import { formatPhoneForContact } from '../utils/countryData';
import {
  ArrowRight,
  Upload,
  X,
  CheckCircle2,
  AlertCircle,
  Phone,
  MessageCircle,
  MapPin,
  Shield,
} from 'lucide-react';

interface SurrenderRequestPageProps {
  onBack: () => void;
  onSuccess?: () => void;
  mode?: 'submit' | 'inbox';
}

const SURRENDER_STATUS_LABELS: Record<SurrenderStatus, { label: string; cls: string }> = {
  pending: { label: 'قيد الانتظار', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  in_review: { label: 'قيد المراجعة', cls: 'bg-blue-50 text-blue-800 border-blue-200' },
  accepted: { label: 'تم قبوله', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  declined: { label: 'تعذر الاستلام حالياً', cls: 'bg-stone-100 text-stone-700 border-stone-200' },
  completed: { label: 'تم التسليم', cls: 'bg-emerald-100 text-emerald-900 border-emerald-300' },
};

export const SurrenderRequestPage: React.FC<SurrenderRequestPageProps> = ({
  onBack,
  onSuccess,
  mode = 'submit',
}) => {
  const { user, responderProfile, isApprovedAssociation, isAdmin } = useAuth();
  const canViewInbox = isApprovedAssociation || isAdmin;
  const [activeTab, setActiveTab] = useState<'submit' | 'inbox'>(
    mode === 'inbox' && canViewInbox ? 'inbox' : 'submit'
  );

  // Form state (auto-filled from authenticated user profile)
  const [animalType, setAnimalType] = useState<'dog' | 'cat' | 'bird' | 'other'>('cat');
  const [animalName, setAnimalName] = useState('');
  const [breed, setBreed] = useState('');
  const [age, setAge] = useState('');
  const [sex, setSex] = useState<'male' | 'female' | 'unknown'>('unknown');
  const [healthCondition, setHealthCondition] = useState('');
  const [isVaccinated, setIsVaccinated] = useState(false);
  const [isNeutered, setIsNeutered] = useState(false);
  const [reason, setReason] = useState('');
  const [urgency, setUrgency] = useState<'normal' | 'urgent'>('normal');
  const [governorate, setGovernorate] = useState(user?.governorate || 'damascus');
  const [city, setCity] = useState(user?.city || 'دمشق');
  const [neighborhood, setNeighborhood] = useState(user?.neighborhood || '');
  const [contactPhone, setContactPhone] = useState(user?.phone || '');
  const [photos, setPhotos] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedRequest, setSubmittedRequest] = useState<SurrenderRequest | null>(null);

  // Inbox state (approved associations / admin)
  const [requests, setRequests] = useState<SurrenderRequest[]>([]);
  const [noteByReq, setNoteByReq] = useState<Record<string, string>>({});

  useEffect(() => {
    if (user?.phone && !contactPhone) setContactPhone(user.phone);
    if (user?.governorate) setGovernorate(user.governorate);
    if (user?.city) setCity(user.city);
  }, [user]);

  useEffect(() => {
    if (activeTab === 'inbox' && canViewInbox) {
      dataService.getSurrenderRequests().then((all) => {
        if (isAdmin) {
          setRequests(all);
        } else if (responderProfile) {
          const govs = responderProfile.governoratesServed || [];
          const cities = (responderProfile.citiesServed || []).map((c) => c.trim().toLowerCase());
          setRequests(
            all.filter((r) => {
              const govOk = govs.length === 0 || govs.includes(r.governorate);
              const cityOk =
                cities.length === 0 || cities.includes((r.city || '').trim().toLowerCase());
              return govOk && cityOk;
            })
          );
        }
      });
    }
  }, [activeTab, canViewInbox, isAdmin, responderProfile]);

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList) return;
    const files: File[] = [];
    for (let i = 0; i < fileList.length && files.length < 4 - photos.length; i++) {
      const f = fileList.item(i);
      if (f) files.push(f);
    }
    files.forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setPhotos((prev) => [...prev, reader.result as string].slice(0, 4));
        }
      };
      reader.readAsDataURL(file);
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!user) {
      setError('يرجى تسجيل الدخول لإرسال طلب التخلي.');
      return;
    }
    if (!reason.trim()) {
      setError('يرجى توضيح سبب طلب التخلي عن الحيوان.');
      return;
    }
    if (!contactPhone.trim()) {
      setError('يرجى إدخال رقم هاتف صالح للتواصل.');
      return;
    }

    setSubmitting(true);
    const composedHealthNotes = [
      healthCondition.trim() || 'جيدة',
      breed.trim() ? `السلالة: ${breed.trim()}` : '',
      sex === 'male' ? 'ذكر' : sex === 'female' ? 'أنثى' : '',
      isVaccinated ? 'مطعّم' : 'غير مطعّم',
      isNeutered ? 'معقّم' : 'غير معقّم',
      urgency === 'urgent' ? 'عاجل' : '',
    ]
      .filter(Boolean)
      .join(' | ');

    const res = await dataService.createSurrenderRequest({
      userId: user.id,
      requesterName: user.fullName || 'مواطن',
      requesterPhone: contactPhone.trim(),
      animalType,
      animalName: animalName.trim() || undefined,
      ageText: age.trim() || undefined,
      healthNotes: composedHealthNotes,
      reason: reason.trim(),
      governorate,
      city: city.trim(),
      neighborhood: neighborhood.trim() || undefined,
      photos,
    });
    setSubmitting(false);

    if (res.success && res.request) {
      setSubmittedRequest(res.request);
      if (onSuccess) onSuccess();
    } else {
      setError(res.error || 'تعذر إرسال الطلب.');
    }
  };

  const handleAssociationAction = async (reqId: string, nextStatus: SurrenderStatus) => {
    const note = (noteByReq[reqId] || '').trim();
    const ok = await dataService.updateSurrenderRequestStatus(
      reqId,
      nextStatus,
      responderProfile ? { id: responderProfile.id, name: responderProfile.name } : undefined,
      note || undefined
    );
    if (ok) {
      setRequests((prev) =>
        prev.map((r) =>
          r.id === reqId
            ? {
                ...r,
                status: nextStatus,
                handlingAssociationId: responderProfile?.id || r.handlingAssociationId,
                handlingAssociationName: responderProfile?.name || r.handlingAssociationName,
                associationNotes: note || r.associationNotes,
              }
            : r
        )
      );
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 py-6 space-y-5" dir="rtl">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#5B4D3F] hover:text-[#3D3226]"
        >
          <ArrowRight className="w-4 h-4" />
          <span>رجوع</span>
        </button>

        {canViewInbox && (
          <div className="inline-flex bg-[#F5F2ED] border border-[#E5E1D8] rounded-xl p-1 gap-1">
            <button
              type="button"
              onClick={() => setActiveTab('inbox')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                activeTab === 'inbox' ? 'bg-white text-[#3D3226] shadow-xs' : 'text-[#7A7167]'
              }`}
            >
              الطلبات الواردة
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('submit')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                activeTab === 'submit' ? 'bg-white text-[#3D3226] shadow-xs' : 'text-[#7A7167]'
              }`}
            >
              تقديم طلب
            </button>
          </div>
        )}
      </div>

      {activeTab === 'submit' ? (
        submittedRequest ? (
          <div className="bg-white rounded-2xl border border-[#E5E1D8] p-8 text-center space-y-4">
            <div className="w-14 h-14 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 mx-auto flex items-center justify-center">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <h2 className="text-lg font-bold text-[#3D3226]">تم إرسال طلب التخلي بسرية</h2>
            <p className="text-xs sm:text-sm text-[#7A7167] max-w-md mx-auto leading-relaxed">
              تم توجيه طلبك بشكل خاص إلى الجمعيات المعتمدة في {submittedRequest.city}. لن يُنشر هذا الطلب على الخريطة العامة أو في قسم التبني العام.
            </p>
            <button
              type="button"
              onClick={onBack}
              className="px-6 py-2.5 rounded-xl bg-[#5B4D3F] hover:bg-[#473C31] text-white text-xs font-bold"
            >
              العودة إلى لوحتي
            </button>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="bg-white rounded-2xl border border-[#E5E1D8] p-5 sm:p-6 space-y-5"
          >
            <div className="border-b border-[#F2EFE9] pb-4 space-y-1">
              <h1 className="text-lg font-bold text-[#3D3226]">طلب التخلي عن حيوان</h1>
              <p className="text-xs text-[#7A7167] flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-[#D4A373] shrink-0" />
                <span>يُرسل هذا الطلب بشكل خاص ومباشر إلى الجمعيات المعتمدة في مدينتك فقط.</span>
              </p>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#5B4D3F] mb-1">نوع الحيوان *</label>
                <select
                  value={animalType}
                  onChange={(e) => setAnimalType(e.target.value as any)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E5E1D8] text-xs bg-white"
                >
                  <option value="cat">قطة</option>
                  <option value="dog">كلب</option>
                  <option value="bird">طائر</option>
                  <option value="other">حيوان آخر</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#5B4D3F] mb-1">اسم الحيوان (اختياري)</label>
                <input
                  type="text"
                  value={animalName}
                  onChange={(e) => setAnimalName(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E5E1D8] text-xs"
                  placeholder="إن كان للحيوان اسم"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#5B4D3F] mb-1">السلالة (اختياري)</label>
                <input
                  type="text"
                  value={breed}
                  onChange={(e) => setBreed(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E5E1D8] text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#5B4D3F] mb-1">العمر التقريبي</label>
                <input
                  type="text"
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  placeholder="مثال: 6 أشهر، سنتان"
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E5E1D8] text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#5B4D3F] mb-1">الجنس</label>
                <select
                  value={sex}
                  onChange={(e) => setSex(e.target.value as any)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E5E1D8] text-xs bg-white"
                >
                  <option value="unknown">غير معروف</option>
                  <option value="male">ذكر</option>
                  <option value="female">أنثى</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#5B4D3F] mb-1">درجة الاستعجال</label>
                <select
                  value={urgency}
                  onChange={(e) => setUrgency(e.target.value as any)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E5E1D8] text-xs bg-white"
                >
                  <option value="normal">عادي</option>
                  <option value="urgent">عاجل</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-4 text-xs text-[#5B4D3F]">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isVaccinated}
                  onChange={(e) => setIsVaccinated(e.target.checked)}
                />
                <span>الحيوان مطعّم</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isNeutered}
                  onChange={(e) => setIsNeutered(e.target.checked)}
                />
                <span>الحيوان معقّم</span>
              </label>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#5B4D3F] mb-1">الحالة الصحية</label>
              <input
                type="text"
                value={healthCondition}
                onChange={(e) => setHealthCondition(e.target.value)}
                placeholder="جيدة، يحتاج متابعة، يتناول علاج..."
                className="w-full px-3 py-2.5 rounded-xl border border-[#E5E1D8] text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#5B4D3F] mb-1">سبب طلب التخلي *</label>
              <textarea
                required
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="اشرح الظروف التي تدفعك لطلب مساعدة الجمعية..."
                className="w-full px-3 py-2.5 rounded-xl border border-[#E5E1D8] text-xs"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#5B4D3F] mb-1">المحافظة *</label>
                <select
                  value={governorate}
                  onChange={(e) => {
                    setGovernorate(e.target.value);
                    const gov = SYRIAN_GOVERNORATES.find((g) => g.id === e.target.value);
                    if (gov?.majorCities[0]) setCity(gov.majorCities[0].nameAr);
                  }}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E5E1D8] text-xs bg-white"
                >
                  {SYRIAN_GOVERNORATES.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.nameAr}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#5B4D3F] mb-1">المدينة *</label>
                <input
                  type="text"
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E5E1D8] text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#5B4D3F] mb-1">رقم التواصل *</label>
                <input
                  type="tel"
                  required
                  dir="ltr"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="+963..."
                  className="w-full px-3 py-2.5 rounded-xl border border-[#E5E1D8] text-xs font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-[#5B4D3F] mb-1">الحي / المنطقة (اختياري)</label>
              <input
                type="text"
                value={neighborhood}
                onChange={(e) => setNeighborhood(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-[#E5E1D8] text-xs"
              />
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-bold text-[#5B4D3F]">صور الحيوان (حتى 4 صور)</label>
              <div className="flex flex-wrap gap-2">
                {photos.map((src, i) => (
                  <div key={i} className="relative w-20 h-20 rounded-xl overflow-hidden border border-[#E5E1D8]">
                    <img src={src} alt="" className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setPhotos((prev) => prev.filter((_, idx) => idx !== i))}
                      className="absolute top-1 left-1 w-5 h-5 rounded-full bg-black/70 text-white flex items-center justify-center"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
                {photos.length < 4 && (
                  <label className="w-20 h-20 rounded-xl border border-dashed border-[#D4A373] bg-[#FAF8F5] flex flex-col items-center justify-center text-[#7A7167] cursor-pointer hover:bg-[#F5F2ED]">
                    <Upload className="w-4 h-4 mb-1" />
                    <span className="text-[10px]">رفع صورة</span>
                    <input type="file" accept="image/*" multiple className="hidden" onChange={handlePhotoUpload} />
                  </label>
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-[#5B4D3F] hover:bg-[#473C31] text-white text-xs font-bold transition disabled:opacity-50"
            >
              {submitting ? 'جاري إرسال الطلب...' : 'إرسال طلب التخلي للجمعيات المعتمدة'}
            </button>
          </form>
        )
      ) : (
        <div className="space-y-3">
          <div className="bg-white rounded-2xl border border-[#E5E1D8] p-4">
            <h2 className="text-base font-bold text-[#3D3226]">طلبات التخلي الواردة</h2>
            <p className="text-xs text-[#7A7167] mt-0.5">
              طلبات خاصة موجّهة إلى الجمعيات المعتمدة في نطاقكم الجغرافي.
            </p>
          </div>
          {requests.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#E5E1D8] p-10 text-center text-xs text-[#7A7167]">
              لا توجد طلبات تخلي واردة حالياً.
            </div>
          ) : (
            requests.map((req) => {
              const st = SURRENDER_STATUS_LABELS[req.status] || SURRENDER_STATUS_LABELS.pending;
              const contact = formatPhoneForContact(req.requesterPhone);
              return (
                <div
                  key={req.id}
                  className="bg-white rounded-2xl border border-[#E5E1D8] p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-[#3D3226]">
                        {req.animalName || req.animalType} {req.ageText ? `— ${req.ageText}` : ''}
                      </h3>
                      <p className="text-xs text-[#7A7167] flex items-center gap-1 mt-0.5">
                        <MapPin className="w-3 h-3" />
                        <span>
                          {req.city}
                          {req.neighborhood ? ` - ${req.neighborhood}` : ''}
                        </span>
                      </p>
                    </div>
                    <span className={`px-2 py-0.5 rounded-md border text-[11px] font-bold ${st.cls}`}>
                      {st.label}
                    </span>
                  </div>

                  <p className="text-xs text-[#3D3226] leading-relaxed">
                    <strong>السبب:</strong> {req.reason}
                  </p>
                  <p className="text-xs text-[#7A7167]">
                    <strong>الحالة الصحية والتفاصيل:</strong> {req.healthNotes || 'غير محددة'}
                  </p>

                  {req.photos && req.photos.length > 0 && (
                    <div className="flex gap-2 overflow-x-auto">
                      {req.photos.map((p, idx) => (
                        <img
                          key={idx}
                          src={p}
                          alt=""
                          className="w-16 h-16 rounded-lg object-cover border border-[#E5E1D8] shrink-0"
                        />
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#F2EFE9] text-xs">
                    <span className="text-[#5B4D3F] font-semibold">
                      مقدم الطلب: {req.requesterName || 'غير متوفر'}
                    </span>
                    {contact ? (
                      <div className="flex items-center gap-2">
                        <a
                          href={contact.telHref}
                          className="px-2.5 py-1 rounded-lg bg-[#5B4D3F] text-white font-bold inline-flex items-center gap-1"
                        >
                          <Phone className="w-3 h-3" />
                          <span>اتصال</span>
                        </a>
                        <a
                          href={contact.whatsappHref}
                          target="_blank"
                          rel="noreferrer"
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold inline-flex items-center gap-1"
                        >
                          <MessageCircle className="w-3 h-3" />
                          <span>واتساب</span>
                        </a>
                      </div>
                    ) : (
                      <span className="text-stone-400">غير متوفر</span>
                    )}
                  </div>

                  <div className="space-y-2 pt-2 border-t border-[#F2EFE9]">
                    <input
                      type="text"
                      value={noteByReq[req.id] ?? req.associationNotes ?? ''}
                      onChange={(e) =>
                        setNoteByReq((prev) => ({ ...prev, [req.id]: e.target.value }))
                      }
                      placeholder="ملاحظة أو رد للجمعية..."
                      className="w-full px-3 py-2 rounded-xl border border-[#E5E1D8] text-xs"
                    />
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handleAssociationAction(req.id, 'in_review')}
                        className="px-3 py-1.5 rounded-lg bg-blue-50 text-blue-800 border border-blue-200 text-xs font-bold"
                      >
                        قيد المراجعة
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAssociationAction(req.id, 'accepted')}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold"
                      >
                        قبول الطلب
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAssociationAction(req.id, 'declined')}
                        className="px-3 py-1.5 rounded-lg bg-stone-100 text-stone-700 border border-stone-200 text-xs font-bold"
                      >
                        اعتذار
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
