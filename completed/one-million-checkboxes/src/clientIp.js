// Works for both Express requests and Socket.IO handshakes.
//
// Behind a proxy, the TCP address is the proxy's. Each proxy appends the address it saw
// to X-Forwarded-For, so we count back from the right. Entries further left can be
// faked by the client. trustedHops = number of proxies in front of us (0 = none).
export function clientIp(headers, remoteAddress, trustedHops = 0) {
  if (trustedHops === 0) return remoteAddress;
  const forwarded = String(headers["x-forwarded-for"] ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const chain = [...forwarded, remoteAddress];
  return chain[Math.max(0, chain.length - 1 - trustedHops)];
}
