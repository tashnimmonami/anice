import { ArrowRight, BookOpen, Layers, Sparkles } from "lucide-react";
import { Link } from "react-router";
import { directory, preview, project } from "../../app/capabilities";
import { ResourceCard } from "../../ui/ResourceCard";

export function OverviewPage() {
  return (
    <>
      <header className="page-heading">
        <h1>Workspace overview</h1>
        <p>Your personal workspace.</p>
      </header>
      <section className="welcome">
        <div className="welcome-copy">
          <h2>Explore the workspace</h2>
          <p>
            See how notes, focus tools and connected ideas fit together in a
            preview dashboard.
          </p>
          <div className="actions">
            <Link to={directory.path} className="action secondary">
              Browse capabilities
            </Link>
            <Link to={preview.path} className="action">
              Open Design Preview <ArrowRight size={17} aria-hidden="true" />
            </Link>
          </div>
        </div>
        <div className="welcome-art" aria-hidden="true">
          <div />
          <div />
          <div>
            <Sparkles size={56} />
          </div>
        </div>
      </section>
      <section className="resources" aria-labelledby="resources-title">
        <h2 id="resources-title">Quick access</h2>
        <div className="cards">
          <ResourceCard item={directory} icon={Layers} tone="sage" />
          <ResourceCard item={project} icon={BookOpen} tone="peach" />
        </div>
      </section>
    </>
  );
}
