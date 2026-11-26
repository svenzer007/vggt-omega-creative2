import { Bot, Boxes, Hand, Map, Navigation, ShieldAlert } from 'lucide-react';
import { ContentSection, InfoCard, PageContainer, PageHeader, PlaceholderPanel, ResearchFigure } from '../components/PageElements';
import { RoboticsFlowVisual } from '../components/Visuals';

export default function RoboticsPage() {
  return (
    <PageContainer>
      <PageHeader
        eyebrow="Context · Robotics Applications"
        title={<>Geometry as an input to <em>robot perception</em></>}
        intro="Robots act in a three-dimensional world, so images become more useful when they are connected to camera motion, distance, and scene structure. Reconstruction can supply that geometric context, but it remains one component inside a larger perception-and-action system."
        meta="Reconstruction informs robotics; it is not an autonomous robot system."
      />

      <ContentSection
        eyebrow="System boundary"
        title="Geometry supports decisions made elsewhere"
        intro="A geometric representation can help a downstream system reason about free space, surfaces, object locations, or viewpoint change. Task models, maps, planners, controllers, sensors, and safety mechanisms must still interpret and act on that information."
      >
        <ResearchFigure
          title="From observation to action"
          caption="VGGT-Ω-style outputs occupy the geometric representation stage. The downstream task system and robot action stages are separate, application-specific components."
          label="Robotics systems view"
        >
          <RoboticsFlowVisual />
        </ResearchFigure>
      </ContentSection>

      <ContentSection eyebrow="Application areas" title="Where 3D scene understanding can help">
        <div className="three-card-grid">
          <InfoCard icon={Navigation} title="Localization and mapping" label="Where am I?">
            <p>Camera estimates and reconstructed landmarks can provide relative motion and spatial references that complement a robot’s mapping and localization system.</p>
          </InfoCard>
          <InfoCard icon={Boxes} title="Scene understanding" label="What is around me?" accent="violet">
            <p>Depth and geometry add spatial relationships to appearance, supporting reasoning about surfaces, layout, occlusion, and object arrangement.</p>
          </InfoCard>
          <InfoCard icon={Hand} title="Robotic manipulation" label="Where can I interact?" accent="coral">
            <p>Grasping and placement depend on object pose, accessible surfaces, and free space. Reconstruction may contribute evidence, but precision and uncertainty remain critical.</p>
          </InfoCard>
          <InfoCard icon={Map} title="Navigation context" label="How can I move?" accent="green">
            <p>Geometric observations can help identify obstacles and spatial structure, while a separate mapping and planning stack determines a safe trajectory.</p>
          </InfoCard>
          <InfoCard icon={Bot} title="Spatial representations" label="What can be reused?">
            <p>Geometry-aware features may support downstream models that need a compact description of how views and scene elements relate in space.</p>
          </InfoCard>
          <InfoCard icon={ShieldAlert} title="Limits and open challenges" label="What can fail?" accent="violet">
            <p>Dynamic scenes, calibration errors, scale ambiguity, occlusion, distribution shift, latency, and uncertain geometry all complicate real robotic deployment.</p>
          </InfoCard>
        </div>
      </ContentSection>

      <ContentSection eyebrow="Responsible interpretation" title="What the reconstruction does—and does not—provide">
        <div className="comparison-grid">
          <article><span>Can provide</span><h3>Geometric hypotheses</h3><p>Estimated camera relationships, visible-surface depth, point-based geometry, and learned features that describe spatial evidence in the input views.</p></article>
          <article><span>Does not provide by itself</span><h3>Autonomous behavior</h3><p>Semantic goals, persistent mapping, collision guarantees, action planning, control, real-time validation, or the safety case required for deployment.</p></article>
        </div>
      </ContentSection>

      <ContentSection eyebrow="Future demonstration" title="Explore the same geometry across robotic tasks">
        <PlaceholderPanel
          title="Robotics scenario explorer"
          description="A future version will show how one reconstruction might be consumed differently by localization, scene understanding, and manipulation systems."
          items={['Compare task-specific geometric requirements', 'Reveal where uncertainty enters each pipeline', 'Separate model output from downstream decisions']}
        >
          <div className="scenario-placeholder"><span /><span /><span /><b /></div>
        </PlaceholderPanel>
      </ContentSection>
    </PageContainer>
  );
}
