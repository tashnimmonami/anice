import { ArrowUpRight, type LucideIcon } from "lucide-react";
import { Link } from "react-router";
import type { Capability } from "../domain/capability";

export function ResourceCard({
  item,
  icon: Icon,
  tone,
}: {
  item: Capability;
  icon: LucideIcon;
  tone: "sage" | "peach";
}) {
  return (
    <Link to={item.path} className="resource-card">
      <div className="card-top">
        <span className={"icon-tile " + tone}>
          <Icon aria-hidden="true" size={23} />
        </span>
        <ArrowUpRight aria-hidden="true" size={19} />
      </div>
      <h3>{item.title}</h3>
      <p>{item.summary}</p>
    </Link>
  );
}
