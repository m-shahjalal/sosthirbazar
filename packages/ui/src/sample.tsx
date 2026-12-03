import { useId } from "react";

export interface InfoCardProps {
  heading: string;
  description: string;
  items: ReadonlyArray<{ id: string; label: string; value: string }>;
}

export function InfoCard({ heading, description, items }: InfoCardProps) {
  const headingId = useId();
  return (
    <section className="ui-card" aria-labelledby={headingId}>
      <h2 id={headingId} className="ui-card-heading">
        {heading}
      </h2>
      <p className="ui-card-description">{description}</p>
      {items.length > 0 ? (
        <dl className="ui-card-list">
          {items.map((item) => (
            <div key={item.id} className="ui-card-item">
              <dt className="ui-card-label">{item.label}</dt>
              <dd className="ui-card-value">{item.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </section>
  );
}
