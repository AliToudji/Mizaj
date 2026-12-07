import { Heart, MapPin, MessageCircle, Search, Send, ShieldCheck, Sparkles, Store } from 'lucide-react';
import { PageHeading } from '../components/PageHeading';
import { openTelegramLink } from '../lib/telegram';

const features = [
  {
    icon: Store,
    title: 'متاجر وشركات',
    text: 'اكتشف المحلات والشركات القريبة، وتواصل معها مباشرة عبر الهاتف أو واتساب.',
  },
  {
    icon: MapPin,
    title: 'أماكن ووجهات',
    text: 'مقاهي، مطاعم، حدائق، وفنادق — مع تقييمات حقيقية من زوار حقيقيين.',
  },
  {
    icon: Sparkles,
    title: 'خدمات موثوقة',
    text: 'صحة، جمال، صيانة، وتعليم — اقرأ التجارب قبل أن تختار.',
  },
  {
    icon: MessageCircle,
    title: 'مراجعات صادقة',
    text: 'كل مستخدم يقيّم نشاطًا مرة واحدة، ويمكنه تعديل مراجعته أو حذفها.',
  },
  {
    icon: Heart,
    title: 'مفضلة شخصية',
    text: 'احفظ ما يعجبك وارجع إليه بسرعة من حسابك المرتبط بتلغرام.',
  },
  {
    icon: ShieldCheck,
    title: 'خصوصية أولًا',
    text: 'لا نطلب كلمة مرور. الهوية من تلغرام فقط، وصورتك تُعرض من تلغرام ولا تُخزَّن عندنا.',
  },
];

export function AboutPage() {
  return (
    <div className="page about-page">
      <PageHeading title="حول مزاج" subtitle="دليل اجتماعي للأعمال والخدمات" icon={Search} />

      <section className="about-hero">
        <div className="about-mark" aria-hidden="true">
          م
        </div>
        <h1>مزاج</h1>
        <p>
          مزاج تطبيق مصغّر داخل تلغرام يساعدك على اكتشاف المتاجر والأماكن والخدمات في مدينتك،
          وقراءة تجارب الناس قبل أن تختار.
        </p>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => openTelegramLink('https://t.me/Mizaj_review_bot')}
        >
          <Send size={18} />
          افتح مزاج في تلغرام
        </button>
      </section>

      <section className="about-features">
        {features.map((feature) => {
          const Icon = feature.icon;
          return (
            <div key={feature.title} className="about-feature">
              <span className="about-feature-icon" aria-hidden="true">
                <Icon size={21} />
              </span>
              <div>
                <strong>{feature.title}</strong>
                <p>{feature.text}</p>
              </div>
            </div>
          );
        })}
      </section>

      <section className="info-card about-note">
        <h2>كيف يعمل؟</h2>
        <ol className="about-steps">
          <li>افتح التطبيق من بوت مزاج في تلغرام.</li>
          <li>يُنشأ حسابك تلقائيًا من بيانات تلغرام، مع اسمك وصورتك.</li>
          <li>تصفّح، ابحث، أضف نشاطك، وشارك تجاربك بمراجعة صادقة.</li>
        </ol>
      </section>

      <footer className="home-footer">
        <span>مزاج</span>
        <span className="dot" aria-hidden="true">·</span>
        <span>صُنع بحب للمجتمع الليبي</span>
      </footer>
    </div>
  );
}
