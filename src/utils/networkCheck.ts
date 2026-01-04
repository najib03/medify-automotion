import dns from "node:dns/promises";

export async function ensureResolvable(hostname: string) {
    try {
        await dns.lookup(hostname);
    } catch (e: any) {
        throw new Error(
            `DNS lookup failed for "${hostname}". Fix DNS/VPN/hosts. Original: ${e?.message || e}`
        );
    }
}
