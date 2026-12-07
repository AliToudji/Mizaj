import { Send, X } from 'lucide-react';
import { useState } from 'react';
import { openTelegramLink } from '../lib/telegram';

export function GuestBanner() {
  const [visible, setVisible] = useState(true);
  if (!visible) return null;

  return (
    <div className="guest-banner">
      <div className="guest-banner-icon" aria-hidden="true">
        <Send size={18} />
      </div>
      <div className="guest-banner-text">
        <strong>أنت تتصفح كزائر</strong>
        <span>افتح مزاج من تلغرام لتسجيل حسابك وحفظ مفضلتك ومراجعاتك.</span>
      </div>
      <button
        type="button"
        className="guest-banner-action"
        onClick={() => openTelegramLink('https://t.me/Mizaj_review_bot')}
      >
        فتح
      </button>
      <button
        type="button"
        className="guest-banner-close"
        onClick={() => setVisible(false)}
        aria-label="إخفاء التنبيه"
      >
        <X size={16} />
      </button>
    </div>
  );
}
