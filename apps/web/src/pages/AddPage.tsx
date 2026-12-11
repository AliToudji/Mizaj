import { useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  ImagePlus,
  Loader2,
  MapPin,
  Plus,
  Sparkles,
  X,
} from 'lucide-react';
import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { AuthGate } from '../components/AuthGate';
import { LocationPicker, type Coordinates } from '../components/LocationPicker';
import { PageHeading } from '../components/PageHeading';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { ApiError, api } from '../lib/api';
import { CITIES, KIND_META, categoriesForKind } from '../lib/categories';
import { prepareImage, type PreparedImage } from '../lib/images';
import { useCreateBusiness, useMeta } from '../lib/queries';
import type { BusinessKind } from '../types';

export function AddPage() {
  const { status } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const createBusiness = useCreateBusiness();
  const { data: meta } = useMeta();

  const [kind, setKind] = useState<BusinessKind>('store');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('');
  const [city, setCity] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [website, setWebsite] = useState('');
  const [description, setDescription] = useState('');
  const [openingHours, setOpeningHours] = useState('');
  const [coordinates, setCoordinates] = useState<Coordinates | null>(null);
  const [image, setImage] = useState<PreparedImage | null>(null);
  const [preparingImage, setPreparingImage] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const categoriesFor = (value: BusinessKind): string[] => {
    const dynamic =
      meta?.kindCategories
        ?.filter((item) => item.kind === value)
        .map((item) => item.category) ?? [];
    return dynamic.length > 0 ? dynamic : categoriesForKind(value);
  };

  const citiesFor = (value: BusinessKind): string[] => {
    const dynamic =
      meta?.kindCities?.filter((item) => item.kind === value).map((item) => item.city) ?? [];
    return dynamic.length > 0 ? dynamic : CITIES;
  };

  const categories = categoriesFor(kind);
  const cities = citiesFor(kind);

  useEffect(() => {
    if (!category && meta) {
      setCategory(categoriesFor(kind)[0] ?? '');
    }
  }, [category, kind, meta]);

  useEffect(() => {
    if (!city && meta) {
      setCity(citiesFor(kind)[0] ?? '');
    }
  }, [city, kind, meta]);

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
    setCategory(categoriesFor(value)[0] ?? '');
  };

  const pickImage = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setPreparingImage(true);
    setError(null);
    try {
      const prepared = await prepareImage(file);
      setImage(prepared);
    } catch (imageError) {
      const message =
        imageError instanceof Error ? imageError.message : 'تعذّر تجهيز الصورة.';
      setError(message);
      toast(message, 'error');
    } finally {
      setPreparingImage(false);
    }
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (name.trim().length < 2) {
      setError('اكتب اسم النشاط (حرفان على الأقل).');
      return;
    }
    if (category.trim().length < 2) {
      setError('اكتب التصنيف أو اختره من الاقتراحات.');
      return;
    }
    if (city.trim().length < 2) {
      setError('اكتب المدينة أو اخترها من الاقتراحات.');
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
        category: category.trim(),
        city: city.trim(),
        address: address.trim() || null,
        description: description.trim() || null,
        openingHours: openingHours.trim() || null,
        contacts,
        latitude: coordinates?.latitude ?? null,
        longitude: coordinates?.longitude ?? null,
      });

      let imageFailed = false;
      if (image) {
        try {
          await api.uploadBusinessImage(result.business.id, {
            dataUrl: image.dataUrl,
            caption: null,
          });
          void queryClient.invalidateQueries({ queryKey: ['business'] });
          void queryClient.invalidateQueries({ queryKey: ['home'] });
        } catch {
          imageFailed = true;
        }
      }

      toast(
        imageFailed
          ? 'تمت إضافة النشاط، لكن تعذّر رفع الصورة. يمكنك إضافتها من صفحة النشاط.'
          : 'تمت إضافة نشاطك بنجاح',
        imageFailed ? 'info' : 'success',
      );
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
            <input
              list="category-options"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
              placeholder="اكتب أو اختر التصنيف"
              maxLength={40}
              required
            />
            <datalist id="category-options">
              {categories.map((item) => (
                <option key={item} value={item} />
              ))}
            </datalist>
          </label>
          <label className="field">
            <span>المدينة *</span>
            <input
              list="city-options"
              value={city}
              onChange={(event) => setCity(event.target.value)}
              placeholder="اكتب أو اختر المدينة"
              maxLength={40}
              required
            />
            <datalist id="city-options">
              {cities.map((item) => (
                <option key={item} value={item} />
              ))}
            </datalist>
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

        <div className="form-section-title form-section-title-spaced">
          <MapPin size={19} />
          موقع النشاط
        </div>
        <p className="form-hint">
          حدد موقعك على الخريطة ليظهر للناس ويمكنهم فتح الاتجاهات مباشرة.
        </p>
        <LocationPicker
          value={coordinates}
          onChange={setCoordinates}
          onClear={() => setCoordinates(null)}
          city={city}
        />

        <div className="form-section-title form-section-title-spaced">
          <ImagePlus size={19} />
          صورة النشاط
        </div>
        <p className="form-hint">
          صورة واحدة واضحة تكفي. تُضغط تلقائيًا قبل الرفع، ويمكنك إضافة المزيد من صفحة النشاط.
        </p>
        {image ? (
          <div className="upload-preview">
            <img src={image.dataUrl} alt="معاينة صورة النشاط" />
            <div className="upload-preview-info">
              <strong>{image.originalName}</strong>
              <span>
                {image.width} × {image.height} · جاهزة للرفع
              </span>
            </div>
            <button
              type="button"
              className="icon-button"
              onClick={() => setImage(null)}
              aria-label="إزالة الصورة"
            >
              <X size={18} />
            </button>
          </div>
        ) : (
          <label className={`upload-drop ${preparingImage ? 'is-busy' : ''}`}>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              hidden
              onChange={(event) => void pickImage(event)}
              disabled={preparingImage}
            />
            {preparingImage ? (
              <Loader2 size={24} className="spin" />
            ) : (
              <ImagePlus size={24} />
            )}
            <strong>{preparingImage ? 'جارٍ تجهيز الصورة...' : 'اختر صورة من الجهاز'}</strong>
            <span>JPG أو PNG أو WebP — حتى 20 ميغابايت</span>
          </label>
        )}

        <label className="field field-spaced">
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
          بنشرك النشاط تؤكد أن البيانات صحيحة وأن لك الحق في نشر الصور.
        </p>
      </form>
    </div>
  );
}
