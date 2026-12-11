import {
  ArrowUpRight,
  BadgeCheck,
  Code2,
  Compass,
  Github,
  Heart,
  MapPin,
  MessageCircle,
  Send,
  ShieldCheck,
  Sparkles,
  Store,
  Users,
} from 'lucide-react';
import logo from '../assets/mazaj-logo.png';
import mark from '../assets/mazaj-mark.png';
import { PageHeading } from '../components/PageHeading';
import { openTelegramLink } from '../lib/telegram';

const BOT_URL = 'https://t.me/Mizaj_review_bot';
const REPO_URL = 'https://github.com/AliToudji/Mizaj';
const DEV_URL = 'https://github.com/AliToudji';

const values = [
  {
    icon: BadgeCheck,
    title: 'تجارب من حسابات حقيقية',
    text: 'كل مراجعة مرتبطة بحساب تلغرام، ويمكن لصاحبها تعديلها أو حذفها.',
  },
  {
    icon: ShieldCheck,
    title: 'خصوصية بلا كلمات مرور',
    text: 'الدخول عبر تلغرام فقط. لا نطلب كلمة مرور، ولا نعرض بياناتك خارج التطبيق.',
  },
  {
    icon: Compass,
    title: 'اكتشاف محلي',
    text: 'متاجر وأماكن وخدمات في مدينتك، مع خريطة تساعدك على الوصول.',
  },
];

const features = [
  {
    icon: Store,
    title: 'متاجر وشركات',
    text: 'اكتشف المحلات والشركات القريبة، وتواصل معها مباشرة عبر الهاتف أو واتساب.',
  },
  {
    icon: MapPin,
    title: 'أماكن ووجهات',
    text: 'مقاهي، مطاعم، حدائق، وفنادق — مع تقييمات من زوار حقيقيين.',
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
    icon: Users,
    title: 'خريطة ومتابعة',
    text: 'استكشف الأماكن على الخريطة، وتابع الأشخاص الذين تثق بتجاربهم.',
  },
];

const steps = [
  {
    title: 'افتح البوت',
    text: 'ابدأ من بوت مزاج داخل تلغرام.',
  },
  {
    title: 'حسابك جاهز',
    text: 'يُنشأ حسابك تلقائيًا من بيانات تلغرام، دون كلمة مرور.',
  },
  {
    title: 'اكتشف وشارك',
    text: 'تصفّح، أضف نشاطك، واكتب مراجعة صادقة.',
  },
];

export function AboutPage() {
  const year = new Date().getFullYear();

  return (
    <div className="page about-page">
      <PageHeading title="حول مزاج" subtitle="دليل اجتماعي للأعمال والخدمات" icon={Compass} />

      <section className="about-brand" aria-labelledby="about-brand-title">
        <div className="about-brand-art">
          <img
            src={logo}
            alt="شعار مزاج: نجمة برتقالية تحمل حرف A، وتحته اسم MAZAJ BY ALI"
            width={472}
            height={665}
          />
        </div>
        <div className="about-brand-copy">
          <span className="about-kicker">
            <BadgeCheck size={14} aria-hidden="true" />
            علامة المشروع
          </span>
          <h2 id="about-brand-title">مزاج</h2>
          <p>
            دليل اجتماعي داخل تلغرام لاكتشاف المتاجر والأماكن والخدمات، وقراءة تجارب حقيقية
            قبل الاختيار.
          </p>
          <ul className="about-facts" aria-label="مزايا سريعة">
            <li>
              <Send size={13} aria-hidden="true" />
              داخل تلغرام
            </li>
            <li>
              <ShieldCheck size={13} aria-hidden="true" />
              بدون كلمة مرور
            </li>
            <li>
              <Code2 size={13} aria-hidden="true" />
              مفتوح المصدر
            </li>
          </ul>
          <div className="about-brand-actions">
            <button
              type="button"
              className="about-btn-primary"
              onClick={() => openTelegramLink(BOT_URL)}
            >
              <Send size={17} aria-hidden="true" />
              افتح مزاج
            </button>
            <a className="about-link-btn" href={REPO_URL} target="_blank" rel="noreferrer noopener">
              <Github size={17} aria-hidden="true" />
              الكود المصدري
              <ArrowUpRight size={14} aria-hidden="true" />
            </a>
          </div>
        </div>
      </section>

      <section className="about-section" aria-labelledby="about-values-title">
        <div className="about-section-head">
          <h2 id="about-values-title">ما نؤمن به</h2>
          <p>مبادئ واضحة تحكم التجربة</p>
        </div>
        <div className="about-values">
          {values.map((value) => {
            const Icon = value.icon;
            return (
              <article key={value.title} className="about-value">
                <span className="about-value-icon" aria-hidden="true">
                  <Icon size={20} />
                </span>
                <div>
                  <strong>{value.title}</strong>
                  <p>{value.text}</p>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section className="about-section" aria-labelledby="about-features-title">
        <div className="about-section-head">
          <h2 id="about-features-title">ماذا تجد في مزاج؟</h2>
          <p>كل ما تحتاجه لاكتشاف مكانك القادم</p>
        </div>
        <div className="about-features">
          {features.map((feature) => {
            const Icon = feature.icon;
            return (
              <article key={feature.title} className="about-feature">
                <span className="about-feature-icon" aria-hidden="true">
                  <Icon size={20} />
                </span>
                <div>
                  <strong>{feature.title}</strong>
                  <p>{feature.text}</p>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section className="about-section" aria-labelledby="about-how-title">
        <div className="about-section-head">
          <h2 id="about-how-title">كيف يعمل؟</h2>
          <p>ثلاث خطوات فقط</p>
        </div>
        <ol className="about-steps">
          {steps.map((step, index) => (
            <li key={step.title} className="about-step">
              <span className="about-step-num" aria-hidden="true">
                {index + 1}
              </span>
              <div>
                <strong>{step.title}</strong>
                <p>{step.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section className="about-maker" aria-labelledby="about-maker-title">
        <div className="about-maker-avatar" aria-hidden="true">
          <img src={mark} alt="" width={42} height={42} />
        </div>
        <div className="about-maker-body">
          <span className="about-kicker">
            <Code2 size={14} aria-hidden="true" />
            المطور
          </span>
          <h2 id="about-maker-title">
            توجي علي <span dir="ltr">Toudji Ali</span>
          </h2>
          <p>مطوّر مزاج. المشروع مفتوح المصدر، ويمكنك متابعة العمل عليه على GitHub.</p>
          <a href={DEV_URL} target="_blank" rel="noreferrer noopener">
            github.com/AliToudji
            <ArrowUpRight size={14} aria-hidden="true" />
          </a>
        </div>
      </section>

      <footer className="about-footer">
        <img src={mark} alt="" width={30} height={30} />
        <strong>مزاج — دليل اجتماعي داخل تلغرام</strong>
        <span>صُنع بحب للمجتمع الليبي · © {year}</span>
      </footer>
    </div>
  );
}
