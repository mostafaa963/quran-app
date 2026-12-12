interface IconProps {
  name: 'play' | 'pause' | 'prev' | 'next' | 'repeat' | 'book' | 'sound' | 'close' | 'link';
  size?: number;
}

const PATHS: Record<IconProps['name'], string> = {
  play: 'M8 5.2v13.6L19 12z',
  pause: 'M7.5 5h3.2v14H7.5zM13.3 5h3.2v14h-3.2z',
  prev: 'M18 5.2v13.6L8.6 12zM5 5h2.4v14H5z',
  next: 'M6 5.2v13.6L15.4 12zM16.6 5H19v14h-2.4z',
  repeat: 'M7 7h9.2V4.4L20 8l-3.8 3.6V9H8.6v3.2H7zM17 17H7.8v2.6L4 16l3.8-3.6V15h7.6v-3.2H17z',
  book: 'M5 4.5h6.2c.9 0 1.6.3 2.3.9.7-.6 1.4-.9 2.3-.9H19v13h-3.2c-.9 0-1.6.3-2.3.9-.7-.6-1.4-.9-2.3-.9H5z',
  sound: 'M4 9.5h3.2L12 5.4v13.2L7.2 14.5H4zM15.4 8.2a5.4 5.4 0 0 1 0 7.6M17.9 5.7a8.6 8.6 0 0 1 0 12.6',
  close: 'M6 6l12 12M18 6L6 18',
  link: 'M9.5 14.5l5-5M8.6 11.2 6.4 13.4a3.4 3.4 0 0 0 4.8 4.8l2.2-2.2M15.4 12.8l2.2-2.2a3.4 3.4 0 0 0-4.8-4.8l-2.2 2.2',
};

export function Icon({ name, size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path
        d={PATHS[name]}
        fill={name === 'play' || name === 'pause' || name === 'prev' || name === 'next' || name === 'book' ? 'currentColor' : 'none'}
        stroke={name === 'play' || name === 'pause' || name === 'prev' || name === 'next' || name === 'book' ? 'none' : 'currentColor'}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
