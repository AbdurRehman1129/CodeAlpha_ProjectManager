import { hueFrom, initials } from '../utils.js';

// size: 'sm' | 'md' | 'lg'
export default function Avatar({ name, size = 'md', title }) {
  return (
    <span
      className={`avatar avatar-${size}`}
      style={{ background: `hsl(${hueFrom(name)} 55% 42%)` }}
      title={title === undefined ? name : title}
      aria-hidden="true"
    >
      {initials(name)}
    </span>
  );
}
