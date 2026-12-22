import React, { useEffect, useMemo, useState } from 'react';
import { createClient } from '@supabase/supabase-js';

// Capture the recovery marker before Supabase Auth processes and cleans the URL hash.
const initialRecoveryUrl = typeof window !== 'undefined' && (
  new URLSearchParams(window.location.search).get('password-reset') === '1' ||
  new URLSearchParams(window.location.hash.replace(/^#/, '')).get('type') === 'recovery'
);
const configuredSupabaseUrl = import.meta.env.VITE_SUPABASE_URL;
// Vercel currently has the REST endpoint suffix in its URL setting. The
// Supabase JS client adds /rest/v1 itself, so remove that suffix if present.
const supabaseUrl = configuredSupabaseUrl?.replace(/\/rest\/v1\/?$/, '').replace(/\/$/, '');
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
const db = supabaseUrl && supabaseKey
  ? createClient(supabaseUrl, supabaseKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } })
  : null;

const emptyGroups = { A: [], B: [] };
const disqualifiedTeams = new Set(['Islam FC', 'Khoi United']);

function buildStandings(teams, matches, groupName) {
  const rows = Object.fromEntries(teams.filter(t => t.group_name === groupName).map(t => [t.name, {
    team: t.name, P: 0, W: 0, D: 0, L: 0, GF: 0, GA: 0, GD: 0, PTS: 0
  }]));
  matches.filter(m => m.group_name === groupName && m.status === 'completed' && m.home_score !== null && m.away_score !== null).forEach(m => {
    const home = rows[m.home_team];
    const away = rows[m.away_team];
    if (!home || !away) return;
    const hs = Number(m.home_score);
    const as = Number(m.away_score);
    home.P++; away.P++;
    home.GF += hs; home.GA += as;
    away.GF += as; away.GA += hs;
    if (hs > as) { home.W++; home.PTS += 3; away.L++; }
    else if (hs < as) { away.W++; away.PTS += 3; home.L++; }
    else { home.D++; away.D++; home.PTS++; away.PTS++; }
  });
  return Object.values(rows).map(r => ({ ...r, GD: r.GF - r.GA, disqualified: disqualifiedTeams.has(r.team) }))
    .sort((a, b) => b.PTS - a.PTS || b.GD - a.GD || b.GF - a.GF || a.team.localeCompare(b.team));
}

export default function App() {
  const [page, setPage] = useState(initialRecoveryUrl ? 'Admin' : 'Home');
  const [group, setGroup] = useState('A');
  const [teams, setTeams] = useState([]);
  const [matches, setMatches] = useState([]);
  const [knockoutMatches, setKnockoutMatches] = useState([]);
  const [knockoutSelected, setKnockoutSelected] = useState('');
  const [knockoutHomeTeam, setKnockoutHomeTeam] = useState('');
  const [knockoutAwayTeam, setKnockoutAwayTeam] = useState('');
  const [players, setPlayers] = useState([]);
  const [goals, setGoals] = useState([]);
  const [session, setSession] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingAdmin, setLoadingAdmin] = useState(false);
  const [recovery, setRecovery] = useState(Boolean(initialRecoveryUrl));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [selectedMatch, setSelectedMatch] = useState('');
  const [homeScore, setHomeScore] = useState('');
  const [awayScore, setAwayScore] = useState('');
  const [playerName, setPlayerName] = useState('');
  const [playerTeam, setPlayerTeam] = useState('');
  const [goalMatch, setGoalMatch] = useState('');
  const [goalPlayer, setGoalPlayer] = useState('');
  const [goalMinute, setGoalMinute] = useState('');
  const [knockoutHomeScore, setKnockoutHomeScore] = useState('');
  const [knockoutAwayScore, setKnockoutAwayScore] = useState('');
  const [extraHomeScore, setExtraHomeScore] = useState('');
  const [extraAwayScore, setExtraAwayScore] = useState('');
  const [penaltyHomeScore, setPenaltyHomeScore] = useState('');
  const [penaltyAwayScore, setPenaltyAwayScore] = useState('');

  async function loadTournament() {
    if (!db) { setLoading(false); return; }
    setLoading(true);
    const [teamRes, matchRes, playerRes, goalRes] = await Promise.all([
      db.from('teams').select('id,name,group_name').order('group_name').order('name'),
      db.from('matches')
        .select('id,group_name,round_number,home_team_id,away_team_id,home_score,away_score,status,scheduled_at,home:teams!matches_home_team_id_fkey(id,name),away:teams!matches_away_team_id_fkey(id,name)')
        .order('group_name').order('round_number'),
      db.from('players').select('id,name,team_id,team:teams(name)').order('name'),
      db.from('goal_events').select('id,match_id,player_id,team_id,minute,player:players(name),team:teams(name)').order('minute')
    ]);
    if (teamRes.error) setError('Could not load teams: ' + teamRes.error.message);
    else setTeams(teamRes.data || []);
    if (matchRes.error) setError('Could not load fixtures: ' + matchRes.error.message);
    else setMatches((matchRes.data || []).map(m => ({
      ...m,
      round_no: m.round_number,
      home_team: m.home?.name || 'Team',
      away_team: m.away?.name || 'Team'
    })));
    if (playerRes.error) setError('Could not load players: ' + playerRes.error.message);
    else setPlayers((playerRes.data || []).map(p => ({ ...p, team_name: p.team?.name || 'Team' })));
    if (!goalRes.error) setGoals((goalRes.data || []).map(g => ({ ...g, player_name: g.player?.name || 'Player', team_name: g.team?.name || 'Team' })));
    const knockoutRes = await db.from('knockout_matches')
      .select('*,home:teams!knockout_matches_home_team_id_fkey(id,name),away:teams!knockout_matches_away_team_id_fkey(id,name),winner:teams!knockout_matches_winner_team_id_fkey(id,name)')
      .order('stage').order('match_number');
    if (knockoutRes.error) setError('Could not load knockout results: ' + knockoutRes.error.message);
    else setKnockoutMatches(knockoutRes.data || []);
    setLoading(false);
  }

  useEffect(() => {
    if (!db) { setLoading(false); return; }
    let active = true;
    const recoveryRequested = Boolean(initialRecoveryUrl) || new URLSearchParams(window.location.search).get('password-reset') === '1';
    const hashRecovery = new URLSearchParams(window.location.hash.replace(/^#/, '')).get('type') === 'recovery';
    const { data: listener } = db.auth.onAuthStateChange((event, nextSession) => {
      if (!active) return;
      setSession(nextSession);
      if (event === 'PASSWORD_RECOVERY' || ((hashRecovery || recoveryRequested) && nextSession)) {
        setRecovery(true);
        setPage('Admin');
        setError('');
      }
    });
    db.auth.getSession().then(({ data }) => {
      if (!active) return;
      setSession(data.session);
      if (data.session && (recoveryRequested || hashRecovery)) {
        setRecovery(true);
        setPage('Admin');
      }
    });
    loadTournament();
    return () => { active = false; listener.subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    let active = true;
    async function verifyAdmin() {
      if (!session || !db) { setIsAdmin(false); return; }
      setLoadingAdmin(true);
      const { data, error: profileError } = await db.from('profiles').select('role').eq('id', session.user.id).maybeSingle();
      if (active) {
        setIsAdmin(!profileError && data?.role === 'admin');
        setLoadingAdmin(false);
      }
    }
    verifyAdmin();
    return () => { active = false; };
  }, [session]);

  const standings = useMemo(() => ({
    A: buildStandings(teams, matches, 'A'),
    B: buildStandings(teams, matches, 'B')
  }), [teams, matches]);
  const completed = useMemo(() => matches.filter(m => m.status === 'completed'), [matches]);

  const selected = matches.find(m => m.id === selectedMatch);
  const knockoutSchedule = useMemo(() => {
    const stages = [
      ...Array.from({ length: 4 }, (_, i) => ({ stage: 'quarter_final', match_number: i + 1, label: 'Quarter-final ' + (i + 1) })),
      ...Array.from({ length: 2 }, (_, i) => ({ stage: 'semi_final', match_number: i + 1, label: 'Semi-final ' + (i + 1) })),
      { stage: 'final', match_number: 1, label: 'Final' }
    ];
    return stages.map(slot => {
      const record = knockoutMatches.find(m => m.stage === slot.stage && m.match_number === slot.match_number) || null;
      return {
        ...slot, record,
        home_team_id: record?.home_team_id || null,
        away_team_id: record?.away_team_id || null,
        home_name: record?.home?.name || 'Select home team',
        away_name: record?.away?.name || 'Select away team'
      };
    });
  }, [knockoutMatches]);
  const availableKnockout = knockoutSchedule;
  const selectedKnockoutMatch = availableKnockout.find(m => knockoutSelected === m.stage + ':' + m.match_number) || null;
  const selectedKnockoutRecord = selectedKnockoutMatch?.record || null;

  useEffect(() => {
    const record = selectedKnockoutRecord;
    setKnockoutHomeTeam(record?.home_team_id || '');
    setKnockoutAwayTeam(record?.away_team_id || '');
    setKnockoutHomeScore(record?.home_score == null ? '' : String(record.home_score));
    setKnockoutAwayScore(record?.away_score == null ? '' : String(record.away_score));
    setExtraHomeScore(record?.extra_time_home_score == null ? '' : String(record.extra_time_home_score));
    setExtraAwayScore(record?.extra_time_away_score == null ? '' : String(record.extra_time_away_score));
    setPenaltyHomeScore(record?.penalties_home_score == null ? '' : String(record.penalties_home_score));
    setPenaltyAwayScore(record?.penalties_away_score == null ? '' : String(record.penalties_away_score));
  }, [knockoutSelected, knockoutMatches]);

  const scorers = useMemo(() => {
    const totals = {};
    goals.forEach(g => {
      const key = g.player_id;
      if (!totals[key]) totals[key] = { player_id: key, name: g.player_name, team: g.team_name, goals: 0 };
      totals[key].goals += 1;
    });
    return Object.values(totals).sort((a, b) => b.goals - a.goals || a.name.localeCompare(b.name));
  }, [goals]);

  async function signIn(e) {
    e.preventDefault(); setError(''); setBusy(true);
    if (!db) { setError('The website database is not connected.'); setBusy(false); return; }
    const cleanEmail = email.trim().toLowerCase();
    const { error: authError } = await db.auth.signInWithPassword({ email: cleanEmail, password });
    if (authError) setError(authError.message);
    setBusy(false);
  }

  async function sendReset() {
    setError(''); setNotice('');
    if (!email) { setError('Enter your administrator email first.'); return; }
    if (!db) { setError('The database is not connected.'); return; }
    const redirectTo = 'https://kaabong-football-tournament.vercel.app/?password-reset=1';
    const { error: resetError } = await db.auth.resetPasswordForEmail(email, { redirectTo });
    if (resetError) setError('Reset email could not be sent: ' + resetError.message);
    else setNotice('Password reset email sent. Open the newest email on this device and follow its link.');
  }

  async function saveNewPassword(e) {
    e.preventDefault(); setError(''); setNotice('');
    if (newPassword.length < 8) { setError('Use at least 8 characters.'); return; }
    if (!db || !session) { setError('The recovery link has expired or no recovery session was found. Request a new reset email.'); return; }
    setBusy(true);
    const { error: updateError } = await db.auth.updateUser({ password: newPassword });
    if (updateError) { setError(updateError.message); setBusy(false); return; }
    // Keep the verified recovery session alive: signing out here forced users
    // straight back through password entry and caused repeated login failures.
    const { data: currentSession } = await db.auth.getSession();
    if (!currentSession?.session) {
      setError('Your password was updated, but the secure session ended. Please open the newest recovery email link again.');
      setBusy(false);
      return;
    }
    setSession(currentSession.session);
    setRecovery(false);
    setPage('Admin');
    setNewPassword('');
    window.history.replaceState({}, document.title, window.location.pathname);
    setNotice('Password updated successfully. You are now signed in to the administrator dashboard.');
    setBusy(false);
  }

  async function signOut() {
    await db?.auth.signOut();
    setSession(null); setIsAdmin(false); setPage('Home');
    setNotice('You have signed out.');
  }

  async function saveScore(e) {
    e.preventDefault(); setError(''); setNotice('');
    if (knockoutMatches.some(m => m.status === 'completed')) {
      setError('Group-stage results are locked after a knockout result has been published, to protect the confirmed bracket.'); return;
    }
    if (!selected || homeScore === '' || awayScore === '') return;
    setBusy(true);
    const patch = { home_score: Number(homeScore), away_score: Number(awayScore), status: 'completed' };
    const { data, error: saveError } = await db.from('matches').update(patch).eq('id', selected.id)
      .select('id,group_name,round_number,home_team_id,away_team_id,home_score,away_score,status,scheduled_at,home:teams!matches_home_team_id_fkey(id,name),away:teams!matches_away_team_id_fkey(id,name)').single();
    if (saveError) setError('Score was not saved: ' + saveError.message);
    else {
      setMatches(old => old.map(m => m.id === data.id ? { ...data, round_no: data.round_number, home_team: data.home?.name || m.home_team, away_team: data.away?.name || m.away_team } : m));
      setNotice('Final score saved and published.');
      setHomeScore(''); setAwayScore('');
    }
    setBusy(false);
  }

  async function addPlayer(e) {
    e.preventDefault(); setError(''); setNotice('');
    if (!playerName.trim() || !playerTeam) { setError('Enter the player name and select a team.'); return; }
    setBusy(true);
    const { data, error: insertError } = await db.from('players').insert({ name: playerName.trim(), team_id: playerTeam }).select('id,name,team_id,team:teams(name)').single();
    if (insertError) setError('Player was not registered: ' + insertError.message);
    else { setPlayers(old => [...old, { ...data, team_name: data.team?.name || 'Team' }].sort((a,b) => a.name.localeCompare(b.name))); setPlayerName(''); setNotice('Player registered successfully.'); }
    setBusy(false);
  }

  async function addGoal(e) {
    e.preventDefault(); setError(''); setNotice('');
    const player = players.find(p => p.id === goalPlayer);
    if (!goalMatch || !player) { setError('Choose a completed match and a registered player.'); return; }
    const match = matches.find(m => m.id === goalMatch);
    if (!match || (player.team_id !== match.home_team_id && player.team_id !== match.away_team_id)) {
      setError('The selected player must belong to one of the two teams in this match.'); return;
    }
    setBusy(true);
    const { data, error: insertError } = await db.from('goal_events').insert({
      match_id: goalMatch, player_id: player.id, team_id: player.team_id,
      minute: goalMinute === '' ? null : Number(goalMinute)
    }).select('id,match_id,player_id,team_id,minute,player:players(name),team:teams(name)').single();
    if (insertError) setError('Goal was not recorded: ' + insertError.message);
    else { setGoals(old => [...old, { ...data, player_name: data.player?.name || player.name, team_name: data.team?.name || player.team_name }]); setGoalMinute(''); setNotice('Goal recorded in the top-scorers table.'); }
    setBusy(false);
  }

  async function saveKnockoutPairing(e) {
    e.preventDefault(); setError(''); setNotice('');
    const fixture = selectedKnockoutMatch;
    const homeId = knockoutHomeTeam || fixture?.home_team_id;
    const awayId = knockoutAwayTeam || fixture?.away_team_id;
    if (!fixture || !homeId || !awayId) { setError('Choose a knockout round, match number and both teams.'); return; }
    if (homeId === awayId) { setError('A team cannot play itself.'); return; }
    const home = teams.find(t => t.id === homeId);
    const away = teams.find(t => t.id === awayId);
    if (!home || !away || disqualifiedTeams.has(home.name) || disqualifiedTeams.has(away.name)) {
      setError('Disqualified teams cannot be entered into the knockout stage.'); return;
    }
    setBusy(true);
    const patch = {
      stage: fixture.stage, match_number: fixture.match_number,
      home_team_id: homeId, away_team_id: awayId,
      home_score: null, away_score: null,
      extra_time_home_score: null, extra_time_away_score: null,
      penalties_home_score: null, penalties_away_score: null,
      winner_team_id: null, status: 'scheduled'
    };
    const { data, error: saveError } = await db.from('knockout_matches')
      .upsert(patch, { onConflict: 'stage,match_number' })
      .select('*,home:teams!knockout_matches_home_team_id_fkey(id,name),away:teams!knockout_matches_away_team_id_fkey(id,name),winner:teams!knockout_matches_winner_team_id_fkey(id,name)')
      .single();
    if (saveError) setError('Knockout pairing was not saved: ' + saveError.message);
    else {
      setKnockoutMatches(old => [...old.filter(m => !(m.stage === data.stage && m.match_number === data.match_number)), data]);
      setNotice(fixture.label + ' pairing saved and published.');
    }
    setBusy(false);
  }

  async function saveKnockout(e) {
    e.preventDefault(); setError(''); setNotice('');
    const fixture = selectedKnockoutMatch;
    const homeTeamId = knockoutHomeTeam || fixture?.home_team_id;
    const awayTeamId = knockoutAwayTeam || fixture?.away_team_id;
    if (!fixture || !homeTeamId || !awayTeamId || homeTeamId === awayTeamId || knockoutHomeScore === '' || knockoutAwayScore === '') {
      setError('Choose a saved knockout pairing and enter both full-time scores.'); return;
    }
    const values = [knockoutHomeScore, knockoutAwayScore, extraHomeScore, extraAwayScore, penaltyHomeScore, penaltyAwayScore];
    if (values.some(v => v !== '' && (!Number.isInteger(Number(v)) || Number(v) < 0))) {
      setError('All scores must be whole numbers of zero or more.'); return;
    }
    const home = Number(knockoutHomeScore), away = Number(knockoutAwayScore);
    let winnerId = home > away ? homeTeamId : awayTeamId;
    let etHome = null, etAway = null, penHome = null, penAway = null;
    if (home === away) {
      if (extraHomeScore === '' || extraAwayScore === '') {
        setError('The match is tied after normal time. Enter both extra-time scores.'); return;
      }
      etHome = Number(extraHomeScore); etAway = Number(extraAwayScore);
      const homeTotal = home + etHome, awayTotal = away + etAway;
      if (homeTotal > awayTotal) winnerId = homeTeamId;
      else if (awayTotal > homeTotal) winnerId = awayTeamId;
      else {
        if (penaltyHomeScore === '' || penaltyAwayScore === '') {
          setError('The match is still tied after extra time. Enter both penalty scores.'); return;
        }
        penHome = Number(penaltyHomeScore); penAway = Number(penaltyAwayScore);
        if (penHome === penAway) { setError('A penalty shootout cannot finish level. Enter the decisive penalty scores.'); return; }
        winnerId = penHome > penAway ? homeTeamId : awayTeamId;
      }
    } else if (extraHomeScore !== '' || extraAwayScore !== '' || penaltyHomeScore !== '' || penaltyAwayScore !== '') {
      setError('Extra time and penalties are only entered when normal time ends in a draw.'); return;
    }
    const hasLaterResult = fixture.stage === 'quarter_final'
      ? knockoutMatches.some(m => ['semi_final','final'].includes(m.stage) && m.status === 'completed')
      : fixture.stage === 'semi_final'
        ? knockoutMatches.some(m => m.stage === 'final' && m.status === 'completed')
        : false;
    if (hasLaterResult) {
      setError('A later knockout round already has a published result. Please resolve that later-round record before changing this match, to protect the bracket.'); return;
    }
    setBusy(true);
    const patch = {
      stage: fixture.stage, match_number: fixture.match_number,
      home_team_id: homeTeamId, away_team_id: awayTeamId,
      home_score: home, away_score: away,
      extra_time_home_score: etHome, extra_time_away_score: etAway,
      penalties_home_score: penHome, penalties_away_score: penAway,
      winner_team_id: winnerId, status: 'completed'
    };
    const { data, error: saveError } = await db.from('knockout_matches')
      .upsert(patch, { onConflict: 'stage,match_number' })
      .select('*,home:teams!knockout_matches_home_team_id_fkey(id,name),away:teams!knockout_matches_away_team_id_fkey(id,name),winner:teams!knockout_matches_winner_team_id_fkey(id,name)')
      .single();
    if (saveError) setError('Knockout result was not saved: ' + saveError.message);
    else {
      setKnockoutMatches(old => [...old.filter(m => !(m.stage === data.stage && m.match_number === data.match_number)), data]);
      setNotice('Knockout result published. ' + data.winner?.name + ' advances to the next round.');
    }
    setBusy(false);
  }

  const tabs = ['Home', 'Fixtures', 'Results', 'Standings', 'Knockout', 'Top Scorers', 'About'];
  return <div>
    <header className="hero">
      <div className="org"><b className="crest">K</b><span>ORGANISED BY<br/><strong>KAABONG DISTRICT FOOTBALL ASSOCIATION</strong></span></div>
      <p className="eyebrow">OFFICIAL TOURNAMENT WEBSITE</p>
      <h1>KAABONG<br/>FOOTBALL TOURNAMENT</h1>
      <p className="tagline">One community. One tournament. One champion.</p>
      <div className="stats"><span><b>{teams.length || 10}</b> TEAMS</span><span><b>2</b> GROUPS</span><span><b>{matches.length || 20}</b> GROUP MATCHES</span></div>
    </header>
    <nav>{tabs.map(t => <button className={page === t ? 'active' : ''} onClick={() => setPage(t)} key={t}>{t}</button>)}<button className={page === 'Admin' ? 'active' : ''} onClick={() => setPage('Admin')}>Administrator</button></nav>
    <main>
      {notice && <p className="notice global-notice">{notice}</p>}
      {error && page !== 'Admin' && <p className="error global-error">{error}</p>}
      {page === 'Home' && <>
        <section className="welcome"><div><p className="eyebrow blue">WELCOME TO KAABONG</p><h2>Follow every step of the tournament.</h2><p>Fixtures, confirmed results, group standings and the road to the final.</p></div><span className="ball">⚽</span></section>
        <div className="tiles"><Tile n={teams.length || 10} t="Participating teams"/><Tile n="A & B" t="Groups"/><Tile n={completed.length} t="Completed matches"/></div>
        <Section title="Latest completed results" link={() => setPage('Results')}>{completed.length ? completed.slice().reverse().slice(0,5).map(m => <Match m={m} key={m.id}/>) : <Empty text="No completed matches yet. Confirmed results will appear here."/>}</Section>
        <Section title="Group standings" link={() => setPage('Standings')}><div className="columns"><Table title="GROUP A" rows={standings.A}/><Table title="GROUP B" rows={standings.B}/></div></Section>
      </>}
      {page === 'Fixtures' && <Section title="Tournament fixtures"><p className="muted">Five rounds in each group. Kick-off dates and times will appear when confirmed.</p><Switch value={group} set={setGroup}/>{matches.filter(m => m.group_name === group).map(m => <Fixture m={m} key={m.id}/>)}</Section>}
      {page === 'Results' && <Section title="Completed results">{completed.length ? completed.map(m => <Match m={m} key={m.id}/>) : <Empty text="No confirmed results yet. Results appear after an administrator publishes them."/>}</Section>}
      {page === 'Standings' && <Section title="Group standings"><p className="muted">Win 3 points, draw 1, loss 0. Ranking is by points, goal difference, then goals scored.</p><div className="columns"><Table title="GROUP A" rows={standings.A}/><Table title="GROUP B" rows={standings.B}/></div><p className="muted">The administrator confirms the eight quarter-finalists after reviewing the final group standings. Disqualified teams are not eligible.</p></Section>}
      {page === 'Knockout' && <Section title="Road to the final">
        <p className="muted">The administrator selects and publishes every knockout pairing. A tied knockout match goes to extra time, then penalties if still level.</p>
        <div className="columns">
              <KnockoutRound title="QUARTER-FINALS" rows={knockoutSchedule.filter(m => m.stage === 'quarter_final')}/>
              <KnockoutRound title="SEMI-FINALS" rows={knockoutSchedule.filter(m => m.stage === 'semi_final')}/>
              <KnockoutRound title="FINAL" rows={knockoutSchedule.filter(m => m.stage === 'final')}/>
            </div>
      </Section>}
      {page === 'Top Scorers' && <Section title="Top scorers">{scorers.length ? <div className="tablebox"><div className="scroll"><table><thead><tr><th>#</th><th>Player</th><th>Team</th><th>Goals</th></tr></thead><tbody>{scorers.map((p,i) => <tr key={p.player_id}><td>{i+1}</td><td><b>{p.name}</b></td><td>{p.team}</td><td><b>{p.goals}</b></td></tr>)}</tbody></table></div></div> : <Empty text="The top-scorers table will appear after players are registered and goals are recorded by the administrator."/>}</Section>}
      {page === 'About' && <Section title="About the tournament"><div className="about"><p><b>Organiser:</b> Kaabong District Football Association</p><p><b>Format:</b> 10 teams split into two groups of five.</p><p><b>Group stage:</b> Single round-robin; each team plays four matches.</p><p><b>Qualification:</b> Top four teams from each group advance to the quarter-finals.</p><p><b>Points:</b> Win 3, draw 1, loss 0.</p><p><b>Knockout tie rule:</b> Extra time after a draw in normal time; penalties if the match remains level.</p><p><b>Results:</b> Published after administrator confirmation.</p></div></Section>}
      {page === 'Admin' && <Section title="Administrator dashboard">
        {recovery ? <form className="login" onSubmit={saveNewPassword}><h3>Choose a new password</h3><p className="muted">Use at least 8 characters. This form is available through your password recovery link.</p><label>New password<input type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)} required minLength={8} autoComplete="new-password"/></label>{error && <p className="error">{error}</p>}<button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Save new password'}</button></form>
        : !session ? <form className="login" onSubmit={signIn}><h3>Administrator sign in</h3><p className="muted">Restricted to the authorised tournament administrator.</p><label>Email<input type="email" value={email} onChange={e => setEmail(e.target.value)} required autoComplete="username"/></label><label>Password<input type="password" value={password} onChange={e => setPassword(e.target.value)} required autoComplete="current-password"/></label>{error && <p className="error">{error}</p>}<button className="primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button><button type="button" className="secondary" onClick={sendReset}>Forgot password?</button><small>No public registration is available.</small></form>
        : loadingAdmin ? <p className="muted">Checking administrator access…</p>
        : !isAdmin ? <div className="login"><h3>Administrator access required</h3><p className="error">This account is signed in but is not listed as a tournament administrator.</p><button className="secondary" onClick={signOut}>Sign out</button></div>
        : <div className="admin">
          <div className="adminhead"><div><h3>Manage tournament</h3><p className="muted">Changes are saved to the live tournament database.</p></div><button className="secondary" onClick={signOut}>Sign out</button></div>
          <form onSubmit={saveScore}><h3>Publish a match result</h3><label>Choose match<select value={selectedMatch} onChange={e => setSelectedMatch(e.target.value)} required><option value="">Select fixture</option>{matches.map(m => <option key={m.id} value={m.id}>{m.group_name} · Round {m.round_no} · {m.home_team} vs {m.away_team}</option>)}</select></label>{selected && <div className="score"><label>{selected.home_team}<input type="number" min="0" value={homeScore} onChange={e => setHomeScore(e.target.value)} required/></label><b>–</b><label>{selected.away_team}<input type="number" min="0" value={awayScore} onChange={e => setAwayScore(e.target.value)} required/></label></div>}<button className="primary" disabled={!selected || busy}>{busy ? 'Saving…' : 'Confirm and publish result'}</button></form>
          <form onSubmit={saveKnockout}>
            <h3>Publish a knockout result</h3>
            <>
                  <label>Choose knockout match
                    <select value={knockoutSelected} onChange={e => setKnockoutSelected(e.target.value)} required>
                      <option value="">Select knockout match</option>
                      {availableKnockout.map(m => <option key={m.stage + ':' + m.match_number} value={m.stage + ':' + m.match_number}>{m.label} · {m.home_name} vs {m.away_name}</option>)}
                    </select>
                  </label>
                  {selectedKnockoutMatch && <>
                    <div className="score">
                      <label>Home team<select value={knockoutHomeTeam} onChange={e => setKnockoutHomeTeam(e.target.value)} required><option value="">Select home team</option>{teams.filter(t => !disqualifiedTeams.has(t.name)).map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
                      <b>vs</b>
                      <label>Away team<select value={knockoutAwayTeam} onChange={e => setKnockoutAwayTeam(e.target.value)} required><option value="">Select away team</option>{teams.filter(t => !disqualifiedTeams.has(t.name)).map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
                    </div>
                    <button type="button" className="secondary" onClick={saveKnockoutPairing} disabled={busy || !knockoutHomeTeam || !knockoutAwayTeam}>Save / publish pairing</button>
                    <div className="score">
                      <label>{teams.find(t => t.id === knockoutHomeTeam)?.name || selectedKnockoutMatch.home_name} · Full time<input type="number" min="0" step="1" value={knockoutHomeScore} onChange={e => setKnockoutHomeScore(e.target.value)} required/></label>
                      <b>–</b>
                      <label>{teams.find(t => t.id === knockoutAwayTeam)?.name || selectedKnockoutMatch.away_name} · Full time<input type="number" min="0" step="1" value={knockoutAwayScore} onChange={e => setKnockoutAwayScore(e.target.value)} required/></label>
                    </div>
                    <p className="muted">If full-time scores are level, enter extra-time goals. If still level, enter the penalty shootout score.</p>
                    <div className="score">
                      <label>Extra time · {selectedKnockoutMatch.home_name}<input type="number" min="0" step="1" value={extraHomeScore} onChange={e => setExtraHomeScore(e.target.value)}/></label>
                      <b>–</b>
                      <label>Extra time · {selectedKnockoutMatch.away_name}<input type="number" min="0" step="1" value={extraAwayScore} onChange={e => setExtraAwayScore(e.target.value)}/></label>
                    </div>
                    <div className="score">
                      <label>Penalties · {selectedKnockoutMatch.home_name}<input type="number" min="0" step="1" value={penaltyHomeScore} onChange={e => setPenaltyHomeScore(e.target.value)}/></label>
                      <b>–</b>
                      <label>Penalties · {selectedKnockoutMatch.away_name}<input type="number" min="0" step="1" value={penaltyAwayScore} onChange={e => setPenaltyAwayScore(e.target.value)}/></label>
                    </div>
                  </>}
                  <button className="primary" disabled={!selectedKnockoutMatch || busy}>{busy ? 'Saving…' : selectedKnockoutRecord ? 'Update knockout result' : 'Confirm and publish knockout result'}</button>
                </>
          </form>
          <form onSubmit={addPlayer}><h3>Register a player</h3><label>Player full name<input value={playerName} onChange={e => setPlayerName(e.target.value)} required/></label><label>Team<select value={playerTeam} onChange={e => setPlayerTeam(e.target.value)} required><option value="">Select team</option>{teams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label><button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Register player'}</button><small>{players.length} player(s) registered.</small></form>
          <form onSubmit={addGoal}><h3>Record a goal</h3><label>Completed match<select value={goalMatch} onChange={e => setGoalMatch(e.target.value)} required><option value="">Select completed match</option>{completed.map(m => <option key={m.id} value={m.id}>{m.home_team} {m.home_score}–{m.away_score} {m.away_team}</option>)}</select></label><label>Goalscorer<select value={goalPlayer} onChange={e => setGoalPlayer(e.target.value)} required><option value="">Select player</option>{players.filter(p => { const m = matches.find(x => x.id === goalMatch); return !m || p.team_id === m.home_team_id || p.team_id === m.away_team_id; }).map(p => <option key={p.id} value={p.id}>{p.name} · {p.team_name}</option>)}</select></label><label>Minute (optional)<input type="number" min="1" max="130" value={goalMinute} onChange={e => setGoalMinute(e.target.value)}/></label><button className="primary" disabled={busy || !goalMatch}>{busy ? 'Saving…' : 'Record goal'}</button></form>
        </div>}
      </Section>}
      {loading && <p className="muted">Loading the latest tournament information…</p>}
    </main>
    <footer><b>KAABONG FOOTBALL TOURNAMENT</b><span>Organised by Kaabong District Football Association</span><span>Official results are published after confirmation.</span></footer>
  </div>;
}

function Tile({ n, t }) { return <div className="tile"><b>{n}</b><span>{t}</span></div>; }
function Section({ title, children, link }) { return <section className="section"><div className="sectionhead"><h2>{title}</h2>{link && <button onClick={link}>View all →</button>}</div>{children}</section>; }
function Empty({ text }) { return <div className="empty">⚽<p>{text}</p></div>; }
function Switch({ value, set }) { return <div className="switch"><button className={value === 'A' ? 'selected' : ''} onClick={() => set('A')}>Group A</button><button className={value === 'B' ? 'selected' : ''} onClick={() => set('B')}>Group B</button></div>; }
function Table({ title, rows }) { return <div className="tablebox"><h3>{title}</h3><div className="scroll"><table><thead><tr><th>#</th><th>Team</th><th>P</th><th>W</th><th>D</th><th>L</th><th>GD</th><th>Pts</th><th>Status</th></tr></thead><tbody>{rows.map((r,i) => <tr key={r.team}><td>{i+1}</td><td><b>{r.team}</b></td><td>{r.P}</td><td>{r.W}</td><td>{r.D}</td><td>{r.L}</td><td>{r.GD > 0 ? '+' + r.GD : r.GD}</td><td><b>{r.PTS}</b></td><td>{r.disqualified ? <span className="disqualified">DISQUALIFIED</span> : 'Eligible'}</td></tr>)}</tbody></table></div></div>; }
function Match({ m }) { return <div className="match"><div className="meta">GROUP {m.group_name} · ROUND {m.round_no}<b>FULL TIME</b></div><div className="scoreline"><b>{m.home_team}</b><strong>{m.home_score} – {m.away_score}</strong><b>{m.away_team}</b></div></div>; }
function Fixture({ m }) { return <div className="match"><div className="meta">GROUP {m.group_name} · ROUND {m.round_no}<b>{m.status === 'completed' ? 'COMPLETED' : 'UPCOMING'}</b></div><div className="scoreline"><b>{m.home_team}</b><strong>{m.status === 'completed' ? m.home_score + ' – ' + m.away_score : 'vs'}</strong><b>{m.away_team}</b></div></div>; }
function Bracket({ title, rows }) { return <div className="bracket"><h3>{title}</h3>{rows.map((x,i) => <p key={i}>{x}<small>Pairing updates as standings are confirmed.</small></p>)}</div>; }
function KnockoutRound({ title, rows }) {
  return <div className="bracket">
    <h3>{title}</h3>
    {rows.map(m => <div className="knockout-card" key={m.stage + ':' + m.match_number}>
      <p><b>{m.record ? m.home_name + ' vs ' + m.away_name : 'Match ' + m.match_number + ' · Pairing to be confirmed'}</b>
        <small>{m.record?.status === 'completed'
          ? 'Full time ' + m.record.home_score + '–' + m.record.away_score +
            (m.record.extra_time_home_score != null ? ' · Extra time ' + m.record.extra_time_home_score + '–' + m.record.extra_time_away_score : '') +
            (m.record.penalties_home_score != null ? ' · Penalties ' + m.record.penalties_home_score + '–' + m.record.penalties_away_score : '') +
            ' · Winner: ' + (m.record.winner?.name || 'Confirmed')
          : 'Awaiting match and result'}</small>
      </p>
    </div>)}
  </div>;
}
