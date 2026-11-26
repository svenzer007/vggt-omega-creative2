import { Combine, Crosshair, Focus, Gauge, GitCompareArrows, Orbit } from 'lucide-react';
import { ContentSection, InfoCard, PageContainer, PageHeader, PlaceholderPanel, ResearchFigure } from '../components/PageElements';
import { SfMPipelineVisual } from '../components/Visuals';

export default function StructureFromMotionPage() {
  return (
    <PageContainer>
      <PageHeader
        eyebrow="Foundations · Structure from Motion"
        title={<>Recovering <em>motion</em> and structure together</>}
        intro="Structure from Motion (SfM) estimates a scene’s 3D structure and the cameras that observed it from a collection of overlapping images. Neither is known at the start: camera motion explains how projections change, while shared scene points constrain that motion."
        meta="Images → correspondences → cameras → sparse geometry → refinement"
      />

      <ContentSection
        eyebrow="Classical pipeline"
        title="A reconstruction assembled through geometric constraints"
        intro="A traditional system turns local image evidence into a globally consistent reconstruction through several distinct stages. Each stage produces information—and uncertainty—for the next."
      >
        <ResearchFigure
          title="The classical SfM chain"
          caption="The stages are shown linearly for clarity, although mature systems revisit estimates, reject inconsistent observations, and refine cameras and points repeatedly."
          label="Pipeline overview"
        >
          <SfMPipelineVisual />
        </ResearchFigure>
      </ContentSection>

      <ContentSection eyebrow="Step by step" title="From image measurements to a common coordinate frame">
        <div className="two-card-grid">
          <InfoCard icon={Focus} title="1. Detect and describe features" label="Local evidence">
            <p>Distinctive image locations are described so the same physical point can be recognized despite changes in viewpoint, scale, or illumination.</p>
          </InfoCard>
          <InfoCard icon={Combine} title="2. Match observations" label="Across images" accent="violet">
            <p>Candidate correspondences connect the views. Robust estimation is essential because repeated textures, moving objects, and weak appearance can produce false matches.</p>
          </InfoCard>
          <InfoCard icon={Orbit} title="3. Estimate camera poses" label="Motion">
            <p>Multi-view geometry constrains relative camera orientation and translation. These estimates place views into a shared reconstruction frame.</p>
          </InfoCard>
          <InfoCard icon={Crosshair} title="4. Triangulate points" label="Structure" accent="coral">
            <p>Rays from corresponding pixels are intersected to estimate 3D landmarks. Wide, accurate baselines generally constrain depth better than nearly identical views.</p>
          </InfoCard>
          <InfoCard icon={Gauge} title="5. Bundle adjustment" label="Joint refinement" accent="green">
            <p>Cameras and points are optimized together so projected 3D landmarks agree with their measured image locations across all views.</p>
          </InfoCard>
          <InfoCard icon={GitCompareArrows} title="6. Validate consistency" label="Quality">
            <p>Reprojection error, track support, and geometric checks reveal which observations agree with the reconstruction and which should be rejected.</p>
          </InfoCard>
        </div>
      </ContentSection>

      <ContentSection
        eyebrow="Two perspectives"
        title="Classical optimization and learned reconstruction"
        intro="Classical SfM exposes explicit intermediate steps and can refine a scene until its image measurements agree. Feed-forward models learn patterns of multi-view geometry from data and can predict reconstruction quantities directly. Their assumptions, failure modes, and computational tradeoffs are different."
      >
        <div className="comparison-grid">
          <article><span>Classical SfM</span><h3>Explicit geometry and iterative refinement</h3><p>Builds feature tracks, estimates cameras, triangulates points, and optimizes a reprojection objective. Performance depends strongly on match quality and scene conditions.</p></article>
          <article><span>Learning-based</span><h3>Predictions shaped by training data</h3><p>Uses a learned representation to exchange information across views and predict geometric outputs. Generalization and calibration must be evaluated rather than assumed.</p></article>
        </div>
      </ContentSection>

      <ContentSection eyebrow="Future demonstration" title="A step-through reconstruction workspace">
        <PlaceholderPanel
          title="Interactive SfM pipeline"
          description="A future version will let visitors reveal how observations propagate from images into poses, triangulated points, and a refined reconstruction."
          items={['Inspect feature tracks across views', 'Compare initial and refined camera poses', 'See how outliers change the solution']}
        >
          <div className="step-placeholder"><i className="active" /><i /><i /><i /><i /></div>
        </PlaceholderPanel>
      </ContentSection>
    </PageContainer>
  );
}
