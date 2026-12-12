import { Link } from "react-router";
import { ArrowRight } from "lucide-react";
import { capabilities } from "../../app/capabilities";

export function CapabilitiesPage() {
  return (
    <>
      <header className="page-heading">
        <h1>Capability directory</h1>
        <p>Available in this build</p>
      </header>
      <ul className="directory">
        {capabilities.map((item) => (
          <li key={item.id}>
            <Link to={item.path}>
              <div>
                <h2>{item.title}</h2>
                <p>{item.summary}</p>
              </div>
              <ArrowRight size={20} aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
