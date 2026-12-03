import { ContentSection, PageContainer, PageHeader } from '../components/PageElements';
import { NotProduced, OutputCards, OutputsAtAGlance } from '../features/outputs/OutputCards';
import { HeadlineResults, LimitationsGrid, ResultsExplorer } from '../features/outputs/OutputsPanels';
import { ProjectionExplainer } from '../features/outputs/ProjectionExplainer';
import { Inspector } from '../features/outputs/inspector/Inspector';

export default function OutputsPage() {
  return (
    <PageContainer>
      <PageHeader
        eyebrow="Geometry · Understanding the Outputs"
        title={<>Turning predictions into a <em>3D scene</em></>}
        intro="A reconstruction is not a single object. It is a connected set of camera models, poses, depth estimates, 3D points, and confidence values. Understanding how these quantities relate is essential before they can be visualized or used downstream."
        meta="Pixels + cameras + depth → points in a shared coordinate frame"
      />

      <ContentSection
        id="outputs"
        eyebrow="What comes out"
        title="Six outputs, one geometric description"
        intro="Give VGGT-Ω a few photos and, for each one, it tells you where the camera was, how far away everything is, and how sure it is. From those three answers, simple geometry builds a full 3D model a robot can use. Here is the whole story in one row, then each output in detail."
      >
        <OutputsAtAGlance />
        <OutputCards />
        <NotProduced />
      </ContentSection>

      <ContentSection
        id="connect"
        eyebrow="How the outputs connect"
        title="From one pixel to one point in space"
        intro="This is the pinhole camera model from class, run backwards. A pixel and the intrinsics give a ray, depth picks a point on it, and the pose moves that point into the shared world frame."
      >
        <ProjectionExplainer />
      </ContentSection>

      <ContentSection
        id="inspector"
        eyebrow="Geometry in action"
        title="Click a pixel, follow it into 3D"
        intro="Click any pixel in the image, depth, or confidence map. The same pixel is marked on all three, every step of the formula is filled in with real numbers, and the 3D view highlights the ray from the camera to the point."
      >
        <Inspector />
      </ContentSection>

      <ContentSection
        id="results"
        eyebrow="Reconstruction results"
        title="How accurate are the cameras and depths?"
        intro="Headline numbers from the paper, then the full tables: three static and three dynamic benchmarks, 10 frames per sequence."
      >
        <HeadlineResults />
        <ResultsExplorer />
      </ContentSection>

      <ContentSection
        id="limitations"
        eyebrow="Where it struggles"
        title="Where the outputs can’t be trusted blindly"
        intro="Failure cases and caveats the authors report, each paired with what it means for a robot that consumes these outputs."
      >
        <LimitationsGrid />
      </ContentSection>
    </PageContainer>
  );
}
