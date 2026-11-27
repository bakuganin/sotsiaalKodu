import { useId } from "react";
import type { Locale } from "../i18n";

/**
 * Decorative inline flags (Windows does not draw flag emoji). Russian shows
 * the letters "RU" instead of a state flag, as the client asked.
 */
export function LanguageFlag({ code }: { code: Locale }) {
  // Unique clip ids keep several Union Jacks on one page valid.
  const id = useId().replace(/:/g, "");
  if (code === "ru")
    return (
      <span className="language-flag language-flag-text" aria-hidden="true">
        RU
      </span>
    );
  return (
    <span className="language-flag" aria-hidden="true">
      {code === "et" && (
        <svg viewBox="0 0 33 21" preserveAspectRatio="xMidYMid slice">
          <rect width="33" height="21" fill="#fff" />
          <rect width="33" height="7" fill="#0072ce" />
          <rect y="7" width="33" height="7" fill="#000" />
        </svg>
      )}
      {code === "en" && (
        <svg viewBox="0 0 60 30" preserveAspectRatio="xMidYMid slice">
          <clipPath id={`${id}-flag`}>
            <path d="M0 0v30h60V0z" />
          </clipPath>
          <clipPath id={`${id}-cross`}>
            <path d="M30 15h30v15zv15H0zH0V0zV0h30z" />
          </clipPath>
          <g clipPath={`url(#${id}-flag)`}>
            <path d="M0 0v30h60V0z" fill="#012169" />
            <path d="M0 0l60 30m0-30L0 30" stroke="#fff" strokeWidth="6" />
            <path
              d="M0 0l60 30m0-30L0 30"
              clipPath={`url(#${id}-cross)`}
              stroke="#c8102e"
              strokeWidth="4"
            />
            <path d="M30 0v30M0 15h60" stroke="#fff" strokeWidth="10" />
            <path d="M30 0v30M0 15h60" stroke="#c8102e" strokeWidth="6" />
          </g>
        </svg>
      )}
    </span>
  );
}
