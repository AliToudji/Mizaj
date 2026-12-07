import { useEffect, useState, type CSSProperties } from 'react';
import { avatarGradient, initials } from '../lib/format';

interface AvatarProps {
  name: string;
  photoUrl?: string | null;
  size?: number;
  className?: string;
}

export function Avatar({ name, photoUrl, size = 48, className = '' }: AvatarProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [photoUrl]);

  const style = {
    '--avatar-size': `${size}px`,
    background: avatarGradient(name),
  } as CSSProperties;

  return (
    <span className={`avatar ${className}`} style={style} aria-label={name}>
      {photoUrl && !failed ? (
        <img
          src={photoUrl}
          alt={name}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
        />
      ) : (
        <span className="avatar-initials" aria-hidden="true">
          {initials(name)}
        </span>
      )}
    </span>
  );
}
