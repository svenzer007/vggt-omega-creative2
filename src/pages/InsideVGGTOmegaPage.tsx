import { ArrowDownUp, BrainCircuit, Camera, Database, Layers3, Network } from 'lucide-react';
import { ContentSection, InfoCard, PageContainer, PageHeader, ResearchFigure } from '../components/PageElements';
import { ArchitectureVisual } from '../components/Visuals';
import { ArchitectureExplorer } from '../features/inside-vggt/ArchitectureExplorer';
import { AttentionExplorer } from '../features/inside-vggt/AttentionExplorer';
import { EvidenceCharts } from '../features/inside-vggt/EvidenceCharts';

export default function InsideVGGTOmegaPage() {
  return (
    <PageContainer>
      <PageHeader
        eyebrow="Model · Inside VGGT-Ω"
        title={<>A learned model for <em>multi-view geometry</em></>}
        intro="VGGT-Ω is a feed-forward reconstruction model that accepts one or more images and predicts camera parameters and dense geometry. Its design focuses on scaling reconstruction with more data and model capacity while making information exchange across views more efficient."
        meta="This page summarizes the published model; it does not run inference."
      />

      <ContentSection
        eyebrow="Input to output"
        title="One shared representation, several geometric predictions"
        intro="Each view begins as image tokens. The model combines within-view detail with information that must be shared across the image set, then uses a shared dense prediction architecture to produce camera and depth-related outputs."
      >
        <ResearchFigure
          title="Simplified VGGT-Ω information flow"
          caption="This educational figure emphasizes the roles of view tokens, register-based exchange, and shared prediction. The interactive diagram below follows the paper block by block."
          label="Architecture overview"
        >
          <ArchitectureVisual />
        </ResearchFigure>
      </ContentSection>

      <ContentSection eyebrow="Core ideas" title="What changes as information moves across views">
        <div className="three-card-grid">
          <InfoCard icon={Camera} title="Images become tokens" label="Input representation">
            <p>Visual features preserve spatial evidence within each frame while giving the network a representation it can compare and combine across views.</p>
          </InfoCard>
          <InfoCard icon={Network} title="Views exchange context" label="Multi-view reasoning" accent="violet">
            <p>Reconstruction requires more than independent image predictions. Shared context helps a view interpret ambiguous appearance using evidence from the rest of the sequence.</p>
          </InfoCard>
          <InfoCard icon={ArrowDownUp} title="Registers carry global information" label="Efficient exchange" accent="coral">
            <p>Learned register tokens act as compact carriers for global information, reducing reliance on expensive dense global attention between every visual token.</p>
          </InfoCard>
          <InfoCard icon={Layers3} title="A shared prediction design" label="Dense outputs" accent="green">
            <p>A simplified shared dense prediction architecture turns the learned representation into the geometric quantities needed for reconstruction.</p>
          </InfoCard>
          <InfoCard icon={Database} title="Scale the training data" label="Learning signal">
            <p>The work develops data and annotation strategies for scaling reconstruction training, including static and dynamic content and additional self-supervised data.</p>
          </InfoCard>
          <InfoCard icon={BrainCircuit} title="Geometry as a representation" label="Beyond reconstruction" accent="violet">
            <p>The paper also studies whether learned geometric features can support downstream spatial tasks. That transfer is evidence to investigate, not a claim of complete robot intelligence.</p>
          </InfoCard>
        </div>
      </ContentSection>

      <ContentSection
        id="architecture"
        eyebrow="Interactive architecture"
        title="Follow the frames through the network"
        intro="Click any block to see what it does, the numbers behind it, how it connects to classical SfM, and where its output goes in a robot. Switch to the training view or the comparison with VGGT, or press play for a narrated walkthrough."
      >
        <ArchitectureExplorer />
      </ContentSection>

      <ContentSection
        id="attention"
        eyebrow="Information exchange"
        title="Who talks to whom?"
        intro="The backbone moves information between frames, which is how VGGT-Ω recovers multi-view geometry without explicit feature matching. Choose an attention type, then click a token to see which tokens it attends to. Three frames are shown with a few tokens each; the real model has hundreds of image tokens and 16 registers per frame."
      >
        <AttentionExplorer />
      </ContentSection>

      <ContentSection
        eyebrow="Prediction targets"
        title="Why cameras and depth are a compact reconstruction interface"
        intro="Camera parameters describe how each view was formed, while depth assigns a distance to image pixels. Together they can be used to back-project image observations into 3D, relate views, and construct point-based geometry."
      >
        <div className="output-strip">
          <div><span>01</span><strong>Camera parameters</strong><small>where each view is and how it projects</small></div>
          <i aria-hidden="true">+</i>
          <div><span>02</span><strong>Depth</strong><small>how far visible surfaces lie along camera rays</small></div>
          <i aria-hidden="true">→</i>
          <div><span>03</span><strong>3D geometry</strong><small>points expressed in a common frame</small></div>
        </div>
      </ContentSection>

      <ContentSection
        id="evidence"
        eyebrow="Experimental evidence"
        title="Do these design choices help?"
        intro="Numbers from the paper’s ablations and benchmarks. Each chart pairs a design choice with what changed when the authors removed or swapped it."
      >
        <EvidenceCharts />
      </ContentSection>
    </PageContainer>
  );
}
