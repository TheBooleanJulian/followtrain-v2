// One entry per social platform: how to validate a handle and how to link to it.
// `id` is also the key used by the database functions (migrations/secure_api.sql).
const word = /^[a-z0-9_]{1,50}$/i;

export const PLATFORMS = [
  { id: 'instagram', label: 'Instagram', valid: /^[a-z0-9._]{1,30}$/i, link: (h) => `https://instagram.com/${h}`, avatar: true },
  { id: 'tiktok', label: 'TikTok', valid: /^[a-z0-9._]{1,50}$/i, link: (h) => `https://tiktok.com/@${h}`, avatar: true },
  { id: 'twitter', label: 'X / Twitter', valid: word, link: (h) => `https://x.com/${h}`, avatar: true },
  { id: 'linkedin', label: 'LinkedIn', valid: /^[a-z0-9%_-]{3,100}$/i, link: (h) => `https://www.linkedin.com/in/${h}`, placeholder: 'linkedin.com/in/your-profile' },
  { id: 'youtube', label: 'YouTube', valid: /^[a-z0-9._-]{1,100}$/i, link: (h) => `https://youtube.com/@${h}`, avatar: true },
  { id: 'twitch', label: 'Twitch', valid: word, link: (h) => `https://twitch.tv/${h}`, avatar: true },
  { id: 'facebook', label: 'Facebook', valid: /^[a-z0-9.]{1,50}$/i, link: (h) => `https://facebook.com/${h}`, placeholder: 'facebook.com/your.profile' },
  { id: 'whatsapp', label: 'WhatsApp', valid: /^[0-9]{8,15}$/, link: (h) => `https://wa.me/${h}`, placeholder: '+65 9123 4567', prefix: '+' },
  { id: 'telegram', label: 'Telegram', valid: /^[a-z0-9_]{1,32}$/i, link: (h) => `https://t.me/${h}`, avatar: true },
  // Discord usernames and WeChat IDs have no public profile page, so the app copies them instead.
  { id: 'discord', label: 'Discord', valid: /^[a-z0-9._]{2,32}$/i, link: () => null },
  { id: 'github', label: 'GitHub', valid: /^[a-z0-9-]{1,39}$/i, link: (h) => `https://github.com/${h}`, avatar: true },
  { id: 'wechat', label: 'WeChat', valid: /^[a-z0-9_-]{1,50}$/i, link: () => null },
  { id: 'line', label: 'LINE', valid: /^[a-z0-9._-]{1,50}$/i, link: (h) => `https://line.me/ti/p/~${h}` },
];

export const platformById = Object.fromEntries(PLATFORMS.map((p) => [p.id, p]));

// Accepts what people actually paste ("@name", a profile URL, "+65 9123 4567") and returns the bare handle.
export const normaliseHandle = (id, input) => {
  let value = (input || '').trim();
  if (id === 'whatsapp') return value.replace(/^https?:\/\/wa\.me\//i, '').replace(/[\s()+-]/g, '');
  if (value.includes('/')) {
    const [path, query = ''] = value.split('#')[0].split('?');
    // Numeric Facebook profiles look like facebook.com/profile.php?id=123
    value = new URLSearchParams(query).get('id') || path.split('/').filter(Boolean).pop() || '';
  }
  value = value.replace(/^[@~]+/, '');
  return id === 'youtube' ? value : value.toLowerCase();
};

// { handles, invalid } where invalid is the first platform that fails its format check, or null.
export const readHandles = (form) => {
  const handles = {};
  for (const { id, valid } of PLATFORMS) {
    const handle = normaliseHandle(id, form[id]);
    if (!handle) continue;
    if (!valid.test(handle)) return { handles, invalid: id };
    handles[id] = handle;
  }
  return { handles, invalid: null };
};

// unavatar resolves public profile pictures without any login or API key.
// fallback=false makes it 404 instead of returning a generic placeholder when
// it cannot resolve one (e.g. Instagram, whose provider is now PRO-only), so
// the UI can fall back to locally drawn initials rather than a wrong image.
export const avatarUrl = (id, handle) => (platformById[id]?.avatar && handle ? `https://unavatar.io/${id === 'twitter' ? 'x' : id}/${encodeURIComponent(handle)}?fallback=false` : '');

// True when an avatar was auto-pulled by us (safe to refresh on edit);
// anything else is treated as user-set and never overwritten.
export const isAutoAvatar = (src) => Boolean(src) && src.startsWith('https://unavatar.io/');

// First avatar-capable handle, in PLATFORMS order (Instagram first).
export const bestAvatar = (handles) => {
  for (const { id, avatar } of PLATFORMS) if (avatar && handles[id]) return avatarUrl(id, handles[id]);
  return '';
};

export const formatHandle = (id, handle) => `${platformById[id].prefix ?? '@'}${handle}`;

export const exportText = (train, selected) => {
  const lines = [`Train: ${train.name}`, `Participants: ${train.participants.length}`, ''];
  train.participants.forEach((person, index) => {
    lines.push(`${index + 1}. ${person.name}${person.is_host ? ' (Host)' : ''}`);
    PLATFORMS.forEach(({ id, label }) => {
      if (selected[id] && person[id]) lines.push(`   ${label}: ${formatHandle(id, person[id])}`);
    });
    if (person.bio) lines.push(`   Bio: ${person.bio}`);
    lines.push('');
  });
  return lines.join('\n');
};
