export const ago = (d: string) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(d).getTime()) / 60000));
  return m < 60
    ? `${m}m ago`
    : m < 1440
      ? `${Math.round(m / 60)}h ago`
      : `${Math.round(m / 1440)}d ago`;
};

export const displayNameFromEmail = (email?: string) => {
  if (!email) return 'Neighbor';
  const raw = email.split('@')[0];
  return raw.charAt(0).toUpperCase() + raw.slice(1);
};
