const trailingSlashes = /\/+$/u;

export const normalizeUpstreamBaseUrl = (value: string) => {
  const message =
    "The provider endpoint must be HTTPS with /v1 at the end of the API prefix";
  const url = URL.parse(value);
  if (
    !url ||
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    throw new Error(message);
  }
  const path = url.pathname.replace(trailingSlashes, "");
  const segments = path
    .split("/")
    .slice(1)
    .map((segment) => decodeURIComponent(segment));
  if (
    segments.some(
      (segment) => !segment || segment.includes("/") || segment.includes("\\")
    )
  ) {
    throw new Error(message);
  }
  if (
    segments.includes("v1") &&
    (segments.indexOf("v1") !== segments.length - 1 || !path.endsWith("/v1"))
  ) {
    throw new Error(message);
  }
  return `${url.origin}${path.endsWith("/v1") ? path : `${path}/v1`}`;
};
