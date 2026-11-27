import { ArrowUpRight, BookOpen } from "lucide-react";
import { getContent } from "../content";
import "./team.css";

type TeamListProps = {
  onBook: () => void;
};

/** Names and roles without photos; only Natalia's card carries a profile. */
export function TeamList({ onBook }: TeamListProps) {
  const t = getContent();
  return (
    <ul className="team-list" data-motion="card">
      {t.team.map((member, index) => {
        const number = String(index + 1).padStart(2, "0");
        const heading = (
          <>
            <span className="team-member-index" aria-hidden="true">
              {number}
            </span>
            <h2 className="team-member-name">{member.name}</h2>
            <p className="team-member-role">{member.role}</p>
          </>
        );
        if (!("profile" in member))
          return (
            <li
              id={member.id}
              className={`team-member team-${member.id}`}
              key={member.id}
            >
              {heading}
            </li>
          );
        const { profile } = member;
        return (
          <li
            id={member.id}
            className={`team-member team-member-featured team-${member.id}`}
            key={member.id}
          >
            <div className="team-member-heading">
              {heading}
              <p className="team-profile-qualification">
                <BookOpen size={21} aria-hidden="true" />
                <span>{profile.qualification}</span>
              </p>
            </div>
            <div className="team-profile">
              <p className="team-profile-kicker">{profile.kicker}</p>
              <p className="team-profile-lead">{profile.lead}</p>
              <p className="team-profile-description">{profile.description}</p>
              <dl className="team-profile-facts">
                {profile.facts.map((fact) => (
                  <div key={fact.label}>
                    <dt>{fact.label}</dt>
                    <dd>{fact.value}</dd>
                  </div>
                ))}
              </dl>
              <div className="team-profile-bottom">
                <span className="team-topics-label">
                  {t.teamSection.expertiseLabel}
                </span>
                <ul className="team-topics">
                  {profile.topics.map((topic) => (
                    <li key={topic}>{topic}</li>
                  ))}
                </ul>
                <button
                  type="button"
                  className="team-contact-link"
                  onClick={() => onBook()}
                  aria-haspopup="dialog"
                >
                  {t.teamSection.contact}
                  <ArrowUpRight size={18} aria-hidden="true" />
                </button>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
