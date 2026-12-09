/**
 * Chart colours, all Primer display-scale tokens so light and dark mode just
 * work (Primer flips each scale for dark mode).
 *
 * Validated with the dataviz palette checker (CVD separation, lightness band,
 * contrast) against both #ffffff and #0d1117:
 * - Reading / Maths: blue-5 + orange-5 (categorical, ΔE ≥ 28 under protan/deutan).
 * - Ordered levels (NAPLAN, attendance bands): purple 8 → 6 → 4 → 3, an
 *   ordinal ramp, highest level darkest in light mode / brightest in dark.
 */
export const SERIES_COLOURS = {
  Reading: "var(--display-blue-scale-5)",
  Maths: "var(--display-orange-scale-5)",
  /** One-series charts (wellbeing, attendance) use the Progress accent. */
  single: "var(--display-pink-scale-5)",
} as const;

/** Highest → lowest. */
export const ORDINAL_COLOURS = [
  "var(--display-purple-scale-8)",
  "var(--display-purple-scale-6)",
  "var(--display-purple-scale-4)",
  "var(--display-purple-scale-3)",
] as const;

/**
 * Text printed inside an ordinal segment. The two strong steps are dark in
 * light mode and light in dark mode, so the surface colour reads on them; the
 * two soft steps take the default text colour. Both flip with the theme.
 */
export const ORDINAL_TEXT = ["var(--bgColor-default)", "var(--bgColor-default)", "var(--fgColor-default)", "var(--fgColor-default)"] as const;
