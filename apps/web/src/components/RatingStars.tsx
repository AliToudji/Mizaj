import { Star, StarHalf } from 'lucide-react';

interface RatingStarsProps {
  value: number;
  size?: number;
  interactive?: boolean;
  onChange?: (value: number) => void;
  showValue?: boolean;
}

export function RatingStars({
  value,
  size = 16,
  interactive = false,
  onChange,
  showValue = false,
}: RatingStarsProps) {
  const clamped = Math.max(0, Math.min(5, value));
  const stars = Array.from({ length: 5 }, (_, index) => {
    const position = index + 1;
    const filled = clamped >= position;
    const half = !filled && clamped >= position - 0.5;
    return { position, filled, half };
  });

  return (
    <span className={`rating-stars ${interactive ? 'rating-interactive' : ''}`}>
      {stars.map(({ position, filled, half }) =>
        interactive ? (
          <button
            key={position}
            type="button"
            className={`star-button ${filled ? 'is-filled' : ''}`}
            aria-label={`تقييم ${position} من 5`}
            onClick={() => onChange?.(position)}
          >
            <Star size={size} fill={filled ? 'currentColor' : 'none'} />
          </button>
        ) : (
          <span key={position} className={`star ${filled ? 'is-filled' : ''}`} aria-hidden="true">
            {half ? (
              <StarHalf size={size} fill="currentColor" />
            ) : (
              <Star size={size} fill={filled ? 'currentColor' : 'none'} />
            )}
          </span>
        ),
      )}
      {showValue && <span className="rating-value">{clamped > 0 ? clamped.toFixed(1) : 'جديد'}</span>}
    </span>
  );
}
