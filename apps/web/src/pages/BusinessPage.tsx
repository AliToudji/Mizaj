import {
  ArrowRight,
  BadgeCheck,
  Clock,
  Eye,
  Globe,
  Heart,
  Instagram,
  Loader2,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Send,
  Share2,
  Star,
  Trash2,
  UserRound,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Avatar } from '../components/Avatar';
import { EmptyState } from '../components/EmptyState';
import { RatingStars } from '../components/RatingStars';
import { SkeletonList } from '../components/SkeletonList';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import {
  avatarGradient,
  categoryEmoji,
  formatDate,
  formatNumber,
  fullName,
  kindLabel,
  pluralReviews,
  safeImageUrl,
  safeWebsite,
  timeAgo,
  whatsappUrl,
} from '../lib/format';
import {
  useBusiness,
  useDeleteReview,
  useToggleFavorite,
  useUpsertReview,
} from '../lib/queries';
import { haptic, openExternalLink, openTelegramLink, shareLink } from '../lib/telegram';
import type { Business } from '../types';

function InfoRow({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof MapPin;
  label: string;
  value: string;
}) {
  return (
    <div className="info-row">
      <span className="info-icon" aria-hidden="true">
        <Icon size={18} />
      </span>
      <div>
        <span>{label}</span>
        <strong>{value}</strong>
      </div>
    </div>
  );
}

export function BusinessPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, status } = useAuth();
  const { toast } = useToast();
  const { data, isLoading, isError, refetch } = useBusiness(id);
  const favoriteMutation = useToggleFavorite();
  const reviewMutation = useUpsertReview(id ?? '');
  const deleteReviewMutation = useDeleteReview();

  const [rating, setRating] = useState(5);
  const [body, setBody] = useState('');

  useEffect(() => {
    if (data?.myReview) {
      setRating(data.myReview.rating);
      setBody(data.myReview.body ?? '');
    }
  }, [data?.myReview]);

  const distribution = useMemo(() => {
    const map = new Map<number, number>();
    data?.distribution.forEach((item) => map.set(item.rating, item.count));
    return map;
  }, [data?.distribution]);

  if (isLoading) {
    return (
      <div className="page business-page">
        <div className="detail-topbar">
          <button type="button" className="icon-button" onClick={() => navigate(-1)} aria-label="رجوع">
            <ArrowRight size={23} />
          </button>
        </div>
        <SkeletonList count={3} />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="page business-page">
        <div className="detail-topbar">
          <button type="button" className="icon-button" onClick={() => navigate(-1)} aria-label="رجوع">
            <ArrowRight size={23} />
          </button>
        </div>
        <EmptyState
          icon={MapPin}
          title="لم نجد هذا النشاط"
          text="قد يكون النشاط مخفيًا أو تم حذفه. جرّب البحث عن نشاط آخر."
          action={
            <button type="button" className="btn btn-primary" onClick={() => void refetch()}>
              إعادة المحاولة
            </button>
          }
        />
      </div>
    );
  }

  const { business, reviews, myReview, images } = data;
  const contacts = business.contacts ?? {};
  const coverUrl = safeImageUrl(business.coverImageUrl);
  const galleryImages = images.filter((image) => safeImageUrl(image.url));
  const isOwner = Boolean(user && business.ownerId === user.id);
  const emoji = categoryEmoji(business.category, business.kind);

  const toggleFavorite = () => {
    if (status !== 'authenticated') {
      toast('افتح مزاج من تلغرام لحفظ المفضلة.', 'info');
      return;
    }
    favoriteMutation.mutate(business.id, {
      onSuccess: (result) => {
        haptic('light');
        toast(result.favorite ? 'أُضيف إلى المفضلة' : 'أُزيل من المفضلة', 'success');
      },
      onError: (error) => {
        toast(error instanceof Error ? error.message : 'تعذّر تحديث المفضلة.', 'error');
      },
    });
  };

  const share = async () => {
    try {
      const result = await shareLink(business.name, window.location.href);
      toast(result === 'copied' ? 'تم نسخ رابط النشاط' : 'تمت المشاركة', 'success');
    } catch {
      toast('تعذّرت المشاركة.', 'error');
    }
  };

  const submitReview = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (status !== 'authenticated') {
      toast('افتح مزاج من تلغرام لتقييم النشاط.', 'info');
      return;
    }
    try {
      await reviewMutation.mutateAsync({ rating, body: body.trim() || null });
      toast(myReview ? 'تم تحديث مراجعتك' : 'تم نشر مراجعتك', 'success');
      haptic('success');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'تعذّر حفظ المراجعة.', 'error');
    }
  };

  const deleteReview = async () => {
    if (!myReview) return;
    if (!window.confirm('هل تريد حذف مراجعتك؟')) return;
    try {
      await deleteReviewMutation.mutateAsync(myReview.id);
      setRating(5);
      setBody('');
      toast('تم حذف مراجعتك', 'success');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'تعذّر حذف المراجعة.', 'error');
    }
  };

  const contactActions: Array<{ key: string; label: string; icon: typeof Phone; onClick: () => void }> = [];
  if (contacts.phone) {
    contactActions.push({
      key: 'phone',
      label: 'اتصال',
      icon: Phone,
      onClick: () => {
        window.location.href = `tel:${contacts.phone}`;
      },
    });
  }
  if (contacts.whatsapp) {
    contactActions.push({
      key: 'whatsapp',
      label: 'واتساب',
      icon: MessageCircle,
      onClick: () => openExternalLink(whatsappUrl(contacts.whatsapp)),
    });
  }
  if (contacts.website) {
    contactActions.push({
      key: 'website',
      label: 'الموقع',
      icon: Globe,
      onClick: () => openExternalLink(safeWebsite(contacts.website)),
    });
  }
  if (contacts.email) {
    contactActions.push({
      key: 'email',
      label: 'بريد',
      icon: Mail,
      onClick: () => {
        window.location.href = `mailto:${contacts.email}`;
      },
    });
  }
  if (contacts.telegram) {
    const handle = contacts.telegram.replace(/^@/, '').replace(/^https?:\/\/t\.me\//, '');
    contactActions.push({
      key: 'telegram',
      label: 'تلغرام',
      icon: Send,
      onClick: () => openTelegramLink(`https://t.me/${handle}`),
    });
  }
  if (contacts.instagram) {
    const handle = contacts.instagram
      .replace(/^@/, '')
      .replace(/^https?:\/\/(www\.)?instagram\.com\//, '')
      .replace(/\/$/, '');
    contactActions.push({
      key: 'instagram',
      label: 'إنستغرام',
      icon: Instagram,
      onClick: () => openExternalLink(`https://instagram.com/${handle}`),
    });
  }

  return (
    <div className="page business-page">
      <div className="detail-topbar">
        <button type="button" className="icon-button" onClick={() => navigate(-1)} aria-label="رجوع">
          <ArrowRight size={23} />
        </button>
        <div className="detail-actions">
          <button
            type="button"
            className={`icon-button ${business.isFavorite ? 'is-favorite' : ''}`}
            onClick={toggleFavorite}
            aria-label={business.isFavorite ? 'إزالة من المفضلة' : 'إضافة إلى المفضلة'}
          >
            <Heart size={21} fill={business.isFavorite ? 'currentColor' : 'none'} />
          </button>
          <button type="button" className="icon-button" onClick={() => void share()} aria-label="مشاركة">
            <Share2 size={20} />
          </button>
        </div>
      </div>

      <section className="business-hero">
        {coverUrl ? (
          <img className="business-hero-bg business-hero-photo" src={coverUrl} alt="" referrerPolicy="no-referrer" />
        ) : (
          <div className="business-hero-bg" style={{ background: avatarGradient(business.name) }} />
        )}
        <div className="business-hero-overlay" />
        <div className="business-hero-avatar" aria-hidden="true">
          {emoji}
        </div>
        <div className="business-hero-content">
          <div className="business-hero-pills">
            <span>{kindLabel(business.kind)}</span>
            {business.verified && (
              <span className="verified-pill">
                <BadgeCheck size={14} />
                موثّق
              </span>
            )}
            {isOwner && <span className="owner-pill">نشاطك</span>}
          </div>
          <h1>{business.name}</h1>
          <div className="business-hero-meta">
            {business.category}
            {business.city && ` · ${business.city}`}
          </div>
          <div className="business-hero-rating">
            <RatingStars value={business.rating} size={18} />
            <strong>{business.rating > 0 ? business.rating.toFixed(1) : 'جديد'}</strong>
            <span>({pluralReviews(business.reviewCount)})</span>
          </div>
        </div>
      </section>

      {contactActions.length > 0 && (
        <div className="contact-actions">
          {contactActions.map((action) => {
            const Icon = action.icon;
            return (
              <button key={action.key} type="button" className="contact-action" onClick={action.onClick}>
                <span className="contact-action-icon">
                  <Icon size={20} />
                </span>
                <span>{action.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {galleryImages.length > 0 && (
        <section className="info-card">
          <h2>الصور</h2>
          <div className="business-gallery">
            {galleryImages.map((image) => (
              <figure key={image.id} className="business-gallery-item">
                <img
                  src={safeImageUrl(image.url) ?? undefined}
                  alt={image.caption ?? business.name}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                />
                {(image.caption || image.attribution) && (
                  <figcaption>{image.caption ?? image.attribution}</figcaption>
                )}
              </figure>
            ))}
          </div>
        </section>
      )}

      {business.description && (
        <section className="info-card">
          <h2>عن النشاط</h2>
          <p className="business-description">{business.description}</p>
        </section>
      )}

      <section className="info-card">
        <h2>معلومات</h2>
        <div className="info-list">
          {business.address && <InfoRow icon={MapPin} label="العنوان" value={business.address} />}
          {business.city && <InfoRow icon={MapPin} label="المدينة" value={business.city} />}
          {business.openingHours && (
            <InfoRow icon={Clock} label="ساعات العمل" value={business.openingHours} />
          )}
          <InfoRow icon={Eye} label="المشاهدات" value={formatNumber(business.viewsCount)} />
          <InfoRow icon={Star} label="أُضيف في" value={formatDate(business.createdAt)} />
          {business.owner && (
            <InfoRow
              icon={UserRound}
              label="أضيف بواسطة"
              value={fullName(business.owner)}
            />
          )}
        </div>
      </section>

      <section className="reviews-section">
        <div className="section-header">
          <div>
            <h2>المراجعات</h2>
            <p>{pluralReviews(business.reviewCount)} من المجتمع</p>
          </div>
          <span className="review-average">
            <Star size={17} fill="currentColor" />
            {business.rating > 0 ? business.rating.toFixed(1) : '—'}
          </span>
        </div>

        {business.reviewCount > 0 && (
          <div className="rating-distribution">
            {[5, 4, 3, 2, 1].map((star) => {
              const count = distribution.get(star) ?? 0;
              const percent = business.reviewCount > 0 ? (count / business.reviewCount) * 100 : 0;
              return (
                <div key={star} className="rating-bar-row">
                  <span className="rating-bar-label">{star}</span>
                  <Star size={13} className="rating-bar-star" aria-hidden="true" />
                  <div className="rating-bar">
                    <span style={{ width: `${percent}%` }} />
                  </div>
                  <span className="rating-bar-count">{formatNumber(count)}</span>
                </div>
              );
            })}
          </div>
        )}

        {status === 'authenticated' ? (
          <form className="review-form" onSubmit={submitReview}>
            <div className="review-form-head">
              <div>
                <strong>{myReview ? 'عدّل مراجعتك' : 'قيّم تجربتك'}</strong>
                <span>رأيك يساعد الآخرين على الاختيار.</span>
              </div>
              <RatingStars value={rating} interactive onChange={setRating} size={28} />
            </div>
            <textarea
              value={body}
              onChange={(event) => setBody(event.target.value)}
              placeholder="اكتب ملاحظاتك عن التجربة (اختياري)..."
              rows={3}
              maxLength={2000}
            />
            <div className="review-form-actions">
              <button
                type="submit"
                className="btn btn-primary"
                disabled={reviewMutation.isPending}
              >
                {reviewMutation.isPending ? (
                  <Loader2 size={17} className="spin" />
                ) : (
                  <Star size={17} />
                )}
                {myReview ? 'تحديث المراجعة' : 'نشر المراجعة'}
              </button>
              {myReview && (
                <button
                  type="button"
                  className="btn btn-danger-ghost"
                  onClick={() => void deleteReview()}
                  disabled={deleteReviewMutation.isPending}
                >
                  <Trash2 size={16} />
                  حذف
                </button>
              )}
            </div>
          </form>
        ) : (
          <div className="review-login">
            <p>سجّل من تلغرام لتقييم هذا النشاط ومشاركة تجربتك.</p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => openTelegramLink('https://t.me/Mizaj_review_bot')}
            >
              <Send size={17} />
              افتح مزاج في تلغرام
            </button>
          </div>
        )}

        {reviews.length === 0 ? (
          <EmptyState
            icon={Star}
            title="لا توجد مراجعات بعد"
            text="كن أول من يشارك تجربته مع هذا النشاط."
          />
        ) : (
          <div className="review-list">
            {reviews.map((review) => (
              <article key={review.id} className="review-bubble">
                <div className="review-bubble-head">
                  <Avatar name={fullName(review.user)} photoUrl={review.user.photoUrl} size={38} />
                  <div className="review-author">
                    <Link to={`/people/${review.user.id}`}>{fullName(review.user)}</Link>
                    <span>{timeAgo(review.createdAt)}</span>
                  </div>
                  <RatingStars value={review.rating} size={14} />
                </div>
                {review.body && <p>{review.body}</p>}
              </article>
            ))}
          </div>
        )}
      </section>

      <div className="business-footer">
        <Link to="/" className="business-footer-link">
          العودة إلى مزاج
        </Link>
      </div>
    </div>
  );
}
