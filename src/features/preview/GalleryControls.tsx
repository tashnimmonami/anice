import { useState } from "react";
import { Link } from "react-router";
import { preview, project, directory } from "../../app/capabilities";
import { Badge, Button, Card, Dialog, Input } from "../../ui/Primitives";

export function GalleryControls({ noteSize }: { noteSize: number }) {
  const [sampleRemoved, setSampleRemoved] = useState(false);

  return (
    <>
      <Card>
        <h2>Form controls</h2>
        <div className="gallery-fields">
          <label>
            Note title
            <Input defaultValue="Fieldwork draft" />
          </label>
          <label>
            Collection
            <select className="input" defaultValue="research">
              <option value="research">Research</option>
              <option value="reading">Reading</option>
            </select>
          </label>
          <label className="gallery-check">
            <input type="checkbox" defaultChecked /> Pin to collection
          </label>
        </div>
      </Card>
      <Card>
        <h2>Navigation</h2>
        <nav className="gallery-nav" aria-label="Gallery navigation example">
          <Link to={preview.path} aria-current="page">
            Design Preview
          </Link>
          <Link to={directory.path}>Capability directory</Link>
          <Link to={project.path}>Project guide</Link>
        </nav>
      </Card>
      <Card>
        <h2>Editor content</h2>
        <label className="gallery-fields">
          <span>
            Practice draft <Badge>Session only</Badge>
          </span>
          <textarea
            className="input note-paper"
            style={{ fontSize: noteSize }}
            rows={4}
            defaultValue="Compare the field notes before tagging recurring themes."
          />
        </label>
        <p className="gallery-caption">
          Example inline code <code>topic:fieldwork</code>
        </p>
      </Card>
      <Card>
        <h2>Destructive action</h2>
        {!sampleRemoved && <Badge>Fieldwork draft</Badge>}
        <p className="gallery-caption" role="status">
          {sampleRemoved
            ? "Sample removed from this gallery."
            : "Fieldwork draft is in this gallery."}
        </p>
        <div className="actions">
          <Dialog
            title="Remove example note?"
            trigger="Preview removal"
            triggerClassName="secondary"
            triggerLabel="Preview removal"
          >
            {(close) => (
              <>
                <p>
                  This removes the fictional Fieldwork draft from the gallery
                  example.
                </p>
                <div className="actions">
                  <Button className="secondary" onClick={close}>
                    Cancel
                  </Button>
                  <Button
                    className="danger"
                    onClick={() => {
                      setSampleRemoved(true);
                      close();
                    }}
                  >
                    Remove sample
                  </Button>
                </div>
              </>
            )}
          </Dialog>
          {sampleRemoved && (
            <Button
              className="secondary"
              onClick={() => setSampleRemoved(false)}
            >
              Undo removal
            </Button>
          )}
        </div>
      </Card>
    </>
  );
}
