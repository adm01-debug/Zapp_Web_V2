/**
 * Fail-closed URL validation for Edge Functions that make outbound requests.
 *
 * This module is intentionally limited to parsing Storage URLs owned by this
 * project. Arbitrary public URLs are handled only by secure-egress.ts, whose
 * gateway pins the network socket to its validated DNS result.
 */ const STORAGE_OBJECT_PATH_PREFIXES = [
  "/storage/v1/object/sign/",
  "/storage/v1/object/public/"
];
function ipv4Octets(value) {
  const parts = value.split(".");
  if (parts.length !== 4 || parts.some((part)=>!/^\d{1,3}$/.test(part))) {
    return null;
  }
  const octets = parts.map(Number);
  return octets.every((part)=>part >= 0 && part <= 255) ? octets : null;
}
/** True for loopback, link-local, RFC1918/CGNAT, documentation and multicast IPs. */ export function isBlockedIpAddress(value) {
  const address = value.toLowerCase().replace(/^\[|\]$/g, "");
  const ipv4 = ipv4Octets(address);
  if (ipv4) {
    const [a, b] = ipv4;
    return a === 0 || a === 10 || a === 127 || a >= 224 || a === 100 && b >= 64 && b <= 127 || a === 169 && b === 254 || a === 172 && b >= 16 && b <= 31 || a === 192 && (b === 0 || b === 168) || a === 198 && (b === 18 || b === 19);
  }
  // IPv6: unspecified/loopback, IPv4-mapped, unique-local, link-local,
  // multicast and documentation addresses must never be fetched by the Edge.
  return address === "::" || address === "::1" || address.startsWith("::ffff:") || address.startsWith("fc") || address.startsWith("fd") || /^fe[89ab]/.test(address) || address.startsWith("ff") || address.startsWith("2001:db8:");
}
function hasUnsafeRawStoragePathSegment(value) {
  const pathWithoutQuery = value.split(/[?#]/, 1)[0];
  return pathWithoutQuery.split("/").some((rawSegment)=>{
    try {
      // Decode twice so a nested encoding such as %252e%252e cannot become a
      // traversal segment after URL normalization.
      const decoded = decodeURIComponent(decodeURIComponent(rawSegment));
      return decoded === "." || decoded === ".." || decoded.includes("\\") || decoded.includes("\0");
    } catch  {
      return true;
    }
  });
}
/**
 * Extracts an object reference only when a URL is owned by the exact Supabase
 * project origin and belongs to an explicitly approved bucket. This preserves
 * service-role Storage reads without ever turning the Edge Function into an
 * arbitrary HTTP fetcher.
 */ export function parseApprovedStorageUrl(raw, projectUrl, allowedBuckets) {
  if (!raw || hasUnsafeRawStoragePathSegment(raw)) return null;
  try {
    const url = new URL(raw);
    const projectOrigin = new URL(projectUrl).origin;
    if (url.origin !== projectOrigin) return null;
    const prefix = STORAGE_OBJECT_PATH_PREFIXES.find((candidate)=>url.pathname.startsWith(candidate));
    if (!prefix) return null;
    const encodedLocation = url.pathname.slice(prefix.length);
    const separatorIndex = encodedLocation.indexOf("/");
    if (separatorIndex <= 0 || separatorIndex === encodedLocation.length - 1) {
      return null;
    }
    const bucket = decodeURIComponent(encodedLocation.slice(0, separatorIndex));
    const path = decodeURIComponent(encodedLocation.slice(separatorIndex + 1));
    if (!allowedBuckets.includes(bucket) || !path || path.includes("\\") || path.includes("\0") || path.split("/").some((segment)=>segment === "" || segment === "." || segment === "..")) {
      return null;
    }
    return {
      bucket,
      path
    };
  } catch  {
    return null;
  }
}
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJzb3VyY2VzIjpbImZpbGU6Ly8vaG9tZS9qb2FxdWltX2F0YWlkZXMvcHJvamV0b3MvX3dvcmt0cmVlcy9aYXBwX1dlYl9WMi9lMDI3LWFpLWVuZHBvaW50L3N1cGFiYXNlL2Z1bmN0aW9ucy9fc2hhcmVkL3NzcmYudHMiXSwic291cmNlc0NvbnRlbnQiOlsiLyoqXG4gKiBGYWlsLWNsb3NlZCBVUkwgdmFsaWRhdGlvbiBmb3IgRWRnZSBGdW5jdGlvbnMgdGhhdCBtYWtlIG91dGJvdW5kIHJlcXVlc3RzLlxuICpcbiAqIFRoaXMgbW9kdWxlIGlzIGludGVudGlvbmFsbHkgbGltaXRlZCB0byBwYXJzaW5nIFN0b3JhZ2UgVVJMcyBvd25lZCBieSB0aGlzXG4gKiBwcm9qZWN0LiBBcmJpdHJhcnkgcHVibGljIFVSTHMgYXJlIGhhbmRsZWQgb25seSBieSBzZWN1cmUtZWdyZXNzLnRzLCB3aG9zZVxuICogZ2F0ZXdheSBwaW5zIHRoZSBuZXR3b3JrIHNvY2tldCB0byBpdHMgdmFsaWRhdGVkIEROUyByZXN1bHQuXG4gKi9cblxuY29uc3QgU1RPUkFHRV9PQkpFQ1RfUEFUSF9QUkVGSVhFUyA9IFtcbiAgXCIvc3RvcmFnZS92MS9vYmplY3Qvc2lnbi9cIixcbiAgXCIvc3RvcmFnZS92MS9vYmplY3QvcHVibGljL1wiLFxuXSBhcyBjb25zdDtcblxuZXhwb3J0IGludGVyZmFjZSBBcHByb3ZlZFN0b3JhZ2VPYmplY3Qge1xuICBidWNrZXQ6IHN0cmluZztcbiAgcGF0aDogc3RyaW5nO1xufVxuXG5mdW5jdGlvbiBpcHY0T2N0ZXRzKHZhbHVlOiBzdHJpbmcpOiBudW1iZXJbXSB8IG51bGwge1xuICBjb25zdCBwYXJ0cyA9IHZhbHVlLnNwbGl0KFwiLlwiKTtcbiAgaWYgKHBhcnRzLmxlbmd0aCAhPT0gNCB8fCBwYXJ0cy5zb21lKChwYXJ0KSA9PiAhL15cXGR7MSwzfSQvLnRlc3QocGFydCkpKSB7XG4gICAgcmV0dXJuIG51bGw7XG4gIH1cbiAgY29uc3Qgb2N0ZXRzID0gcGFydHMubWFwKE51bWJlcik7XG4gIHJldHVybiBvY3RldHMuZXZlcnkoKHBhcnQpID0+IHBhcnQgPj0gMCAmJiBwYXJ0IDw9IDI1NSkgPyBvY3RldHMgOiBudWxsO1xufVxuXG4vKiogVHJ1ZSBmb3IgbG9vcGJhY2ssIGxpbmstbG9jYWwsIFJGQzE5MTgvQ0dOQVQsIGRvY3VtZW50YXRpb24gYW5kIG11bHRpY2FzdCBJUHMuICovXG5leHBvcnQgZnVuY3Rpb24gaXNCbG9ja2VkSXBBZGRyZXNzKHZhbHVlOiBzdHJpbmcpOiBib29sZWFuIHtcbiAgY29uc3QgYWRkcmVzcyA9IHZhbHVlLnRvTG93ZXJDYXNlKCkucmVwbGFjZSgvXlxcW3xcXF0kL2csIFwiXCIpO1xuICBjb25zdCBpcHY0ID0gaXB2NE9jdGV0cyhhZGRyZXNzKTtcbiAgaWYgKGlwdjQpIHtcbiAgICBjb25zdCBbYSwgYl0gPSBpcHY0O1xuICAgIHJldHVybiBhID09PSAwIHx8IGEgPT09IDEwIHx8IGEgPT09IDEyNyB8fCBhID49IDIyNCB8fFxuICAgICAgKGEgPT09IDEwMCAmJiBiID49IDY0ICYmIGIgPD0gMTI3KSB8fFxuICAgICAgKGEgPT09IDE2OSAmJiBiID09PSAyNTQpIHx8XG4gICAgICAoYSA9PT0gMTcyICYmIGIgPj0gMTYgJiYgYiA8PSAzMSkgfHxcbiAgICAgIChhID09PSAxOTIgJiYgKGIgPT09IDAgfHwgYiA9PT0gMTY4KSkgfHxcbiAgICAgIChhID09PSAxOTggJiYgKGIgPT09IDE4IHx8IGIgPT09IDE5KSk7XG4gIH1cblxuICAvLyBJUHY2OiB1bnNwZWNpZmllZC9sb29wYmFjaywgSVB2NC1tYXBwZWQsIHVuaXF1ZS1sb2NhbCwgbGluay1sb2NhbCxcbiAgLy8gbXVsdGljYXN0IGFuZCBkb2N1bWVudGF0aW9uIGFkZHJlc3NlcyBtdXN0IG5ldmVyIGJlIGZldGNoZWQgYnkgdGhlIEVkZ2UuXG4gIHJldHVybiBhZGRyZXNzID09PSBcIjo6XCIgfHwgYWRkcmVzcyA9PT0gXCI6OjFcIiB8fFxuICAgIGFkZHJlc3Muc3RhcnRzV2l0aChcIjo6ZmZmZjpcIikgfHxcbiAgICBhZGRyZXNzLnN0YXJ0c1dpdGgoXCJmY1wiKSB8fCBhZGRyZXNzLnN0YXJ0c1dpdGgoXCJmZFwiKSB8fFxuICAgIC9eZmVbODlhYl0vLnRlc3QoYWRkcmVzcykgfHwgYWRkcmVzcy5zdGFydHNXaXRoKFwiZmZcIikgfHxcbiAgICBhZGRyZXNzLnN0YXJ0c1dpdGgoXCIyMDAxOmRiODpcIik7XG59XG5cbmZ1bmN0aW9uIGhhc1Vuc2FmZVJhd1N0b3JhZ2VQYXRoU2VnbWVudCh2YWx1ZTogc3RyaW5nKTogYm9vbGVhbiB7XG4gIGNvbnN0IHBhdGhXaXRob3V0UXVlcnkgPSB2YWx1ZS5zcGxpdCgvWz8jXS8sIDEpWzBdO1xuICByZXR1cm4gcGF0aFdpdGhvdXRRdWVyeS5zcGxpdChcIi9cIikuc29tZSgocmF3U2VnbWVudCkgPT4ge1xuICAgIHRyeSB7XG4gICAgICAvLyBEZWNvZGUgdHdpY2Ugc28gYSBuZXN0ZWQgZW5jb2Rpbmcgc3VjaCBhcyAlMjUyZSUyNTJlIGNhbm5vdCBiZWNvbWUgYVxuICAgICAgLy8gdHJhdmVyc2FsIHNlZ21lbnQgYWZ0ZXIgVVJMIG5vcm1hbGl6YXRpb24uXG4gICAgICBjb25zdCBkZWNvZGVkID0gZGVjb2RlVVJJQ29tcG9uZW50KGRlY29kZVVSSUNvbXBvbmVudChyYXdTZWdtZW50KSk7XG4gICAgICByZXR1cm4gZGVjb2RlZCA9PT0gXCIuXCIgfHwgZGVjb2RlZCA9PT0gXCIuLlwiIHx8IGRlY29kZWQuaW5jbHVkZXMoXCJcXFxcXCIpIHx8XG4gICAgICAgIGRlY29kZWQuaW5jbHVkZXMoXCJcXDBcIik7XG4gICAgfSBjYXRjaCB7XG4gICAgICByZXR1cm4gdHJ1ZTtcbiAgICB9XG4gIH0pO1xufVxuXG4vKipcbiAqIEV4dHJhY3RzIGFuIG9iamVjdCByZWZlcmVuY2Ugb25seSB3aGVuIGEgVVJMIGlzIG93bmVkIGJ5IHRoZSBleGFjdCBTdXBhYmFzZVxuICogcHJvamVjdCBvcmlnaW4gYW5kIGJlbG9uZ3MgdG8gYW4gZXhwbGljaXRseSBhcHByb3ZlZCBidWNrZXQuIFRoaXMgcHJlc2VydmVzXG4gKiBzZXJ2aWNlLXJvbGUgU3RvcmFnZSByZWFkcyB3aXRob3V0IGV2ZXIgdHVybmluZyB0aGUgRWRnZSBGdW5jdGlvbiBpbnRvIGFuXG4gKiBhcmJpdHJhcnkgSFRUUCBmZXRjaGVyLlxuICovXG5leHBvcnQgZnVuY3Rpb24gcGFyc2VBcHByb3ZlZFN0b3JhZ2VVcmwoXG4gIHJhdzogc3RyaW5nLFxuICBwcm9qZWN0VXJsOiBzdHJpbmcsXG4gIGFsbG93ZWRCdWNrZXRzOiByZWFkb25seSBzdHJpbmdbXSxcbik6IEFwcHJvdmVkU3RvcmFnZU9iamVjdCB8IG51bGwge1xuICBpZiAoIXJhdyB8fCBoYXNVbnNhZmVSYXdTdG9yYWdlUGF0aFNlZ21lbnQocmF3KSkgcmV0dXJuIG51bGw7XG5cbiAgdHJ5IHtcbiAgICBjb25zdCB1cmwgPSBuZXcgVVJMKHJhdyk7XG4gICAgY29uc3QgcHJvamVjdE9yaWdpbiA9IG5ldyBVUkwocHJvamVjdFVybCkub3JpZ2luO1xuICAgIGlmICh1cmwub3JpZ2luICE9PSBwcm9qZWN0T3JpZ2luKSByZXR1cm4gbnVsbDtcblxuICAgIGNvbnN0IHByZWZpeCA9IFNUT1JBR0VfT0JKRUNUX1BBVEhfUFJFRklYRVMuZmluZCgoY2FuZGlkYXRlKSA9PlxuICAgICAgdXJsLnBhdGhuYW1lLnN0YXJ0c1dpdGgoY2FuZGlkYXRlKVxuICAgICk7XG4gICAgaWYgKCFwcmVmaXgpIHJldHVybiBudWxsO1xuXG4gICAgY29uc3QgZW5jb2RlZExvY2F0aW9uID0gdXJsLnBhdGhuYW1lLnNsaWNlKHByZWZpeC5sZW5ndGgpO1xuICAgIGNvbnN0IHNlcGFyYXRvckluZGV4ID0gZW5jb2RlZExvY2F0aW9uLmluZGV4T2YoXCIvXCIpO1xuICAgIGlmIChzZXBhcmF0b3JJbmRleCA8PSAwIHx8IHNlcGFyYXRvckluZGV4ID09PSBlbmNvZGVkTG9jYXRpb24ubGVuZ3RoIC0gMSkge1xuICAgICAgcmV0dXJuIG51bGw7XG4gICAgfVxuXG4gICAgY29uc3QgYnVja2V0ID0gZGVjb2RlVVJJQ29tcG9uZW50KGVuY29kZWRMb2NhdGlvbi5zbGljZSgwLCBzZXBhcmF0b3JJbmRleCkpO1xuICAgIGNvbnN0IHBhdGggPSBkZWNvZGVVUklDb21wb25lbnQoZW5jb2RlZExvY2F0aW9uLnNsaWNlKHNlcGFyYXRvckluZGV4ICsgMSkpO1xuICAgIGlmIChcbiAgICAgICFhbGxvd2VkQnVja2V0cy5pbmNsdWRlcyhidWNrZXQpIHx8ICFwYXRoIHx8IHBhdGguaW5jbHVkZXMoXCJcXFxcXCIpIHx8XG4gICAgICBwYXRoLmluY2x1ZGVzKFwiXFwwXCIpIHx8XG4gICAgICBwYXRoLnNwbGl0KFwiL1wiKS5zb21lKChzZWdtZW50KSA9PlxuICAgICAgICBzZWdtZW50ID09PSBcIlwiIHx8IHNlZ21lbnQgPT09IFwiLlwiIHx8IHNlZ21lbnQgPT09IFwiLi5cIlxuICAgICAgKVxuICAgICkge1xuICAgICAgcmV0dXJuIG51bGw7XG4gICAgfVxuXG4gICAgcmV0dXJuIHsgYnVja2V0LCBwYXRoIH07XG4gIH0gY2F0Y2gge1xuICAgIHJldHVybiBudWxsO1xuICB9XG59XG4iXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6IkFBQUE7Ozs7OztDQU1DLEdBRUQsTUFBTSwrQkFBK0I7RUFDbkM7RUFDQTtDQUNEO0FBT0QsU0FBUyxXQUFXLEtBQWE7RUFDL0IsTUFBTSxRQUFRLE1BQU0sS0FBSyxDQUFDO0VBQzFCLElBQUksTUFBTSxNQUFNLEtBQUssS0FBSyxNQUFNLElBQUksQ0FBQyxDQUFDLE9BQVMsQ0FBQyxZQUFZLElBQUksQ0FBQyxRQUFRO0lBQ3ZFLE9BQU87RUFDVDtFQUNBLE1BQU0sU0FBUyxNQUFNLEdBQUcsQ0FBQztFQUN6QixPQUFPLE9BQU8sS0FBSyxDQUFDLENBQUMsT0FBUyxRQUFRLEtBQUssUUFBUSxPQUFPLFNBQVM7QUFDckU7QUFFQSxtRkFBbUYsR0FDbkYsT0FBTyxTQUFTLG1CQUFtQixLQUFhO0VBQzlDLE1BQU0sVUFBVSxNQUFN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
// denoCacheMetadata=16400446814502685089,2761848315737792582