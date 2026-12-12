import { useState } from 'react';

function initials(name) {
  const parts = name?.trim().split(/\s+/).filter(Boolean);
  if (!parts?.length) return 'U';
  const first = [...parts[0]];
  return (parts.length > 1 ? first[0] + [...parts.at(-1)][0] : first.slice(0, 2).join('')).toLocaleUpperCase();
}

export default function AccountAvatar({ user, className = '' }) {
  const [failed, setFailed] = useState(null);
  const path = user?.avatarUrl;
  return <span aria-hidden="true" data-account-avatar className={'inline-grid shrink-0 place-items-center overflow-hidden rounded-full border border-[#ad3954] bg-gradient-to-br from-[#a5213c] to-[#551025] font-bold text-white ' + className}>
    {path && path !== failed
      ? <img className="size-full object-cover" src={path} alt="" onError={() => setFailed(path)} />
      : initials(user?.fullName)}
  </span>;
}
