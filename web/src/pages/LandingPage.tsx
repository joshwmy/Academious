/**
 * The front door.
 *
 * It makes one argument, by doing it: say what you study, and the wall of
 * everything new goes quiet except for a few papers. The box at the top is the
 * first step of setup, not a decoration, and what is typed there goes with you.
 *
 * The two example mixes are samples, and the page says so.
 */

import { useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Icon } from "../components/Icon";
import { LogoLink } from "../components/Logo";
import { SiteFooter } from "../components/AppShell";
import { Cover, NextMixSlots, Tile, TileStrip, Wall, type WallPick } from "../components/Tiles";
import { useDocumentTitle } from "../hooks/useDocumentTitle";
import { MAX_TOPIC_LENGTH } from "../lib/draft";
import { SAMPLES, type Sample } from "./samples";
import "./LandingPage.css";

interface Example {
  name: string;
  papers: number[];
  wide: WallPick[];
  phone: WallPick[];
}

const GRAPHS: Example = {
  name: "Graph neural networks",
  papers: [0, 2, 4],
  wide: [{ at: [1, 1], tile: 0 }, { at: [4, 2], tile: 2 }, { at: [2, 5], tile: 4 }],
  phone: [{ at: [1, 0], tile: 0 }, { at: [3, 1], tile: 2 }, { at: [0, 3], tile: 4 }],
};
const MICROBES: Example = {
  name: "Microbial genomics",
  papers: [1, 3, 5],
  wide: [{ at: [3, 1], tile: 1 }, { at: [1, 3], tile: 3 }, { at: [4, 5], tile: 5 }],
  phone: [{ at: [3, 0], tile: 1 }, { at: [1, 2], tile: 3 }, { at: [4, 3], tile: 5 }],
};
const EXAMPLES = [GRAPHS, MICROBES];

const FACTS: [string, string][] = [
  ["Where papers come from", "arXiv, bioRxiv, medRxiv, Europe PMC and OpenAlex. It’s recent research, not everything ever published."],
  ["Retracted work", "Flagged clearly on the paper, using the Retraction Watch database."],
  ["Free to read", "Papers you can read in full are marked, with a link to the PDF."],
  ["Your data", "Personalisation is your choice. Delete your account and your data goes with it."],
];

export function LandingPage() {
  useDocumentTitle("Academious");
  const navigate = useNavigate();
  const [picked, setPicked] = useState(0);
  const [turn, setTurn] = useState(0);
  const [text, setText] = useState(GRAPHS.name);
  const [keystroke, setKeystroke] = useState<number | undefined>(undefined);
  const example = EXAMPLES[picked] ?? GRAPHS;

  const pick = (n: number) => {
    setPicked(n);
    setText(EXAMPLES[n]?.name ?? "");
    setTurn(turn + 1);
    setKeystroke(undefined);
  };
  const start = (event: FormEvent) => {
    event.preventDefault();
    const topic = text.trim();
    void navigate(topic ? `/welcome?topic=${encodeURIComponent(topic)}` : "/welcome");
  };

  return (
    <div className="landing">
      <a className="skip-link" href="#main">Skip to content</a>
      <section className="hero">
        <header className="hero__top">
          <LogoLink onDark />
          <nav aria-label="Site">
            <Link className="hero__browse" to="/search">Browse papers</Link>
            <Link to="/signin">Sign in</Link>
          </nav>
        </header>
        <div className="hero__copy">
          <h1>The few new papers worth your time</h1>
          <p>Academious goes through new research from five open sources and picks out what matters to you. It comes as a short mix you can actually finish.</p>
          <form onSubmit={start}>
            <label htmlFor="study">What do you study?</label>
            <div className="hero__field">
              <input id="study" className="input" value={text} maxLength={MAX_TOPIC_LENGTH} autoComplete="off" onChange={(event) => {
                setText(event.target.value);
                setKeystroke((keystroke ?? 0) + 1);
              }} />
              <button type="submit" className="hero__go">Make my first mix</button>
            </div>
            <div className="hero__try" role="group" aria-label="Try an example">
              <span>Try</span>
              {EXAMPLES.map((option, n) => (
                <button key={option.name} type="button" aria-pressed={text === option.name} onClick={() => pick(n)}>{option.name}</button>
              ))}
            </div>
          </form>
        </div>
        <div className="hero__wall hero__wall--wide"><Wall columns={6} rows={7} picks={example.wide} turn={turn} keystroke={keystroke} /></div>
        <div className="hero__wall hero__wall--phone"><Wall columns={5} rows={4} picks={example.phone} turn={turn} keystroke={keystroke} /></div>
      </section>

      <main id="main">
        <section className="band example with-cover">
          <div className="example__side">
            <Cover key={picked} tiles={example.papers} />
            <h2>A mix for {example.name.toLowerCase()}</h2>
            <p className="muted">An example made from sample papers. Yours is made from what you type.</p>
          </div>
          <ol className="cover-list">
            {example.papers.map((n) => <SampleRow key={n} tile={n} sample={SAMPLES[n]} />)}
          </ol>
        </section>

        <section className="band band--yellow">
          <div className="band__text">
            <h2>When nothing good is out, we say so</h2>
            <p>Some fields go quiet for a week. You get a new mix once at least three papers are worth reading, and the last one stays put until then.</p>
          </div>
          <div className="band__slots"><NextMixSlots found={1} needed={3} /></div>
        </section>

        <Steer />

        <section className="band facts" aria-labelledby="facts">
          <h2 id="facts">What you can rely on</h2>
          <dl>{FACTS.map(([name, detail]) => <div key={name}><dt>{name}</dt><dd>{detail}</dd></div>)}</dl>
        </section>

        <section className="close">
          <div className="close__strip close__strip--wide"><TileStrip count={12} /></div>
          <div className="close__strip close__strip--phone"><TileStrip count={6} /></div>
          <div className="band close__text">
            <div><h2>Start with one topic</h2><p>Setting up takes about a minute.</p></div>
            <Link className="hero__go" to="/welcome">Make my first mix</Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}

function SampleRow({ sample, tile }: { sample: Sample | undefined; tile: number }): ReactNode {
  if (!sample) return null;
  return (
    <li className="sample">
      <Tile index={tile} className="turns" />
      <div>
        <p className="sample__why">{sample.topic ? `Because you follow ${sample.topic}` : "A step outside your interests"}</p>
        <h3>{sample.title}</h3>
        <p className="sample__sentence">{sample.sentence}</p>
        <p className="sample__meta">{sample.source}</p>
      </div>
    </li>
  );
}

/** The feedback buttons, working on a sample, so they need no explaining later. */
function Steer() {
  const [vote, setVote] = useState<"more" | "less" | null>(null);
  const answer = (value: "more" | "less") => setVote(vote === value ? null : value);
  return (
    <section className="band steer">
      <div className="band__text">
        <h2>See why it’s there. Change what’s next.</h2>
        <p className="muted">Every paper says why it was picked. One tap tells us if the next mix should have more like it, or less.</p>
      </div>
      <div className="steer__demo">
        <div className="steer__paper">
          <Tile index={1} className={`steer__tile${vote ? ` steer__tile--${vote}` : ""}`} />
          <div>
            <p className="sample__why">Because you follow microbial genomics</p>
            <h3>{SAMPLES[1]?.title}</h3>
          </div>
        </div>
        <div className="steer__buttons">
          <button type="button" className="button button--second" aria-pressed={vote === "more"} onClick={() => answer("more")}><Icon name="more" />More like this</button>
          <button type="button" className="button button--second" aria-pressed={vote === "less"} onClick={() => answer("less")}><Icon name="less" />Less like this</button>
        </div>
        <p role="status" className="muted">
          {vote === "more" ? "Your next mix will lean this way." : vote === "less" ? "Your next mix will have less of this." : "Try it."}
        </p>
      </div>
    </section>
  );
}
