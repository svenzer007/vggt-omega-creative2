import { Aperture, Boxes, Cuboid, Eye, Orbit, ScanLine } from 'lucide-react';
import { ActionLink, ContentSection, InfoCard, PageContainer, PageHeader, ResearchFigure } from '../components/PageElements';
import { ReconstructionVisual } from '../components/Visuals';

export default function HomePage() {
  return (
    <PageContainer>
      <PageHeader
        eyebrow="Creative Component 2 · Robot Perception"
        title={<>From images to <em>3D.</em></>}
        intro="A photograph records color and appearance on a flat image plane. Recovering the cameras, depths, and scene structure that produced several such images is one of the central problems of geometric vision."
        meta="An educational exploration of Structure from Motion and VGGT-Ω"
        visual={<ReconstructionVisual />}
      />

      <div className="hero-actions" aria-label="Start exploring">
        <ActionLink to="/inside-vggt-omega">Explore the model</ActionLink>
        <ActionLink to="/lab" secondary>Open the lab preview</ActionLink>
      </div>

      <ContentSection
        eyebrow="The central question"
        title="What 3D world could have produced these views?"
        intro="A single pixel identifies a viewing direction, not a unique point in space. Multiple views add geometric constraints: the same scene is observed from different camera positions, allowing cameras and structure to be inferred together."
      >
        <div className="three-card-grid">
          <InfoCard icon={Eye} title="Observe" label="2D evidence">
            <p>Each image is a projection. Texture, edges, and repeated observations provide evidence, but depth has been collapsed.</p>
          </InfoCard>
          <InfoCard icon={Orbit} title="Relate the views" label="Cross-view geometry" accent="violet">
            <p>Correspondences and shared scene content connect image measurements to camera motion and common 3D structure.</p>
          </InfoCard>
          <InfoCard icon={Cuboid} title="Recover geometry" label="3D representation" accent="coral">
            <p>Estimated cameras and depth can be transformed into point maps and geometry that other perception systems may use.</p>
          </InfoCard>
        </div>
      </ContentSection>

      <ContentSection
        eyebrow="Why VGGT-Ω"
        title="Learning a direct route to geometric predictions"
        intro="Classical Structure from Motion builds a reconstruction through explicit matching and iterative optimization. VGGT-Ω instead processes multiple views with a learned feed-forward model and predicts compact camera and depth outputs. This site studies both perspectives rather than treating one as a black box replacement for the other."
      >
        <ResearchFigure
          title="One problem, two families of approach"
          caption="Classical pipelines expose a sequence of geometric estimation steps. Learning-based reconstruction moves much of that reasoning into a trained model, while its outputs still need geometric interpretation."
          label="Orientation map"
        >
          <div className="approach-map">
            <div><Aperture aria-hidden="true" /><span>Classical pipeline</span><small>matches → poses → points → refinement</small></div>
            <b>shared goal:<br />consistent 3D structure</b>
            <div><Boxes aria-hidden="true" /><span>VGGT-Ω</span><small>views → learned representation → cameras + depth</small></div>
          </div>
        </ResearchFigure>
      </ContentSection>

      <ContentSection eyebrow="Learning path" title="Six connected views of the reconstruction problem">
        <div className="learning-path">
          {[
            ['01', 'Structure from Motion', 'Build the classical geometric vocabulary.', '/structure-from-motion', Aperture],
            ['02', 'Inside VGGT-Ω', 'Follow information across views and predictions.', '/inside-vggt-omega', Boxes],
            ['03', 'Understanding outputs', 'Connect camera parameters, depth, and points.', '/outputs', ScanLine],
            ['04', 'Reconstruction lab', 'Preview the future inspection workspace.', '/lab', Cuboid],
          ].map(([n, title, text, to, Icon]) => {
            const PathIcon = Icon as typeof Aperture;
            return (
              <a href={`#${to}`} className="learning-item" key={String(n)}>
                <span>{n as string}</span><PathIcon aria-hidden="true" /><div><strong>{title as string}</strong><small>{text as string}</small></div>
              </a>
            );
          })}
        </div>
      </ContentSection>
    </PageContainer>
  );
}
