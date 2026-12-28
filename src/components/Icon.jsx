const PATHS = {
  settings: <><circle cx="12" cy="12" r="3"/><path d="M12 3l1.2 2.6 2.8 1.2 2.6-.9 1.5 2.6-2.2 1.9v3.2l2.2 1.9-1.5 2.6-2.6-.9-2.8 1.2L12 21l-1.2-2.6L8 17.2l-2.6.9-1.5-2.6 2.2-1.9v-3.2L3.9 8.5l1.5-2.6 2.6.9 2.8-1.2z"/></>,
  grid: <><rect x="3" y="4" width="8" height="7" rx="1.2"/><rect x="13" y="4" width="8" height="7" rx="1.2"/><rect x="3" y="13" width="8" height="7" rx="1.2"/><rect x="13" y="13" width="8" height="7" rx="1.2"/></>,
  gridSmall: <path d="M3 4h4v6H3zM10 4h4v6h-4zM17 4h4v6h-4zM3 14h4v6H3zM10 14h4v6h-4zM17 14h4v6h-4z"/>,
  gridLarge: <><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 15h18"/></>,
  list: <path d="M3 5h4v3H3zM10 6.5h11M3 10.5h4v3H3zM10 12h11M3 16h4v3H3zM10 17.5h11"/>,
  live: <><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 9h18M10 12l5 3-5 3z"/></>,
  shield: <><path d="M12 3l8 3v6c0 4-4 7-8 9-4-2-8-5-8-9V6z"/><path d="M9 12l2 2 4-4"/></>,

  search: <><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.500 4.500"/></>, plus: <path d="M12 5v14M5 12h14"/>, x: <path d="M6 6l12 12M18 6L6 18"/>, down: <path d="M7 10l5 5 5-5"/>, back: <path d="M14.500 5.500L8 12l6.500 6.500"/>,
  dots: <><circle cx="5.500" cy="12" r="1" fill="currentColor"/><circle cx="12" cy="12" r="1" fill="currentColor"/><circle cx="18.500" cy="12" r="1" fill="currentColor"/></>,
  star: <path d="M12 3.500l2.600 5.400 5.900.8-4.300 4.100 1.100 5.900L12 16.900l-5.300 2.800 1.100-5.900L3.500 9.700l5.900-.8z"/>, open: <path d="M8 16l8-8M9.500 8H16v6.500"/>,
  edit: <path d="M4.500 19.500l1-4.500L15.800 4.700a1.500 1.500 0 0 1 2.100 0l1.400 1.400a1.500 1.500 0 0 1 0 2.100L9 18.500z"/>, trash: <path d="M4.500 7h15M9.500 7V4.500h5V7M6.500 7l.8 12.500h9.400L17.500 7"/>, copy: <path d="M9 9h10.500v10.500H9zM15 9V4.500H4.500V15H9"/>,
  import: <path d="M12 4v10M8 10.500l4 4 4-4M4.500 19.500h15"/>, export: <path d="M12 15V5M8 8.500l4-4 4 4M4.500 19.500h15"/>, user: <><circle cx="12" cy="8.500" r="4"/><path d="M4.500 20c.8-4 3.700-5.500 7.500-5.500s6.700 1.500 7.500 5.500"/></>,
  image: <><path d="M4 5h16v14H4zM4 16l4.500-4.500 4 4 2.500-2.500 5 5"/><circle cx="15.500" cy="9.500" r="1.300"/></>, folder: <path d="M3.500 6.500h6l2 2.500h9v10h-17z"/>
};
export default function Icon({ name, size = 20, filled = false }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{PATHS[name]}</svg>;
}
export function Logo({ size = 34 }) {
  return <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="9" fill="var(--ink)"/><path d="M10 7.500h12v17l-6-4.600-6 4.600z" fill="var(--on-ink)"/></svg>;
}
