"""Which papers are good enough to be in a mix.

A feed orders what it has and shows the top of it, so a feed is always full: on
a week when nothing relevant came out, it is full of the least irrelevant things
that did. A mix promises the opposite - these few are worth your time - and that
is a statement about each paper on its own, not about its rank among the others.

So this puts a line under the ranking. A paper is *strong* when it clears an
absolute similarity to something the reader said they care about, and only
strong papers count towards a mix. Everything after that line is the ordinary
pipeline: the same features, the same weights, the same diversification.

**The line is per kind of interest.** A typed topic goes through the model's
query adapter and a chosen paper through its document adapter, and the two land
at different distances from a relevant paper, even once their averages
are off. `margin` is how far past its own
line a similarity is, which is the only form in which the two can be compared.

**Something the reader pushed away can veto a paper, never merely dent it.** If
a paper is at least as far past the line for a negative interest as for any
positive one, it is out.

No database and no clock in here, like the rest of the pipeline: a corpus in a
dictionary is enough to test it.
"""

from __future__ import annotations

import uuid
from collections.abc import Callable, Mapping, Sequence, Set
from dataclasses import dataclass, field, replace
from datetime import date

import numpy as np

from academious.core.config import Settings
from academious.embeddings.reference import Reference, reference_for
from academious.personalise.candidates import (
    CandidateBudget,
    CandidateOrigin,
    CandidateSource,
    gather,
)
from academious.personalise.features import (
    COSINE_CEILING,
    COSINE_FLOOR,
    FeatureVector,
    PaperFacts,
    extract,
)
from academious.personalise.feed import FactsProvider, apply_hard_filters
from academious.personalise.profile import EncodedProfile, Interest, InterestKind
from academious.personalise.ranking import DeterministicRanker, ScoredCandidate, Weights
from academious.personalise.rerank import DiversityPolicy, diversify, vector_redundancy

#: Candidates considered per mix, the same as a preview.
MIX_BUDGET = 400

#: Where similarities sit once the averages are off: from what a barely related
#: paper scores to what an excellent match does (docs/evaluation.md).
CENTRED_BAND = (0.20, 0.60)

#: At or below this exploration share the reader chose to stay close to their
#: interests, and the outside paper is not offered. It is the FOCUSED level.
FOCUSED_EXPLORATION = 0.05


@dataclass(frozen=True, slots=True)
class MixPolicy:
    """Every number that decides what goes in a mix and when one goes out."""

    min_similarity_topic: float
    min_similarity_paper: float
    outside_band: float = 0.06
    min_papers: int = 3
    max_papers: int = 6
    max_wait_days: int = 14
    min_gap_hours: int = 20
    #: What to take off a vector before comparing it.
    reference: Reference | None = None

    @classmethod
    def from_settings(cls, settings: Settings, model_key: str) -> MixPolicy:
        return cls(
            min_similarity_topic=settings.mix_min_similarity_topic,
            min_similarity_paper=settings.mix_min_similarity_paper,
            outside_band=settings.mix_outside_band,
            min_papers=settings.mix_min_papers,
            max_papers=settings.mix_max_papers,
            max_wait_days=settings.mix_max_wait_days,
            min_gap_hours=settings.mix_min_gap_hours,
            reference=reference_for(model_key),
        )

    def reader(self, profile: EncodedProfile) -> EncodedProfile:
        """The reader's interests, ready to be compared with `paper()`."""
        if self.reference is None:
            return profile
        moved = tuple(
            interest
            if interest.vector is None
            else replace(interest, vector=self._side(interest)(interest.vector))
            for interest in profile.profile.interests
        )
        return replace(profile, profile=replace(profile.profile, interests=moved))

    def _side(self, interest: Interest) -> Callable[[np.ndarray], np.ndarray]:
        assert self.reference is not None
        # An example paper went through the same adapter as the papers it is
        # compared with; words went through the other one.
        if interest.kind is InterestKind.PAPER:
            return self.reference.paper
        return self.reference.topic

    def paper(self, facts: PaperFacts) -> PaperFacts:
        if self.reference is None or facts.vector is None:
            return facts
        return replace(facts, vector=self.reference.paper(facts.vector))

    @property
    def band(self) -> tuple[float, float]:
        return (COSINE_FLOOR, COSINE_CEILING) if self.reference is None else CENTRED_BAND

    def line(self, interest: Interest) -> float:
        if interest.kind is InterestKind.PAPER:
            return self.min_similarity_paper
        return self.min_similarity_topic


@dataclass(frozen=True, slots=True)
class MixItem:
    """One chosen paper and the reason it was chosen."""

    paper_id: uuid.UUID
    interest_key: str | None = None
    interest_label: str | None = None
    interest_kind: str | None = None
    is_outside: bool = False
    #: The feature values it was ranked on, for the learning loop. Never shown.
    features: Mapping[str, float] = field(default_factory=dict)


@dataclass(frozen=True, slots=True)
class Selection:
    #: Strong papers, best first, already diversified and capped.
    strong: tuple[MixItem, ...] = ()
    #: One near miss from just beyond the reader's interests, if they want one.
    outside: MixItem | None = None

    def papers(self, policy: MixPolicy) -> tuple[MixItem, ...]:
        """The mix itself: strong papers, and the outside one last.

        The outside paper takes a slot rather than adding one, and only once
        the mix would stand up without it.
        """
        if self.outside is None or len(self.strong) < policy.min_papers:
            return self.strong[: policy.max_papers]
        return (*self.strong[: policy.max_papers - 1], self.outside)


@dataclass(frozen=True, slots=True)
class _Match:
    margin: float
    interest: Interest | None


def select_papers(
    profile: EncodedProfile,
    sources: Sequence[CandidateSource],
    facts_for: FactsProvider,
    *,
    today: date,
    policy: MixPolicy,
    weights: Weights | None = None,
    exclude: Set[uuid.UUID] = frozenset(),
) -> Selection:
    """Run the pipeline with the line drawn under it.

    `profile` comes from `policy.reader()`, and `sources` search with those same
    vectors, so what is fetched and what is judged agree about what is close.
    """
    pool = gather(
        sources,
        profile,
        budget=CandidateBudget(total=MIX_BUDGET, exploration_share=profile.preferences.exploration),
    )
    allowed, _ = apply_hard_filters(pool, profile, facts_for)
    candidates = {c.paper_id: c for c in allowed if c.paper_id not in exclude}
    facts = facts_for(list(candidates))

    strong: list[FeatureVector] = []
    near: list[FeatureVector] = []
    kinds: dict[uuid.UUID, str] = {}
    for paper_id, candidate in candidates.items():
        known = facts.get(paper_id)
        if known is None or not _presentable(known):
            continue
        compared = policy.paper(known)
        features = extract(candidate, compared, profile, today=today, band=policy.band)
        if len(profile.positive) == 0:
            # A reader who only picked fields. There is nothing to measure a
            # distance to, and asking for one would leave them with no mix at
            # all, so being in the field is the match.
            reason = candidate.best_reason(CandidateOrigin.FIELD)
            if reason is None:
                continue
            kinds[paper_id] = str(InterestKind.FIELD)
            strong.append(replace(features, matched_interest_label=reason.detail))
            continue
        match = match_interest(compared.vector, profile, policy)
        if match.interest is None or _vetoed(compared.vector, profile, policy, match.margin):
            continue
        if match.margin >= 0.0:
            kinds[paper_id] = str(match.interest.kind)
            strong.append(
                replace(
                    features,
                    matched_interest_key=match.interest.key,
                    matched_interest_label=match.interest.label,
                )
            )
        elif match.margin >= -policy.outside_band:
            near.append(features)

    ranker = DeterministicRanker(weights=weights or Weights())
    vectors = {pid: f.vector for pid, f in facts.items() if f.vector is not None}
    similar = vector_redundancy(vectors)
    rules = DiversityPolicy()
    chosen = diversify(
        ranker.rank(strong),
        limit=policy.max_papers,
        redundancy=similar,
        topics={paper_id: known.topic_ids for paper_id, known in facts.items()},
        policy=rules,
    )

    outside: MixItem | None = None
    if profile.preferences.exploration > FOCUSED_EXPLORATION:
        for scored in ranker.rank(near):
            if all(
                similar(scored.paper_id, other.paper_id) < rules.near_duplicate_similarity
                for other in chosen
            ):
                outside = MixItem(
                    paper_id=scored.paper_id,
                    is_outside=True,
                    features=dict(scored.features.values),
                )
                break

    return Selection(
        strong=tuple(_item(scored, kinds[scored.paper_id]) for scored in chosen), outside=outside
    )


def match_interest(vector: np.ndarray | None, profile: EncodedProfile, policy: MixPolicy) -> _Match:
    """The interest this paper answers best, and how far past its line it is.

    Among interests it clears, the reader's own weighting picks the winner, as
    it does in the feed. If it clears none, the nearest one is reported.
    """
    if vector is None or len(profile.positive) == 0:
        return _Match(float("-inf"), None)
    similarities = profile.positive_vectors @ np.asarray(vector, dtype=np.float32)
    margins = [
        float(similarity) - policy.line(interest)
        for similarity, interest in zip(similarities, profile.positive, strict=True)
    ]
    best = max(margins)
    if best < 0.0:
        return _Match(best, profile.positive[margins.index(best)])
    cleared = [index for index, margin in enumerate(margins) if margin >= 0.0]
    winner = max(
        cleared,
        key=lambda i: float(similarities[i]) * profile.positive[i].effective_weight,
    )
    return _Match(best, profile.positive[winner])


def _vetoed(
    vector: np.ndarray | None, profile: EncodedProfile, policy: MixPolicy, margin: float
) -> bool:
    if vector is None or len(profile.negative) == 0:
        return False
    similarities = profile.negative_vectors @ np.asarray(vector, dtype=np.float32)
    worst = max(
        float(similarity) - policy.line(interest)
        for similarity, interest in zip(similarities, profile.negative, strict=True)
    )
    return worst >= 0.0 and worst >= margin


def _presentable(facts: PaperFacts) -> bool:
    """Whether a paper can be recommended at all, however relevant.

    A feed shows a retracted paper with a warning. A mix is a recommendation to
    spend time on something, so it leaves it out - and without an abstract there
    is nothing to read.
    """
    return facts.has_abstract and facts.retraction_status != "retracted"


def _item(scored: ScoredCandidate, kind: str) -> MixItem:
    return MixItem(
        paper_id=scored.paper_id,
        interest_key=scored.matched_interest_key,
        interest_label=scored.matched_interest_label,
        interest_kind=kind,
        features=dict(scored.features.values),
    )
