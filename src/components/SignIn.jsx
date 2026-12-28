import citrus from '../assets/sample-citrus.jpg';
import halden from '../assets/sample-halden.jpg';
import wayfare from '../assets/sample-wayfare.jpg';
// Invented sample sites. No real bookmarks are bundled with the app.
const SAMPLES = [['Palmwine Kitchen', '#ef7f4d', '#3b1a12', citrus], ['Halden', '#d9a441', '#3a2412', halden], ['Wayfare Rail', '#453f74', '#ffd3a8', wayfare]];
const GoogleMark = () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden="true"><path d="M20.500 12H12.500M20.500 12a8.500 8.500 0 1 1-2.500-6"/></svg>;
const CodeMark = () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.600" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8.500 6 2.500 12l6 6M15.500 6l6 6-6 6"/></svg>;
export default function SignIn({ busy, error, signIn }) {
  return <main className="center-screen"><div className="fan" aria-hidden="true">{SAMPLES.map(([name, color, ink, image]) => <div className="fan-card" key={name}><img src={image} alt=""/><div><span className="tile" style={{ width: 24, height: 24, borderRadius: 7, fontSize: 13, background: color, color: ink }}>{name.charAt(0)}</span><span className="fan-name">{name}</span></div></div>)}</div>
    <div className="sign-in"><h1>Bookmark Vault</h1><p>Every site you save, easy to spot. Private to you.</p>
      <button type="button" className="button large" disabled={busy} onClick={() => signIn('google')}><GoogleMark/> Continue with Google</button>
      <button type="button" className="button large raised" disabled={busy} onClick={() => signIn('github')}><CodeMark/> Continue with GitHub</button>
      {error && <p className="error-text" role="alert">{error}</p>}</div></main>;
}
