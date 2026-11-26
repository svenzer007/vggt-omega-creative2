import { Camera, CloudUpload, Eye, Image, Layers3, Orbit, ScanLine, ShieldAlert } from 'lucide-react';
import { ContentSection, InfoCard, PageContainer, PageHeader } from '../components/PageElements';
import { LabViewerVisual } from '../components/Visuals';

export default function ReconstructionLabPage() {
  return (
    <PageContainer className="lab-page">
      <PageHeader
        eyebrow="Workspace preview · 3D Reconstruction Lab"
        title={<>Inspecting a reconstruction from <em>every angle</em></>}
        intro="This future lab will bring input photographs, predicted depth, camera poses, confidence, and 3D points into one coordinated workspace. Version 1 establishes that layout and explains what each view will contribute; it does not upload images or run VGGT-Ω."
        meta="Version 1 · Interface foundation only"
      />

      <section className="lab-workspace" aria-labelledby="viewer-title">
        <div className="lab-toolbar">
          <div><span className="live-dot" />Viewer scaffold</div>
          <div className="toolbar-actions" aria-label="Unavailable viewer controls">
            <button type="button" disabled><Orbit size={15} />Orbit</button>
            <button type="button" disabled><Layers3 size={15} />Layers</button>
            <button type="button" disabled><Eye size={15} />Confidence</button>
          </div>
        </div>
        <div className="workspace-grid">
          <div className="viewer-panel">
            <h2 id="viewer-title" className="sr-only">Future 3D reconstruction viewer</h2>
            <LabViewerVisual />
          </div>
          <aside className="upload-panel">
            <span className="planned-badge"><ShieldAlert size={13} /> Not implemented</span>
            <CloudUpload size={34} aria-hidden="true" />
            <h3>Photo input</h3>
            <p>A future release may accept a related set of scene images. No files are selected, uploaded, stored, or processed in Version 1.</p>
            <button type="button" disabled>Choose photographs</button>
            <small>Planned baseline: genuine precomputed model outputs</small>
          </aside>
        </div>
      </section>

      <ContentSection
        eyebrow="Coordinated evidence"
        title="Four views of the same reconstruction"
        intro="The lab is designed so a selection in one panel can eventually be traced through the others. This helps visitors judge how image evidence becomes geometric structure rather than treating a point cloud as an isolated final result."
      >
        <div className="four-card-grid">
          <InfoCard icon={Image} title="Input photographs" label="Evidence">
            <p>The original views provide appearance, framing, and the pixels from which geometric predictions are made.</p>
          </InfoCard>
          <InfoCard icon={ScanLine} title="Depth and confidence" label="Dense predictions" accent="violet">
            <p>Depth reveals visible surface distance; confidence helps identify which regions deserve closer inspection.</p>
          </InfoCard>
          <InfoCard icon={Camera} title="Estimated cameras" label="View geometry" accent="coral">
            <p>Camera frustums show where each image lies relative to the reconstructed scene and to the other views.</p>
          </InfoCard>
          <InfoCard icon={Layers3} title="Point-cloud geometry" label="3D representation" accent="green">
            <p>Back-projected image samples form points that can be orbited, filtered, and related to their source images.</p>
          </InfoCard>
        </div>
      </ContentSection>

      <ContentSection eyebrow="Planned examples" title="Precomputed scenes before live inference">
        <div className="example-gallery" aria-label="Future precomputed reconstruction examples">
          {['Indoor room', 'Campus exterior', 'Object-centered scene'].map((name, index) => (
            <article key={name}>
              <div className={`example-visual example-${index}`}><span>{String(index + 1).padStart(2, '0')}</span></div>
              <div><strong>{name}</strong><small>Example output coming in a future version</small></div>
            </article>
          ))}
        </div>
        <div className="scope-note">
          <ShieldAlert aria-hidden="true" />
          <p><strong>Capability boundary.</strong> This page does not perform reconstruction. Live inference is an optional future enhancement; the first functional lab will use verified outputs generated outside the website.</p>
        </div>
      </ContentSection>
    </PageContainer>
  );
}
