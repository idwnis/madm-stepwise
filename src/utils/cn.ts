import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// the app's own shadow sizes (index.css), so `shadow-card` replaces a Tailgrids `shadow-sm` instead of stacking
const twMerge = extendTailwindMerge({
  extend: { theme: { shadow: ["card", "pop"] } }
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
