import { BlockList, isIP } from "node:net";

import { getConnInfo } from "@hono/bun";
import type { Context } from "hono";

import type { AppEnv } from "../../runtime/bindings";

const ipAddress = (value: string) => {
  const version = isIP(value);
  if (version === 4) {
    return { address: value, family: "ipv4" as const };
  }
  if (version === 6) {
    // URL serialization gives equivalent IPv6 spellings the same limit key.
    const address = URL.parse(`http://[${value}]`)?.hostname.slice(1, -1);
    if (address) {
      return { address, family: "ipv6" as const };
    }
  }
};

export const clientAddress = (proxyRanges: string[]) => {
  const trustedProxies = new BlockList();
  for (const proxy of proxyRanges) {
    const [value, prefix] = proxy.split("/", 2);
    const ip = ipAddress(value ?? "");
    if (!ip) {
      throw new Error("Invalid ADMIN_TRUSTED_PROXIES address.");
    }
    if (prefix === undefined) {
      trustedProxies.addAddress(ip.address, ip.family);
    } else {
      trustedProxies.addSubnet(ip.address, Number(prefix), ip.family);
    }
  }

  return <Env extends AppEnv>(context: Context<Env>) => {
    const peer = context.env?.server
      ? ipAddress(getConnInfo(context).remote.address ?? "")
      : undefined;
    if (!peer || !trustedProxies.check(peer.address, peer.family)) {
      return peer?.address ?? "unknown";
    }

    // Each trusted proxy appends its observed peer. Stop at the first client hop.
    const forwarded = context.req.header("X-Forwarded-For")?.split(",") ?? [];
    for (const value of forwarded.toReversed()) {
      const ip = ipAddress(value.trim());
      if (!ip) {
        break;
      }
      if (!trustedProxies.check(ip.address, ip.family)) {
        return ip.address;
      }
    }
    return peer.address;
  };
};
