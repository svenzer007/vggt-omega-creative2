import { Bot, Cpu, ScanEye } from 'lucide-react';
import { ContentSection, PageContainer } from '../components/PageElements';
import '../features/robotics/robotics.css';
import { AppGallery } from '../features/robotics/gallery/AppGallery';
import { LiberoPanel, LimitsPanel } from '../features/robotics/panels/Panels';
import { ShowcaseStage } from '../features/robotics/stage/ShowcaseStage';

const PATTERN = [
  { icon: ScanEye, title: 'Frames in', text: 'Any cameras, in any order, even while people and objects move. No calibration board.' },
  { icon: Cpu, title: 'One forward pass', text: 'VGGT-Ω returns every camera’s pose and lens, a depth map with confidence, and a few scene tokens.' },
  { icon: Bot, title: 'The robot decides', text: 'Planners, grasp planners, policies, and safety layers consume those outputs. VGGT-Ω itself never acts.' },
] as const;

export default function RoboticsPage() {
  return (
    <div className="robotics-page">
      <ShowcaseStage />
      <PageContainer className="robotics-rest">
        <section className="robotics-pattern" aria-label="The common pattern">
          {PATTERN.map(({ icon: Icon, title, text }, i) => (
            <div key={title}>
              <span className="pattern-step">{i + 1}</span>
              <Icon size={18} aria-hidden="true" />
              <strong>{title}</strong>
              <p>{text}</p>
            </div>
          ))}
        </section>

        <ContentSection
          eyebrow="More applications · click any card to explore"
          title="Twelve more places VGGT-Ω could help"
          intro="Each card is a small interactive scene you can drag, click, or tune. Open one for a larger view, extra controls, and what would still be needed to make it real. Only the first card is backed by an experiment in the paper; the rest are reasoned from the model’s properties."
        >
          <AppGallery />
        </ContentSection>

        <ContentSection eyebrow="Evidence and limits" title="What the paper shows, and what it doesn’t">
          <div className="panel-stack">
            <LiberoPanel />
            <LimitsPanel />
          </div>
        </ContentSection>

        <p className="robotics-note">
          Every showcase on this page is a simulation that illustrates the kind of output VGGT-Ω produces; the model does not run in your browser.
          Figures marked “paper” come from Wang et al., <a href="https://arxiv.org/abs/2605.15195" target="_blank" rel="noopener noreferrer">VGGT-Ω (arXiv:2605.15195)</a>; other numbers are illustrative.
          Robot models: Franka Emika Panda, Boston Dynamics Spot, Skydio X2 and Intel RealSense D435i from <a href="https://github.com/google-deepmind/mujoco_menagerie" target="_blank" rel="noopener noreferrer">MuJoCo Menagerie</a> (<a href="./models/README.md" target="_blank" rel="noopener noreferrer">licenses</a>).
        </p>
      </PageContainer>
    </div>
  );
}
