/**
 * The only V2 strings that may be shown BEFORE authentication: the entrance screen.
 * They are verbatim copies of gift.config.ts `legacy.login` (asserted by
 * tests/unit/content-preservation.test.ts). Nothing personal from the story lives here.
 */
export const LOGIN = {
  seal: "ف",
  eyebrow: "A small gift",
  title: "فرشته",
  subtitle: "Senin için saklanan küçük bir şey var.",
  placeholder: "şifreni gir...",
  ariaLabel: "Şifre",
  button: "Aç",
} as const;

export const LOGIN_ERRORS = {
  empty: "Önce şifreyi yazmalısın.",
  wrong: "Şifre doğru değil.",
  network: "Şu anda bağlantı kurulamadı. Biraz sonra tekrar dene.",
  notConfigured: "Site şifresi sunucuda ayarlanmamış.",
  tooMany: "Çok fazla deneme. Bir dakika sonra tekrar deneyebilirsin.",
} as const;

export const DOCUMENT_TITLE = "فرشته";
