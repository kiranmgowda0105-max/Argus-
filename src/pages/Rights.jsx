import { useParams } from 'react-router-dom';
import { Phone } from 'lucide-react';
import { ButtonLink, Empty, List, ListRow } from '../components/ui.jsx';
import Markdown from '../components/Markdown.jsx';
import { RIGHTS, rightsBySlug } from '../lib/helpContent.js';
import { BackLink, Call112, Disclaimer, HelpPage, PageTitle } from '../components/HelpParts.jsx';

// /help/rights → topic list; /help/rights/:topic → one page from src/data/rights/<topic>.md
export default function Rights() {
  const { topic } = useParams();

  if (!topic) {
    return (
      <HelpPage>
        <BackLink />
        <PageTitle intro="Plain-language guides using the criminal laws in force since 1 July 2024 (BNS, BNSS, BSA).">Your rights</PageTitle>
        <List>
          {RIGHTS.map((r) => (
            <ListRow key={r.slug} to={`/help/rights/${r.slug}`} title={r.title} subtitle={r.summary} />
          ))}
        </List>
        <Disclaimer />
      </HelpPage>
    );
  }

  const page = rightsBySlug(topic);
  if (!page) {
    return (
      <HelpPage>
        <BackLink to="/help/rights" label="Your rights" />
        <Empty title="This topic was not found" />
      </HelpPage>
    );
  }
  return (
    <HelpPage>
      <BackLink to="/help/rights" label="Your rights" />
      <Disclaimer />
      <article className="-mx-4 border-y border-line bg-white sm:mx-0 sm:rounded-md sm:border-x px-5 py-5">
        <Markdown source={page.source} />
      </article>
      <div className="grid gap-2">
        <Call112 />
        <ButtonLink to="/help/helplines" variant="secondary" icon={Phone}>
          All helplines
        </ButtonLink>
      </div>
    </HelpPage>
  );
}
