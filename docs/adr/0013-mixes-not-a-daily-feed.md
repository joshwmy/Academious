# ADR 0013: A mix when there is enough, not a feed every day

**Status:** accepted and implemented, 2026-12-22

## Context

The personalised feed was built from scratch on every visit and always filled
its page. It had no end, no memory of what it had shown, and nothing to say when
a field was quiet. The obvious fix, a short edition every morning, does not work:
narrow fields go days without a paper worth reading, so a daily edition would
either be empty or be padded with papers that are not worth anyone's time.

## Decision

A reader gets a **mix**: three to six papers that clear a fixed line of
closeness, chosen once and stored.

- **When.** The first mix looks back 90 days and goes out with whatever clears
  the line. After that only papers that arrived since the last mix count. Three
  make a new one. After two weeks, whatever has been found is sent. If nothing
  has, nothing is.
- **The line is a closeness, not a rank.** A rank always has a top three. The
  line is how close a paper is to the interest that matched, after removing the
  part every vector shares, because raw cosine puts each topic on its own scale.
  There is one value for a topic in words and one for an example paper. The
  ranker still orders what clears it.
- **One paper from outside** may sit slightly below the line, is labelled as
  such, and never counts towards the three.
- **Quiet is a screen.** When the latest mix is read, the page says how many
  papers have been found, and offers saved papers and good ones that were missed.
- **A first mix needs no account.** The server makes it from a posted draft and
  keeps nothing. The browser holds it, and it moves into the account once the
  email is confirmed.
- **The email is off until asked for**, has a one-click stop, and carries no
  tracking.

`academious.workers mixes` runs every few hours. The page can also make a mix
that is due, under the same lock per reader, so neither depends on the other.

## Consequences

- What was recommended is now a fact in the database. Previous mixes can be
  reopened, a paper is never shown twice, and "read" means something.
- The whole experience rests on two numbers. Too low and every mix is padded; too
  high and readers wait two weeks for one paper. How they were set is in
  [evaluation.md](../evaluation.md), under "The mix cut-off".
- A change of interests applies from the next mix. The current one stays.
- `GET /me/feed` and `/profiles/preview` remain and are no longer used by the
  website.
