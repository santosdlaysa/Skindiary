export const palette = {
  jetBlack: "#30343F",
  ghostWhite: "#FAFAFF",
  lavender: "#E4D9FF",
  indigo: "#273469",
  deepIndigo: "#1E2749",
} as const;

export const theme = {
  colors: {
    ink: palette.jetBlack,
    muted: "rgba(48, 52, 63, 0.68)",
    primary: palette.indigo,
    primaryDark: palette.deepIndigo,
    canvas: palette.ghostWhite,
    surface: palette.ghostWhite,
    soft: palette.lavender,
    softStrong: palette.lavender,
    border: "rgba(39, 52, 105, 0.14)",
    accent: palette.indigo,
    completed: palette.lavender,
    danger: palette.jetBlack,
    dangerBg: palette.lavender,
  },
  radius: { card: 20, control: 14 },
};
