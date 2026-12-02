import { Aperture, Bot, Boxes, Camera, Cuboid, Eye, Images, Orbit, ScanLine, Waypoints } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ActionLink, ContentSection, InfoCard, PageContainer, PageHeader } from '../components/PageElements';
import { HomeReconstructionJourney } from '../features/home/HomeReconstructionJourney';

const learningPath = [
  { number: '01', title: 'Structure from Motion', text: 'Work through correspondences, known teaching poses, computed triangulation, and reprojection refinement.', status: 'Interactive walkthrough', to: '/structure-from-motion', icon: Aperture },
  { number: '02', title: 'Inside VGGT-Ω', text: 'Explore the learned architecture, token flow, attention patterns, training view, and paper evidence.', status: 'Interactive explainers', to: '/inside-vggt-omega', icon: Boxes },
  { number: '03', title: 'Understanding the Outputs', text: 'Select a pixel and follow its depth, camera ray, world point, confidence, and cross-view checks.', status: 'Working pixel-to-3D inspector', to: '/outputs', icon: ScanLine },
  { number: '04', title: '3D Reconstruction Lab', text: 'Preview the intended scene-level inspection workspace and the controls planned for real samples.', status: 'Interface foundation', to: '/lab', icon: Cuboid },
  { number: '05', title: 'Robotics Applications', text: 'Explore simulated scenarios that connect geometric perception to downstream robotic tasks.', status: 'Interactive simulations', to: '/robotics', icon: Bot },
] as const;

export default function HomePage() {
  return (
    <PageContainer>
      <PageHeader
        eyebrow="Creative Component 2 · Robot Perception"
        title={<>From images to <em>3D.</em></>}
        intro="A photograph records color and appearance on a flat image plane. Recovering the cameras, depths, and scene structure that produced several such images is one of the central problems of geometric vision."
        meta="An educational exploration of Structure from Motion and VGGT-Ω"
        visual={<HomeReconstructionJourney />}
      />

      <div className="hero-actions" aria-label="Start exploring">
        <ActionLink to="/structure-from-motion">Begin with Structure from Motion</ActionLink>
        <ActionLink to="/inside-vggt-omega" secondary>Explore the learned model</ActionLink>
      </div>

      <ContentSection
        eyebrow="The central question"
        title="What 3D world could have produced these views?"
        intro="A single pixel identifies a viewing direction, not a unique point in space. Multiple viewpoints add constraints: repeated observations connect cameras to common scene structure."
      >
        <div className="three-card-grid">
          <InfoCard icon={Eye} title="Observe" label="2D evidence">
            <p>Each RGB image is a projection. Appearance remains visible, but depth has been collapsed along every camera ray.</p>
          </InfoCard>
          <InfoCard icon={Orbit} title="Relate the views" label="Cross-view geometry" accent="violet">
            <p>Corresponding observations connect image measurements that came from the same physical scene landmark.</p>
          </InfoCard>
          <InfoCard icon={Cuboid} title="Recover geometry" label="3D representation" accent="coral">
            <p>Camera relationships and viewing rays constrain scene structure that can be represented as depth or 3D points.</p>
          </InfoCard>
        </div>
      </ContentSection>

      <ContentSection
        eyebrow="Perception in context"
        title="SfM is one component in a robotic perception pipeline"
        intro="This site concentrates on the geometric reconstruction step. A complete robot still needs sensing, state estimation, task reasoning, control, and safety mechanisms around it."
      >
        <div className="home-perception-flow" aria-label="Robotic perception pipeline">
          {[
            { label: 'Environment', title: 'Physical scene', text: 'Surfaces, objects, and motion', icon: Waypoints },
            { label: 'Observations', title: 'RGB images', text: 'Color measurements from cameras', icon: Images },
            { label: 'Focus of this site', title: 'SfM / reconstruction', text: 'Infer camera geometry and structure', icon: Aperture, focus: true },
            { label: 'Representation', title: 'Poses + 3D structure', text: 'A geometric description of the scene', icon: Camera },
            { label: 'Downstream use', title: 'Robotics applications', text: 'Localization, mapping, navigation, manipulation', icon: Bot },
          ].map(({ label, title, text, icon: Icon, focus }) => (
            <article className={`home-perception-step${focus ? ' is-focus' : ''}`} key={title}><Icon aria-hidden="true" /><span>{label}</span><strong>{title}</strong><small>{text}</small></article>
          ))}
        </div>
        <div className="home-perception-note">
          <p>VGGT-Ω supplies learned geometric predictions; it is not by itself a complete localization, planning, or control system.</p>
          <Link to="/robotics">Explore robotics applications</Link>
        </div>
      </ContentSection>

      <ContentSection
        eyebrow="Three routes to geometry"
        title="Classical SfM, VGGT, and VGGT-Ω"
        intro="The methods share a geometric goal but organize the computation differently. The learned models predict quantities that can still be interpreted through camera projection and 3D geometry."
      >
        <div className="home-approaches">
          <article className="home-approach">
            <span>Classical SfM</span><h3>Explicit estimation and refinement</h3>
            <div className="home-approach-flow"><i>Images</i><i>Correspondences</i><i>Cameras</i><i>Triangulation</i><i>Bundle adjustment</i></div>
            <p>Builds a reconstruction from verified image relationships, then iteratively reduces geometric inconsistency.</p>
          </article>
          <article className="home-approach">
            <span>VGGT</span><h3>Feed-forward geometric prediction</h3>
            <div className="home-approach-flow"><i>Images</i><i>Learned multi-view representation</i><i>Geometric outputs</i></div>
            <p>Introduced a learned, feed-forward route from multiple views to camera and dense geometric predictions.</p>
          </article>
          <article className="home-approach">
            <span>VGGT-Ω</span><h3>More scalable learned reconstruction</h3>
            <div className="home-approach-flow"><i>Images</i><i>Scalable global exchange</i><i>Cameras + depth</i><i>Derived 3D</i></div>
            <p>Builds on VGGT with architecture and training changes designed for more efficient long-sequence reconstruction, while studying behavior in dynamic scenes.</p>
          </article>
        </div>
        <p className="home-approach-footnote">The detailed architecture, training evidence, and model limitations are examined in Inside VGGT-Ω.</p>
      </ContentSection>

      <ContentSection eyebrow="Learning path" title="Five sections after Home, each with a distinct job">
        <div className="home-learning-path">
          {learningPath.map(({ number, title, text, status, to, icon: Icon }) => (
            <Link className="home-learning-item" to={to} key={number}>
              <span>{number}</span><Icon aria-hidden="true" /><strong>{title}</strong><small>{text}</small><em>{status}</em>
            </Link>
          ))}
        </div>
      </ContentSection>
    </PageContainer>
  );
}
