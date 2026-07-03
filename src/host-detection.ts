export type OpenerBinary = "code" | "cursor";

export function detectOpenerBinary(appName: string): OpenerBinary {
  return appName.toLowerCase().includes("cursor") ? "cursor" : "code";
}
