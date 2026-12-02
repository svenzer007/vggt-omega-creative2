import { AlertTriangle, Aperture, Combine, Focus, Gauge, GitCompareArrows, Orbit } from 'lucide-react';
import { ActionLink, ContentSection, InfoCard, PageContainer, PageHeader, ResearchFigure } from '../components/PageElements';
import { SfMPipelineVisual } from '../components/Visuals';
import { SfMWalkthrough } from '../features/sfm/SfMWalkthrough';

const limitations = [
  ['Geometric ambiguity', 'Insufficient parallax', 'Nearly co-located views produce almost parallel rays, so depth becomes physically weakly constrained.'],
  ['Missing evidence', 'Weak image overlap', 'Without shared observations, separate views cannot be connected into one reconstruction component.'],
  ['Appearance failure', 'Textureless or repetitive regions', 'Local evidence may be absent or may look alike in many locations, making correspondence unreliable.'],
  ['Data association', 'Incorrect correspondences', 'A false match links different physical points and can corrupt pose estimation, triangulation, and refinement.'],
  ['Scene assumption', 'Independent motion', 'Moving objects violate the static-scene relationship used by a classical geometric reconstruction.'],
  ['Gauge freedom', 'Scale ambiguity', 'Monocular images recover structure only up to an overall scale unless a metric reference is available.'],
  ['Computation', 'Iterative cost', 'Robust estimation and bundle adjustment repeatedly revisit cameras, landmarks, and observations.'],
] as const;

export default function StructureFromMotionPage() {
  return (
    <PageContainer>
      <PageHeader
        eyebrow="Foundations · Structure from Motion"
        title={<>Recovering <em>motion</em> and structure together</>}
        intro="Structure from Motion (SfM) estimates a scene’s 3D structure and the cameras that observed it from overlapping images. Camera motion explains how projections change, while shared scene points constrain that motion."
        meta="Images → correspondences → cameras → sparse geometry → refinement"
      />

      <ContentSection
        eyebrow="Classical pipeline"
        title="A reconstruction assembled through geometric constraints"
        intro="A traditional system turns local image evidence into a globally consistent reconstruction through distinct stages. Mature systems revisit estimates, reject inconsistent observations, and refine cameras and points repeatedly."
      >
        <ResearchFigure title="The classical SfM chain" caption="The linear presentation is a teaching aid; practical systems loop between matching, geometric verification, registration, triangulation, and optimization." label="Pipeline overview">
          <SfMPipelineVisual />
        </ResearchFigure>
      </ContentSection>

      <ContentSection eyebrow="Connected walkthrough" title="Carry one synthetic scene through six SfM stages" intro="Every panel below uses one shared deterministic scene. Image measurements come from valid pinhole projection; triangulation and point refinement are computed in the browser. Known teaching poses are never presented as estimated results.">
        <SfMWalkthrough />
      </ContentSection>

      <ContentSection eyebrow="What each stage contributes" title="From image evidence to a common coordinate frame">
        <div className="two-card-grid">
          <InfoCard icon={Focus} title="Detect and describe" label="Local evidence"><p>Distinctive image locations are represented so repeated physical points can be proposed across changes in viewpoint or appearance.</p></InfoCard>
          <InfoCard icon={Combine} title="Match and verify" label="Across images" accent="violet"><p>Candidate correspondences form tracks. Robust geometric checks are needed because similar texture and moving content create false matches.</p></InfoCard>
          <InfoCard icon={Orbit} title="Estimate cameras" label="Motion"><p>Multi-view constraints recover relative orientation and translation direction, placing registered views in a shared reconstruction frame.</p></InfoCard>
          <InfoCard icon={Aperture} title="Triangulate landmarks" label="Structure" accent="coral"><p>Back-projected rays from corresponding pixels constrain 3D points. Baseline, measurement accuracy, and scene depth govern stability.</p></InfoCard>
          <InfoCard icon={Gauge} title="Bundle adjustment" label="Joint refinement" accent="green"><p>Cameras and landmarks are jointly adjusted so their projections agree with observed image measurements across the view graph.</p></InfoCard>
          <InfoCard icon={GitCompareArrows} title="Validate consistency" label="Quality"><p>Reprojection residuals, track support, and cheirality checks expose observations that disagree with the current reconstruction.</p></InfoCard>
        </div>
      </ContentSection>

      <ContentSection eyebrow="Where classical SfM struggles" title="Some failures come from physics; others from the pipeline" intro="No implementation can recover information the views do not constrain. Other failures arise because correspondence, robustness, or optimization did not find the correct geometric explanation.">
        <div className="sfm-limitations">
          {limitations.map(([kind, title, text]) => <article className="sfm-limitation" key={title}><span>{kind}</span><h3>{title}</h3><p>{text}</p></article>)}
        </div>
      </ContentSection>

      <ContentSection eyebrow="The learned alternative" title="From an explicit pipeline to feed-forward predictions">
        <div className="sfm-transition">
          <div>
            <blockquote>“Classical SfM reconstructs geometry through explicit correspondences, camera estimation, triangulation, and optimization. Can a learned model predict the same geometric quantities directly from images?”</blockquote>
            <p>VGGT and VGGT-Ω offer feed-forward alternatives, while their camera and depth outputs remain interpretable through the projection geometry used in this walkthrough.</p>
          </div>
          <div className="sfm-transition-actions">
            <ActionLink to="/inside-vggt-omega">Continue to Inside VGGT-Ω</ActionLink>
            <ActionLink to="/outputs" secondary>Inspect pixel-to-3D outputs</ActionLink>
          </div>
        </div>
      </ContentSection>

      <div className="scope-note"><AlertTriangle size={20} aria-hidden="true" /><p><strong>Scope of the demonstration:</strong> it does not implement feature detection, essential-matrix estimation, RANSAC, PnP, or full joint bundle adjustment. Those algorithms are described where relevant, but the controlled synthetic setup keeps the implemented geometry inspectable and reliable.</p></div>
    </PageContainer>
  );
}
