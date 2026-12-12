import {
  Activity,
  CalendarClock,
  FileText,
  Network,
  Timer,
  WifiOff,
} from "lucide-react";
import { Badge, Card, State, Tooltip } from "../../ui/Primitives";
import type { AppearanceSettings } from "../../app/appearance";
import { StyleSelector } from "../../app/StyleSelector";
import { GalleryControls } from "./GalleryControls";
import { Tabs } from "../../ui/Tabs";

const activity = [
  "011203150243",
  "101323041133",
  "232013245011",
  "012345023312",
  "100021302240",
  "012203424101",
  "001123014320",
] as const;

function Heatmap() {
  return (
    <figure className="heatmap">
      <div className="heatmap-grid" aria-hidden="true">
        {activity.flatMap((row, day) =>
          [...row].map((level, week) => (
            <span key={day + "-" + week} data-level={level} />
          )),
        )}
      </div>
      <figcaption>
        <span>12 weeks of sample activity</span>
        <span
          className="heatmap-legend"
          aria-label="Intensity from less to more"
        >
          Less{" "}
          {[0, 1, 2, 3, 4, 5].map((level) => (
            <i key={level} data-level={level} />
          ))}{" "}
          More
        </span>
      </figcaption>
      <details className="activity-values">
        <summary>View activity counts</summary>
        <table aria-label="Daily activity by week">
          <thead>
            <tr>
              <th scope="col">Week</th>
              {["M", "Tu", "W", "Th", "F", "Sa", "Su"].map((day) => (
                <th scope="col" key={day}>
                  {day}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: activity[0].length }, (_, week) => (
              <tr key={week}>
                <th scope="row">{week + 1}</th>
                {activity.map((days, index) => (
                  <td key={index}>{days[week]}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

function KnowledgeGraph() {
  return (
    <figure className="graph">
      <div className="graph-plot" aria-hidden="true">
        <i className="edge edge-one" />
        <i className="edge edge-two" />
        <i className="edge edge-three" />
        <span className="node node-core">Fieldwork</span>
        <span className="node node-one">Light</span>
        <span className="node node-two">Places</span>
        <span className="node node-three">Color</span>
      </div>
      <figcaption>Fieldwork connects to Light, Places and Color.</figcaption>
    </figure>
  );
}

export function DesignPreviewPage({
  noteSize,
  appearance,
}: {
  noteSize: number;
  appearance: AppearanceSettings;
}) {
  return (
    <>
      <header className="page-heading preview-heading">
        <Badge>Fictional examples</Badge>
        <h1>Design Preview</h1>
        <p>Sample notes, timers and charts show how a workspace could look.</p>
      </header>
      <Tabs
        label="Design Preview views"
        items={[
          {
            label: "Dashboard",
            body: (
              <div className="bento">
                <Card className="note-card">
                  <div className="card-label">
                    <FileText aria-hidden="true" /> Sample note
                  </div>
                  <h2>Field notes on quiet places</h2>
                  <div className="note-paper" style={{ fontSize: noteSize }}>
                    <p>
                      Look for spaces where the light changes slowly. Sketch the
                      window before the room, and listen for what falls quiet
                      between footsteps.
                    </p>
                  </div>
                  <Badge>Fieldwork</Badge>
                </Card>
                <Card className="countdown-card">
                  <div className="card-label">
                    <CalendarClock aria-hidden="true" /> Countdown
                  </div>
                  <p className="metric">
                    04 <span>days</span>
                  </p>
                  <h2>Studio review</h2>
                  <p>Sample deadline</p>
                </Card>
                <Card className="focus-card">
                  <div className="card-label">
                    <Timer aria-hidden="true" /> Focus timer
                  </div>
                  <p className="metric">25:00</p>
                  <p>Sample focus session</p>
                </Card>
                <Card className="activity-card">
                  <div className="card-label">
                    <Activity aria-hidden="true" /> Activity heatmap
                  </div>
                  <Heatmap />
                </Card>
                <Card className="graph-card">
                  <div className="card-label">
                    <Network aria-hidden="true" /> Knowledge graph
                  </div>
                  <KnowledgeGraph />
                </Card>
              </div>
            ),
          },
          {
            label: "Component states",
            body: (
              <>
                <div className="gallery-heading">
                  <h2>Component gallery</h2>
                  <StyleSelector appearance={appearance} />
                </div>
                <div className="cards state-grid">
                  <GalleryControls noteSize={noteSize} />
                  <Card>
                    <h2>Activity heatmap</h2>
                    <Heatmap />
                  </Card>
                  <Card>
                    <h2>Knowledge graph</h2>
                    <KnowledgeGraph />
                  </Card>

                  <Card>
                    <State title="No matching notes">
                      <p>Try a different search term.</p>
                    </State>
                  </Card>
                  <Card>
                    <State title="Loading notes" kind="loading">
                      <p>Loading state example</p>
                    </State>
                  </Card>
                  <Card>
                    <State title="Couldn’t open the note" kind="error">
                      <p>Error state example</p>
                    </State>
                  </Card>
                  <Card>
                    <State title="Offline" kind="offline">
                      <p>
                        <WifiOff size={16} aria-hidden="true" /> Connection
                        unavailable
                      </p>
                    </State>
                  </Card>
                  <Card>
                    <h2>Tooltip</h2>
                    <Tooltip text="Example of contextual help for a control.">
                      <span className="badge">Focus or hover for help</span>
                    </Tooltip>
                  </Card>
                </div>
              </>
            ),
          },
        ]}
      />
    </>
  );
}
