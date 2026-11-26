import { Compass } from 'lucide-react';
import { ActionLink, PageContainer } from '../components/PageElements';

export default function NotFoundPage() {
  return (
    <PageContainer>
      <section className="not-found">
        <Compass size={42} aria-hidden="true" />
        <p className="eyebrow">404 · Outside the reconstruction</p>
        <h1>This view is not part of the model.</h1>
        <p>The route may have moved or the address may be incomplete. Return to the exhibit’s starting point.</p>
        <ActionLink to="/">Return home</ActionLink>
      </section>
    </PageContainer>
  );
}
