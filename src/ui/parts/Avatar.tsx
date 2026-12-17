import type { Person } from '../../store/types';
import { initials } from '../Nav';

/** A person's photo, or their initials when they haven't added one. */
export function Avatar({ person, size = 32, class: cls = 'avatar' }: { person: Pick<Person, 'name' | 'photo'>; size?: number; class?: string }) {
  const style = { width: `${size}px`, height: `${size}px`, fontSize: `${Math.round(size * 0.38)}px` };
  return person.photo
    ? <img class={`${cls} avatar-img`} src={person.photo} alt={person.name} width={size} height={size} style={style} />
    : <span class={cls} aria-hidden="true" style={style}>{initials(person.name)}</span>;
}
