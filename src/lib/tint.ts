export type Tint = "yellow" | "green" | "blue" | "pink" | "purple";

/** Static class names so Tailwind can see them. */
export const TINT_BG: Record<Tint, string> = {
  yellow: "bg-tint-yellow",
  green: "bg-tint-green",
  blue: "bg-tint-blue",
  pink: "bg-tint-pink",
  purple: "bg-tint-purple",
};

const ROTATION: Tint[] = ["yellow", "green", "blue", "pink", "purple"];

/** The same tag always gets the same colour. */
export function tintForTag(tag: string): Tint {
  let h = 0;
  for (let i = 0; i < tag.length; i++) h = (h * 31 + tag.charCodeAt(i)) >>> 0;
  return ROTATION[h % ROTATION.length];
}
