import { UserCheck, UserPlus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useToggleFollow } from '../lib/queries';
import { haptic, openTelegramLink } from '../lib/telegram';
import type { PublicUser } from '../types';

interface FollowButtonProps {
  user: Pick<PublicUser, 'id' | 'firstName' | 'isFollowing' | 'followersCount'>;
  size?: 'sm' | 'md';
  onChange?: (following: boolean, followersCount: number) => void;
}

export function FollowButton({ user, size = 'sm', onChange }: FollowButtonProps) {
  const { user: viewer, status } = useAuth();
  const { toast } = useToast();
  const mutation = useToggleFollow();
  const [following, setFollowing] = useState(Boolean(user.isFollowing));

  useEffect(() => {
    setFollowing(Boolean(user.isFollowing));
  }, [user.isFollowing]);

  if (viewer?.id === user.id) return null;

  const toggle = () => {
    if (status !== 'authenticated') {
      toast('افتح مزاج من تلغرام لمتابعة الأشخاص.', 'info');
      openTelegramLink('https://t.me/Mizaj_review_bot');
      return;
    }
    mutation.mutate(user.id, {
      onSuccess: (result) => {
        setFollowing(result.following);
        onChange?.(result.following, result.followersCount);
        haptic(result.following ? 'success' : 'light');
        toast(
          result.following ? `تتابع ${user.firstName} الآن` : `أوقفت متابعة ${user.firstName}`,
          'success',
        );
      },
      onError: (error) => {
        toast(error instanceof Error ? error.message : 'تعذّر تحديث المتابعة.', 'error');
      },
    });
  };

  return (
    <button
      type="button"
      className={`follow-button ${following ? 'is-following' : ''} follow-${size}`}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        toggle();
      }}
      disabled={mutation.isPending}
      aria-pressed={following}
    >
      {following ? <UserCheck size={size === 'sm' ? 15 : 17} /> : <UserPlus size={size === 'sm' ? 15 : 17} />}
      {mutation.isPending ? '...' : following ? 'تتابعه' : 'متابعة'}
    </button>
  );
}
