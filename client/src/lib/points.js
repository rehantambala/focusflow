// Key points sometimes arrive with a leading dash or bullet from the source file. The list draws its own markers, so the text is shown without one.
export const cleanPoint = p => String(p ?? "").replace(/^\s*(?:[-–—•*]\s+|[–—•]\s*)/, "").trim();
export const cleanPoints = ps => (ps || []).map(cleanPoint).filter(Boolean);
