"""The line a paper has to clear, and what happens on each side of it."""

from __future__ import annotations

import uuid
from datetime import date

import numpy as np
import pytest

from academious.core.config import get_settings
from academious.mixes.email import (
    EmailPaper,
    build_email,
    count_words,
    read_unsubscribe_token,
    unsubscribe_token,
)
from academious.mixes.selection import MixPolicy, select_papers
from academious.mixes.tiles import tile_for, tiles_for
from academious.personalise.candidates import Candidate, CandidateOrigin, CandidateReason
from academious.personalise.features import PaperFacts
from academious.personalise.profile import (
    EncodedProfile,
    Interest,
    InterestKind,
    InterestProfile,
    Polarity,
    Preferences,
)

TODAY = date(2026, 9, 5)
POLICY = MixPolicy(min_similarity_topic=0.80, min_similarity_paper=0.90, outside_band=0.05)
DIM = 32


def axis(index: int) -> np.ndarray:
    vector = np.zeros(DIM, dtype=np.float32)
    vector[index] = 1.0
    return vector


def interest(key: str, index: int, kind=InterestKind.STATED, polarity=Polarity.POSITIVE, **extra):
    return Interest(
        key=key, kind=kind, label=f"about {key}", vector=axis(index), polarity=polarity, **extra
    )


def reader(*interests: Interest, exploration: float = 0.15) -> EncodedProfile:
    return EncodedProfile(
        profile=InterestProfile(
            interests=interests, preferences=Preferences(exploration=exploration)
        ),
        model_key="test",
    )


class Corpus:
    """Papers placed at a chosen cosine from chosen interests."""

    def __init__(self) -> None:
        self.facts: dict[uuid.UUID, PaperFacts] = {}
        self._own = 8

    def add(self, *near: tuple[int, float], **overrides) -> uuid.UUID:
        vector = np.zeros(DIM, dtype=np.float32)
        for index, cosine in near:
            vector[index] = cosine
        # The rest of its length on an axis of its own, so papers are only as
        # alike as their distance from the interest makes them.
        vector[self._own] = np.sqrt(1.0 - float(np.dot(vector, vector)))
        self._own += 1
        paper_id = uuid.uuid4()
        values = {"vector": vector, "feed_date": TODAY, "has_abstract": True} | overrides
        self.facts[paper_id] = PaperFacts(paper_id=paper_id, **values)
        return paper_id

    # A CandidateSource and a FactsProvider in one.
    name = "corpus"

    def generate(self, profile, *, budget):
        return [
            Candidate(pid, (CandidateReason(CandidateOrigin.SEMANTIC_INTEREST),))
            for pid in self.facts
        ]

    def __call__(self, ids):
        return {pid: self.facts[pid] for pid in ids if pid in self.facts}

    def select(self, profile, *, policy=POLICY, **kwargs):
        return select_papers(profile, [self], self, today=TODAY, policy=policy, **kwargs)


def ids(items) -> set[uuid.UUID]:
    return {item.paper_id for item in items}


def test_a_paper_below_the_line_is_not_in_the_mix_even_when_nothing_else_is() -> None:
    corpus = Corpus()
    corpus.add((0, 0.70))

    assert corpus.select(reader(interest("graphs", 0))).strong == ()


def test_only_papers_past_the_line_are_strong() -> None:
    corpus = Corpus()
    good = corpus.add((0, 0.85))
    corpus.add((0, 0.79))

    assert ids(corpus.select(reader(interest("graphs", 0))).strong) == {good}


def test_a_chosen_paper_has_a_higher_line_than_a_typed_topic() -> None:
    corpus = Corpus()
    corpus.add((0, 0.85))

    selection = corpus.select(reader(interest("p", 0, kind=InterestKind.PAPER)))
    assert selection.strong == ()


def test_the_reason_names_an_interest_the_paper_actually_clears() -> None:
    """0.85 to a chosen paper is a miss and 0.82 to a topic is a hit."""
    corpus = Corpus()
    corpus.add((0, 0.55), (1, 0.82))
    profile = reader(
        interest("chosen", 0, kind=InterestKind.PAPER, weight=5.0), interest("topic", 1)
    )

    (item,) = corpus.select(profile).strong
    assert (item.interest_label, item.interest_kind) == ("about topic", "stated")


def test_a_paper_closer_to_something_pushed_away_is_out() -> None:
    corpus = Corpus()
    # The refused subject overlaps the wanted one, as they do in practice:
    # nobody has to leave out something they would never have been shown.
    corpus.add((0, 0.86), (1, 0.45))
    kept = corpus.add((0, 0.95))
    refused = Interest(
        key="n",
        kind=InterestKind.STATED,
        label="n",
        vector=axis(0) * 0.9 + axis(1) * np.sqrt(1 - 0.81),
        polarity=Polarity.NEGATIVE,
    )

    assert len(corpus.select(reader(interest("wanted", 0))).strong) == 2
    assert ids(corpus.select(reader(interest("wanted", 0), refused)).strong) == {kept}


@pytest.mark.parametrize(
    "unfit", [{"retraction_status": "retracted"}, {"has_abstract": False}, {"vector": None}]
)
def test_what_cannot_be_recommended_is_left_out_however_relevant(unfit) -> None:
    corpus = Corpus()
    corpus.add((0, 0.95), **unfit)

    assert corpus.select(reader(interest("graphs", 0))).strong == ()


def test_excluded_papers_never_come_back() -> None:
    corpus = Corpus()
    seen, new = corpus.add((0, 0.95)), corpus.add((0, 0.85))

    selection = corpus.select(reader(interest("graphs", 0)), exclude={seen})
    assert ids(selection.strong) == {new}


def test_two_versions_of_one_paper_take_one_place() -> None:
    corpus = Corpus()
    first = corpus.add((0, 0.9))
    twin = uuid.uuid4()
    corpus.facts[twin] = PaperFacts(
        paper_id=twin, vector=corpus.facts[first].vector, feed_date=TODAY, has_abstract=True
    )

    assert len(corpus.select(reader(interest("graphs", 0))).strong) == 1


def test_the_outside_paper_is_last_and_never_props_up_a_thin_mix() -> None:
    profile = reader(interest("graphs", 0))
    corpus = Corpus()
    near = corpus.add((0, 0.77))
    for _ in range(2):
        corpus.add((0, 0.85))
    thin = corpus.select(profile)
    assert near not in ids(thin.papers(POLICY))

    corpus.add((0, 0.86))
    full = corpus.select(profile).papers(POLICY)
    assert len(full) == 4
    assert full[-1].paper_id == near and full[-1].is_outside
    assert full[-1].interest_label is None


def test_a_reader_who_stays_close_gets_no_outside_paper() -> None:
    corpus = Corpus()
    corpus.add((0, 0.77))
    for _ in range(3):
        corpus.add((0, 0.85))

    assert corpus.select(reader(interest("graphs", 0), exploration=0.05)).outside is None


def test_a_mix_is_never_longer_than_six() -> None:
    corpus = Corpus()
    corpus.add((0, 0.77))
    for _ in range(9):
        corpus.add((0, 0.85))

    assert len(corpus.select(reader(interest("graphs", 0))).papers(POLICY)) == 6


def test_a_reader_with_only_fields_still_gets_papers_from_them() -> None:
    corpus = Corpus()
    paper = corpus.add((0, 0.1), field_slugs=frozenset({"medicine"}))
    corpus.generate = lambda profile, budget: [  # type: ignore[method-assign]
        Candidate(paper, (CandidateReason(CandidateOrigin.FIELD, detail="Medicine"),))
    ]
    field = Interest(key="f", kind=InterestKind.FIELD, label="Medicine", value="medicine")

    (item,) = corpus.select(reader(field)).strong
    assert (item.interest_kind, item.interest_label) == ("field", "Medicine")


# --- tiles ----------------------------------------------------------------------

#: The same table is in web/src/lib/tiles.test.ts. If one changes, both do.
TILE_EXAMPLES = [
    ("00000000-0000-4000-8000-000000000000", 0),
    ("00000007-0000-4000-8000-000000000000", 1),
    ("ffffffff-0000-4000-8000-000000000000", 3),
    ("9f1c2b3a-0000-4000-8000-000000000000", 0),
]


@pytest.mark.parametrize(("paper_id", "tile"), TILE_EXAMPLES)
def test_a_paper_keeps_its_tile(paper_id: str, tile: int) -> None:
    assert tile_for(uuid.UUID(paper_id)) == tile


def test_tiles_in_one_mix_do_not_repeat() -> None:
    same = [uuid.UUID(int=(6 << 96) + n) for n in range(6)]
    assert tiles_for(same) == [0, 1, 2, 3, 4, 5]


# --- the email --------------------------------------------------------------------


def _email(monkeypatch, api_url: str = "https://api.example.org"):
    settings = get_settings()
    monkeypatch.setattr(settings, "frontend_url", "https://example.org/")
    monkeypatch.setattr(settings, "public_api_url", api_url)
    user, mix = uuid.uuid4(), uuid.uuid4()
    papers = [
        EmailPaper(uuid.uuid4(), "Graphs & <trees>", "Graph theory", "arXiv"),
        EmailPaper(uuid.uuid4(), "Second", "Outside your interests", None),
        EmailPaper(uuid.uuid4(), "Third", "Graph theory", "bioRxiv"),
    ]
    return user, mix, build_email(user, mix, papers)


def test_the_email_says_how_many_papers_and_links_to_the_mix(monkeypatch) -> None:
    _, mix, message = _email(monkeypatch)

    assert message.subject == "Your new mix: three papers"
    assert f"https://example.org/mixes/{mix}/read" in message.text
    assert "Graphs &amp; &lt;trees&gt;" in message.html
    assert "Graph theory. arXiv" in message.text


def test_the_email_carries_a_working_one_click_stop(monkeypatch) -> None:
    user, _, message = _email(monkeypatch)

    header = message.headers["List-Unsubscribe"]
    assert header.startswith("<https://api.example.org/mix-email/stop?token=")
    assert message.headers["List-Unsubscribe-Post"] == "List-Unsubscribe=One-Click"
    token = header.split("token=")[1].rstrip(">")
    assert read_unsubscribe_token(token) == user


def test_without_a_public_api_address_the_header_is_left_out(monkeypatch) -> None:
    _, _, message = _email(monkeypatch, api_url="")

    assert message.headers == {}
    assert "https://example.org/emails/stop?token=" in message.text


def test_images_in_the_email_do_not_identify_the_reader(monkeypatch) -> None:
    user, mix, message = _email(monkeypatch)
    sources = [part.split('"')[0] for part in message.html.split('src="')[1:]]

    assert len(sources) == 7  # The mark, and each paper's tile twice.
    assert all(src.startswith("https://example.org/email/") for src in sources)
    assert not any(str(user) in src or str(mix) in src for src in sources)


def test_a_forged_or_foreign_token_is_refused() -> None:
    good = unsubscribe_token(uuid.uuid4())
    assert read_unsubscribe_token(good[:-2] + "xx") is None
    assert read_unsubscribe_token("nonsense") is None


def test_counting_in_words() -> None:
    assert [count_words(n) for n in (1, 3, 6)] == ["one paper", "three papers", "six papers"]
