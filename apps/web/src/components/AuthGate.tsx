import { LockKeyhole, Send } from 'lucide-react';
import { openTelegramLink } from '../lib/telegram';

interface AuthGateProps {
  title?: string;
  text?: string;
}

export function AuthGate({
  title = 'سجّل حسابك من تلغرام',
  text = 'افتح مزاج داخل تلغرام ليتم إنشاء حسابك تلقائيًا من بياناتك، وتظهر صورتك واسمك دون أي إعداد إضافي.',
}: AuthGateProps) {
  return (
    <div className="auth-gate">
      <div className="auth-gate-icon" aria-hidden="true">
        <LockKeyhole size={28} />
      </div>
      <h2>{title}</h2>
      <p>{text}</p>
      <button
        type="button"
        className="btn btn-primary"
        onClick={() => openTelegramLink('https://t.me/Mizaj_review_bot')}
      >
        <Send size={18} />
        افتح مزاج في تلغرام
      </button>
      <span className="auth-gate-hint">لا نطلب كلمة مرور — الهوية من تلغرام فقط.</span>
    </div>
  );
}
