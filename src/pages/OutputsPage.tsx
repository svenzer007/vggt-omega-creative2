import { BadgeCheck, Camera, Focus, Gauge, Grid3X3, ScanLine } from 'lucide-react';
import { ContentSection, InfoCard, PageContainer, PageHeader, PlaceholderPanel, ResearchFigure } from '../components/PageElements';
import { GeometryVisual } from '../components/Visuals';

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
        eyebrow="The geometric bridge"
        title="From one image coordinate to one point in space"
        intro="A pixel and camera calibration define a ray. Depth selects a location along that ray. The camera pose then maps that location from the camera’s coordinates into the shared world or reconstruction frame."
      >
        <ResearchFigure
          title="Back-projecting a pixel"
          caption="The selected pixel defines a viewing direction. Its predicted depth locates a surface point; camera extrinsics determine how that point is expressed relative to the other views."
          label="Geometry relationship"
        >
          <GeometryVisual />
        </ResearchFigure>
      </ContentSection>

      <ContentSection eyebrow="Output vocabulary" title="Six pieces of one geometric description">
        <div className="three-card-grid">
          <InfoCard icon={Grid3X3} title="Camera intrinsics" label="Inside the camera">
            <p>Intrinsics describe the projection from camera coordinates to pixels, including focal scaling and the principal point.</p>
          </InfoCard>
          <InfoCard icon={Camera} title="Extrinsics and pose" label="Between frames" accent="violet">
            <p>Rotation and translation relate the camera coordinate frame to a shared reconstruction frame. Convention matters: camera-to-world and world-to-camera transforms are inverses.</p>
          </InfoCard>
          <InfoCard icon={Gauge} title="Depth maps" label="Per-pixel distance" accent="coral">
            <p>A depth map assigns a distance to visible image locations. Depth follows camera rays and should not be confused with a generic grayscale intensity.</p>
          </InfoCard>
          <InfoCard icon={ScanLine} title="Point maps" label="Dense 3D positions" accent="green">
            <p>Back-projected image measurements form 3D points. Their colors may come from the source view, but their positions come from geometry.</p>
          </InfoCard>
          <InfoCard icon={BadgeCheck} title="Confidence estimates" label="Prediction quality">
            <p>Confidence indicates how strongly the model supports a prediction. It is useful for filtering and visualization, but it is not a universal probability of correctness.</p>
          </InfoCard>
          <InfoCard icon={Focus} title="Cross-view relationships" label="Consistency" accent="violet">
            <p>A reconstructed point can be projected into other cameras. Agreement across views provides a way to inspect whether the camera and depth estimates are mutually coherent.</p>
          </InfoCard>
        </div>
      </ContentSection>

      <ContentSection eyebrow="Coordinate frames" title="The same point can have several valid coordinates">
        <div className="coordinate-chain" aria-label="Coordinate transformation chain">
          <div><span>(u, v)</span><strong>Image pixel</strong><small>measurement on a 2D grid</small></div>
          <i>intrinsics⁻¹</i>
          <div><span>d · r</span><strong>Camera point</strong><small>depth along a viewing ray</small></div>
          <i>pose</i>
          <div><span>(X, Y, Z)</span><strong>World point</strong><small>shared 3D frame</small></div>
        </div>
      </ContentSection>

      <ContentSection eyebrow="Future demonstration" title="Link pixels, depth, and 3D positions directly">
        <PlaceholderPanel
          title="Interactive geometry inspector"
          description="A future version will let visitors select a pixel, read its depth and confidence, and locate the corresponding 3D point while switching coordinate frames."
          items={['Pick a pixel in an input image', 'Trace its back-projection ray', 'Compare camera and world coordinates']}
        >
          <div className="inspector-placeholder"><span /><b /><i /></div>
        </PlaceholderPanel>
      </ContentSection>
    </PageContainer>
  );
}
