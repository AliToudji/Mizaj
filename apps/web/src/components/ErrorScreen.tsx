import { RefreshCw, Send } from 'lucide-react';
import mark from '../assets/mazaj-mark.png';
import { openTelegramLink } from '../lib/telegram';

interface ErrorScreenProps {
  message: string;
  onRetry: () => void;
}

export function ErrorScreen({ message, onRetry }: ErrorScreenProps) {
  return (
    <div className="error-screen">
      <div className="error-illustration" aria-hidden="true">
        <img src={mark} alt="" width={62} height={62} />
      </div>
      <h1>تعذّر فتح مزاج</h1>
      <p>{message}</p>
      <div className="error-actions">
        <button type="button" className="btn btn-primary" onClick={onRetry}>
          <RefreshCw size={18} />
          حاول مجددًا
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => openTelegramLink('https://t.me/Mizaj_review_bot')}
        >
          <Send size={18} />
          افتح من تلغرام
        </button>
      </div>
    </div>
  );
}
