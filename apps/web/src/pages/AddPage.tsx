import { CheckCircle2, Loader2, Plus, Sparkles } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuthGate } from '../components/AuthGate';
import { PageHeading } from '../components/PageHeading';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ApiError } from '../lib/api';
import { CITIES, KIND_META, categoriesForKind } from '../lib/categories';
import { useCreateBusiness } from '../lib/queries';
import type { BusinessKind } from '../types';

export function AddPage() {
  const { status } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const createBusiness = useCreateBusiness();

  const [kind, setKind] = useState<BusinessKind>('store');
  const [name, setName] = useState('');
  const [category, setCategory] = useState(categoriesForKind('store')[0]);
  const [city, setCity] = useState('طرابلس');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [website, setWebsite] = useState('');
  const [description, setDescription] = useState('');
  const [openingHours, setOpeningHours] = useState('');
  const [error, setError] = useState<string | null>(null);

  if (status !== 'authenticated') {
    return (
      <div className="page add-page">
        <PageHeading
          title="أضف نشاطك"
          subtitle="متجر، مكان، أو خدمة — مجانًا"
          icon={Plus}
        />
        <AuthGate />
      </div>
    );
  }

  const changeKind = (value: BusinessKind) => {
    setKind(value);
    setCategory(categoriesForKind(value)[0]);
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (name.trim().length < 2) {
      setError('اكتب اسم النشاط (حرفان على الأقل).');
      return;
    }
    if (!category || !city) {
      setError('اختر التصنيف والمدينة.');
      return;
    }
    if (!phone.trim() && !whatsapp.trim() && !website.trim()) {
      setError('أضف وسيلة تواصل واحدة على الأقل: هاتف، واتساب، أو موقع.');
      return;
    }

    const contacts: Record<string, string> = {};
    if (phone.trim()) contacts.phone = phone.trim();
    if (whatsapp.trim()) contacts.whatsapp = whatsapp.trim();
    if (website.trim()) contacts.website = website.trim();

    try {
      const result = await createBusiness.mutateAsync({
        kind,
        name: name.trim(),
        category,
        city,
        address: address.trim() || null,
        description: description.trim() || null,
        openingHours: openingHours.trim() || null,
        contacts,
      });
      toast('تمت إضافة نشاطك بنجاح', 'success');
      navigate(`/business/${result.business.slug || result.business.id}`);
    } catch (submitError) {
      const message =
        submitError instanceof ApiError
          ? submitError.message
          : 'تعذّر إضافة النشاط. حاول مجددًا.';
      setError(message);
      toast(message, 'error');
    }
  };

  const KindIcon = KIND_META[kind].icon;
  const categories = categoriesForKind(kind);

  return (
    <div className="page add-page">
      <PageHeading
        title="أضف نشاطك"
        subtitle="متجر، مكان، أو خدمة — مجانًا"
        icon={Plus}
      />

      <div className="add-intro">
        <span className="add-intro-icon" aria-hidden="true">
          <Sparkles size={20} />
        </span>
        <div>
          <strong>ظهور مجاني في دليل مزاج</strong>
          <p>أضف بياناتك الأساسية، وستظهر صفحتك مباشرة ليقيمها المستخدمون.</p>
        </div>
      </div>

      <div className="segmented" role="group" aria-label="نوع النشاط">
        {(Object.keys(KIND_META) as BusinessKind[]).map((item) => {
          const Icon = KIND_META[item].icon;
          return (
            <button
              key={item}
              type="button"
              className={`segment ${kind === item ? 'is-active' : ''}`}
              onClick={() => changeKind(item)}
              aria-pressed={kind === item}
            >
              <Icon size={18} />
              {KIND_META[item].label}
            </button>
          );
        })}
      </div>

      <form className="form-card" onSubmit={submit}>
        <div className="form-section-title">
          <KindIcon size={19} />
          بيانات {KIND_META[kind].label}
        </div>

        <label className="field">
          <span>الاسم *</span>
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder={`اسم ${KIND_META[kind].label}...`}
            maxLength={80}
            required
          />
        </label>

        <div className="form-grid">
          <label className="field">
            <span>التصنيف *</span>
            <select value={category} onChange={(event) => setCategory(event.target.value)} required>
              {categories.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>المدينة *</span>
            <select value={city} onChange={(event) => setCity(event.target.value)} required>
              {CITIES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="field">
          <span>العنوان</span>
          <input
            value={address}
            onChange={(event) => setAddress(event.target.value)}
            placeholder="الشارع أو الحي..."
            maxLength={200}
          />
        </label>

        <label className="field">
          <span>ساعات العمل</span>
          <input
            value={openingHours}
            onChange={(event) => setOpeningHours(event.target.value)}
            placeholder="مثال: يوميًا 9:00 ص — 9:00 م"
            maxLength={200}
          />
        </label>

        <label className="field">
          <span>الوصف</span>
          <textarea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="عرّف الناس بنشاطك في سطرين..."
            rows={4}
            maxLength={2000}
          />
        </label>

        <div className="form-section-title form-section-title-spaced">
          <CheckCircle2 size={19} />
          وسائل التواصل
        </div>
        <p className="form-hint">أضف وسيلة واحدة على الأقل. ستظهر للزوار للتواصل معك.</p>

        <label className="field">
          <span>رقم الهاتف</span>
          <input
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
            placeholder="09xxxxxxxx"
            inputMode="tel"
            maxLength={40}
          />
        </label>

        <label className="field">
          <span>واتساب</span>
          <input
            value={whatsapp}
            onChange={(event) => setWhatsapp(event.target.value)}
            placeholder="2189xxxxxxxx"
            inputMode="tel"
            maxLength={40}
          />
        </label>

        <label className="field">
          <span>الموقع الإلكتروني</span>
          <input
            value={website}
            onChange={(event) => setWebsite(event.target.value)}
            placeholder="https://example.com"
            inputMode="url"
            maxLength={300}
          />
        </label>

        {error && <div className="form-error">{error}</div>}

        <button type="submit" className="btn btn-primary btn-block" disabled={createBusiness.isPending}>
          {createBusiness.isPending ? (
            <>
              <Loader2 size={18} className="spin" />
              جارٍ النشر...
            </>
          ) : (
            <>
              <Plus size={18} />
              نشر النشاط
            </>
          )}
        </button>
        <p className="form-terms">
          بنشرك النشاط تؤكد أن البيانات صحيحة وأن لك الحق في نشرها.
        </p>
      </form>
    </div>
  );
}
