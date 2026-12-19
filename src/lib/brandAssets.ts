/** URL the asset route serves an uploaded brand font or image from. */
export const brandAssetUrl = (id: string): string => `/api/brand/${encodeURIComponent(id)}`;
