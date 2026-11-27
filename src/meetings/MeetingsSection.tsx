import { tr } from "../i18n";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { getContent } from "../content";
import { serviceIcon } from "../brand/serviceIcons";
import "./meetings.css";

type MeetingsSectionProps = {
  onBook: () => void;
};

/** "Kohtumised": the team statement, the service topics and two actions. */
export default function MeetingsSection({ onBook }: MeetingsSectionProps) {
  const t = getContent();
  return (
    <section
      id="events"
      className="community-section container"
      aria-labelledby="team-title"
    >
      <div id="team" className="community-rail" data-motion="copy">
        <p className="eyebrow">{tr("КОМАНДА И ВСТРЕЧИ")}</p>
        <p>
          {tr("Быть рядом")}
          <br />
          <span>{tr("Находить опору вместе")}</span>
        </p>
      </div>
      <div className="community-body">
        <h2
          id="team-title"
          className="editorial-statement"
          data-motion="heading"
        >
          {tr("Мы помогаем ")}
          <span>{tr("найти опору")}</span>{" "}
          <span className="statement-phrase">
            <img
              className="statement-art statement-leaves"
              src="/images/calm-branch.webp"
              alt=""
              width="512"
              height="512"
              loading="lazy"
            />{" "}
            {tr("слушаем")}
          </span>{" "}
          {tr("вашу историю, вместе ищем ")}
          <span>{tr("подходящую помощь")}</span>
          {tr(" и создаём встречи")}{" "}
          <span className="statement-phrase">
            <img
              className="statement-art statement-round"
              src="/images/service-flower.webp"
              alt=""
              width="512"
              height="560"
              loading="lazy"
            />{" "}
            {tr("где")}
          </span>{" "}
          {tr("можно ")}
          <span>{tr("учиться друг у друга")}</span>
        </h2>
        <ul
          className="meeting-topics"
          aria-label={tr("Темы встреч")}
          data-motion="line"
        >
          {t.services.map((service) => {
            const Icon = serviceIcon(service.id);
            return (
              <li key={service.id}>
                <a href={`/services/#${service.id}`}>
                  <span className="meeting-topic-icon" aria-hidden="true">
                    <Icon size={22} strokeWidth={1.75} />
                  </span>
                  <span className="meeting-topic-title">
                    {service.shortTitle}
                  </span>
                  <ArrowUpRight size={20} aria-hidden="true" />
                </a>
              </li>
            );
          })}
        </ul>
        <div className="meeting-actions" data-motion="copy">
          <button
            type="button"
            className="pill-button"
            onClick={() => onBook()}
            aria-haspopup="dialog"
          >
            <span>{t.common.book}</span>
            <span className="pill-arrow">
              <ArrowRight size={23} aria-hidden="true" />
            </span>
          </button>
          <a className="pill-secondary" href="/team/">
            {tr("Познакомиться с командой")}
            <ArrowUpRight size={20} aria-hidden="true" />
          </a>
        </div>
      </div>
    </section>
  );
}
