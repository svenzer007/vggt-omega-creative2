import { Cpu, Download, Film, Images, Layers3, Ruler, ScanEye, Sparkles, Upload } from 'lucide-react';
import { ContentSection, InfoCard, PageContainer, PageHeader } from '../components/PageElements';
import { LabWorkspace } from '../features/lab/LabWorkspace';
import '../features/lab/lab.css';
// Published as a static file with the site, so it downloads without any backend.
import buildScriptUrl from '../../scripts/lab/build_lab_scene.py?url';

const PIPELINE = [
  { icon: Film, title: 'A short phone video', text: 'Each room was filmed for 26–31 s on an iPhone (4K, 30 fps), mostly turning on the spot at head height.' },
  { icon: Images, title: '40 sharp frames', text: 'The clip is cut into 40 equal time slots and the sharpest frame of each is kept: about 1.3–1.5 frames per second.' },
  { icon: Cpu, title: 'One forward pass', text: 'VGGT-Ω 1B-512 sees all 40 frames at 688 × 384 together: 8.1 s and 7.8 GB on an RTX 3080 Laptop GPU (8 GB).' },
  { icon: Layers3, title: 'Points, cameras, confidence', text: 'Every depth map is lifted into 3D with its estimated camera; about 0.9 M points per room are kept for the browser.' },
] as const;

export default function ReconstructionLabPage() {
  return (
    <PageContainer className="lab-page">
      <PageHeader
        eyebrow="Hands-on · 3D Reconstruction Lab"
        title={<>Inspecting a reconstruction from <em>every angle</em></>}
        intro="Three phone videos, each turned by VGGT-Ω into camera poses, depth maps, confidence, and a dense point cloud. Orbit the result, filter it, look through the estimated cameras, or play the video beside its reconstruction."
      />

      <LabWorkspace />

      <ContentSection eyebrow="How these were made" title="From a phone video to a point cloud" intro="One Python script built all three scenes. Download it to rebuild them or to run your own videos through the same pipeline.">
        <ol className="lab-pipeline">
          {PIPELINE.map(({ icon: Icon, title, text }, i) => (
            <li key={title}>
              <span className="lab-step">{i + 1}</span>
              <Icon size={18} aria-hidden="true" />
              <strong>{title}</strong>
              <p>{text}</p>
            </li>
          ))}
        </ol>
        <div className="lab-script">
          <a className="action-link" href={buildScriptUrl} download="build_lab_scene.py">Download build_lab_scene.py<Download size={17} aria-hidden="true" /></a>
          <p>Needs a CUDA GPU with 8 GB of memory, ffmpeg, PyTorch, the <a href="https://github.com/facebookresearch/vggt-omega" target="_blank" rel="noreferrer">official VGGT-Ω code<span className="sr-only"> (opens in a new tab)</span></a> and access to its gated checkpoint. Usage is at the top of the file.</p>
        </div>
      </ContentSection>

      <ContentSection eyebrow="Reading the result" title="What the controls reveal">
        <div className="four-card-grid">
          <InfoCard icon={ScanEye} title="Confidence" label="Keep most confident">
            <p>The model scores every depth value. Plain walls, windows, and glass rank low; keeping the top 60 % removes most of the noise without losing structure.</p>
          </InfoCard>
          <InfoCard icon={Sparkles} title="Depth edges" label="Flying pixels" accent="violet">
            <p>Pixels that straddle a jump in depth get values between foreground and background. The edge filter drops them, as the official demo does.</p>
          </InfoCard>
          <InfoCard icon={Ruler} title="No real-world scale" label="Units" accent="coral">
            <p>Distances are in relative units: each room was scaled to a similar size. A known length, or the phone’s motion sensors, would turn them into meters.</p>
          </InfoCard>
          <InfoCard icon={Layers3} title="Up and lens" label="Recovered, not given" accent="green">
            <p>“Up” comes from the average of the estimated cameras. The field of view comes from the model too: it spots that one clip used a narrower lens.</p>
          </InfoCard>
        </div>
      </ContentSection>

      <section className="lab-next" aria-labelledby="lab-next-title">
        <Upload size={22} aria-hidden="true" />
        <div>
          <h3 id="lab-next-title">Your own video, next</h3>
          <p>Uploading a clip for live reconstruction needs a GPU server behind the site. Until that is in place, the lab shows these three precomputed captures.</p>
        </div>
        <button type="button" disabled>Upload a video · coming soon</button>
      </section>
    </PageContainer>
  );
}
