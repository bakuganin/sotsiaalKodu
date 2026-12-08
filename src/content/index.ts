import { ru } from "./ru";
import { defaultLocale, getLocale, localize, type Locale } from "../i18n";

export { defaultLocale };
export type { Locale };
export const locales = {
  et: { ...localize(ru, "et"), locale: "et" },
  ru,
  en: { ...localize(ru, "en"), locale: "en" },
};
export function getContent(locale: Locale = getLocale()) {
  return locales[locale];
}

// Keep company facts separate from translations and presentation for a future CMS adapter.
export const organization = {
  publicName: "Sotsiaal Kodu",
  name: "Sotsiaalsete Teenuste Kodu OÜ",
  registryCode: "17591732",
  // Natalia Umarova's mobile, provided by the client; it replaces the registry number.
  phone: "+37253495001",
  phoneDisplay: "+372 5349 5001",
  email: "natalia.umarova@gmail.com",
  // Agreed with Eduard East on 03.12.2026; appointments are still arranged in advance.
  hours: "Пн-Пт 9:00-17:00",
  legalAddress: "Tuleviku tn 7, 20307 Narva, Ida-Virumaa, Эстония",
  registeredAddress: "Ida-Viru maakond, Narva linn, Tuleviku tn 7, 20307",
  legalForm: "Osaühing (OÜ) — общество с ограниченной ответственностью",
  registrationDate: "04.09.2026",
  shareCapital: "2 500 €",
  financialYear: "01.01–31.12",
  board: ["Natalia Umarova", "Eduard East"],
  registryCheckedAt: "24.09.2026",
  registryUrl:
    "https://ariregister.rik.ee/est/company/17591732/Sotsiaalsete-Teenuste-Kodu-O%C3%9C",
  // Confirmed by the client on 05.12.2026; must match the Google Business Profile.
  appointmentAddress: "Tuleviku tn 7, 20307 Narva, Ida-Virumaa, Эстония",
  bookingMode: "email",
} as const;
