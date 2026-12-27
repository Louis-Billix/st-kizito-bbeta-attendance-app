import {getInitials} from '../types';

interface LearnerAvatarProps {
  name: string;
  photoData?: string;
  sizeClass?: string;
}

export function LearnerAvatar({
  name,
  photoData,
  sizeClass = 'w-12 h-14',
}: LearnerAvatarProps) {
  if (photoData) {
    return (
      <img
        src={photoData}
        alt=""
        className={`${sizeClass} rounded-lg object-cover bg-[#eaf1f6] border border-[#c9d7e2] shrink-0`}
        loading="lazy"
      />
    );
  }

  return (
    <div
      className={`${sizeClass} rounded-lg bg-[#d8e6f1] text-[#12355b] font-bold text-sm flex items-center justify-center border border-[#c9d7e2] shrink-0 select-none`}
      aria-hidden="true"
    >
      {getInitials(name)}
    </div>
  );
}
