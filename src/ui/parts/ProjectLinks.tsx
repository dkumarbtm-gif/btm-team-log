import { isWebAddress } from '../../store/checks';
import type { Project, ProjectLink } from '../../store/types';

/** A project's links, opening in a new tab. Only http(s) addresses ever become links. */
export function ProjectLinks({ links }: { links: ProjectLink[] }) {
  const safe = links.filter((l) => isWebAddress(l.url));
  if (!safe.length) return null;
  return (
    <ul class="project-links">
      {safe.map((l, i) => <li key={i}><a href={l.url} target="_blank" rel="noopener noreferrer">{l.label}</a></li>)}
    </ul>
  );
}

/** A project's description and links, under its name. */
export function ProjectAbout({ project }: { project: Project }) {
  return (
    <>
      {project.description && <p class="project-desc">{project.description}</p>}
      <ProjectLinks links={project.links} />
    </>
  );
}
