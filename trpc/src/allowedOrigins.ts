export const allowedOriginsFrom = (setting: string | undefined): readonly string[] =>
  (setting ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter((origin) => origin !== "");
