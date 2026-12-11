import mark from '../assets/mazaj-mark.png';

export function LoadingScreen() {
  return (
    <div className="loading-screen" role="status" aria-live="polite" aria-label="جارٍ تحميل مزاج">
      <div className="loading-glow" aria-hidden="true" />
      <div className="loading-logo">
        <span className="loading-mark">
          <img src={mark} alt="" width={58} height={58} />
        </span>
        <span className="loading-ring" aria-hidden="true" />
      </div>
      <div className="loading-title">مزاج</div>
      <div className="loading-subtitle">نُجهّز لك تجربة قريبة...</div>
      <div className="loading-dots" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>
    </div>
  );
}
