export function displayOrigin(openedUrl, publicUrl, interfaces) {
  if (publicUrl) return new URL(publicUrl).origin;
  const url = new URL(openedUrl);
  if (url.hostname !== 'localhost') return url.origin;
  const candidates = Object.entries(interfaces).filter(([name]) => !/wsl|docker|virtual|vbox|vmware|hyper-v|vethernet|tailscale|zerotier|bridge|^tun|^tap|^utun/i.test(name)).flatMap(([, values]) => values || []).filter(item => item.family === 'IPv4' && !item.internal && !item.address.startsWith('169.254.'));
  const lan = candidates.find(item => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(item.address)) || candidates[0];
  if (lan) url.hostname = lan.address;
  return url.origin;
}
