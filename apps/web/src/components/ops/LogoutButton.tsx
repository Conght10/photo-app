'use client';
import { opsFetch } from '../../ops/client-fetch';
import { opsStrings as s } from '../../strings/ops';

export function LogoutButton() {
  return (
    <button
      type="button"
      className="min-h-touch px-3 text-sm font-bold text-accent underline"
      onClick={async () => {
        await opsFetch('/api/ops/auth/logout', { method: 'POST', body: {} });
        window.location.assign('/ops/login');
      }}
    >
      {s.logout}
    </button>
  );
}
