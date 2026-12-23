import { API_BASE_URL } from "@/lib/api";
export function staffFetch(input: RequestInfo | URL, init: RequestInit = {}) {
  const url = new URL(
    input instanceof Request ? input.url : String(input),
    location.href,
  );
  const api = new URL(API_BASE_URL, location.href);
  if (url.origin !== api.origin) return fetch(input, init);
  return fetch(input, {
    ...init,
    credentials: "include",
    cache: "no-store",
  }).then((response) => {
    if (response.status === 401)
      window.dispatchEvent(new Event("staff-expired"));
    return response;
  });
}
