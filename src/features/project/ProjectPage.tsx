import { Download, ExternalLink } from "lucide-react";
import { build } from "../../app/build";
import licenseFile from "../../../LICENSE?url";
import noticeFile from "../../../THIRD_PARTY_NOTICES.md?url";

export function ProjectPage({ appearanceLabel }: { appearanceLabel: string }) {
  return (
    <>
      <header className="page-heading">
        <h1>Project guide</h1>
        <p>{build.name} is a free, open-source workspace in development.</p>
      </header>
      <section className="info-panel">
        <h2>About this build</h2>
        <p>
          This first release provides the workspace shell and capability
          directory. Personal note editing is planned for a later phase.
        </p>
        <dl className="facts">
          <div>
            <dt>Version</dt>
            <dd>{build.version}</dd>
          </div>
          <div>
            <dt>Appearance</dt>
            <dd>{appearanceLabel}</dd>
          </div>
          <div>
            <dt>License</dt>
            <dd>{build.license}</dd>
          </div>
        </dl>
      </section>
      <section className="info-panel">
        <h2>Source and licenses</h2>
        <div className="text-links">
          <a href="https://github.com/tashnimmonami/anice">
            Project repository <ExternalLink size={15} aria-hidden="true" />
          </a>
          <a href={licenseFile} download="LICENSE">
            Application license <Download size={15} aria-hidden="true" />
          </a>
          <a href={noticeFile} download="THIRD_PARTY_NOTICES.md">
            Third-party notices <Download size={15} aria-hidden="true" />
          </a>
        </div>
      </section>
    </>
  );
}
